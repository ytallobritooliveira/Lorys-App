const express = require("express");
const { timingSafeEqual } = require("node:crypto");
const { isIP } = require("node:net");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const agenda = require("../services/agenda");
const { exigir, linhas, texto } = require("../services/dados");

const router = express.Router();
const origens = new Set(["https://lorysbrinquedos.com.br", "https://www.lorysbrinquedos.com.br"]);

router.use((req, res, next) => {
  const origem = req.get("Origin");
  res.vary("Origin");
  if (origem) {
    if (!origens.has(origem)) return res.status(403).json({ erro: "Origem inválida." });
    res.set("Access-Control-Allow-Origin", origem);
  }
  next();
});
router.options("/", (req, res) => {
  res.set("Access-Control-Allow-Methods", "POST");
  res.set("Access-Control-Allow-Headers", "Content-Type, X-API-Key");
  res.sendStatus(204);
});

// A função do site guardará a chave no servidor. O navegador envia só os dados da festa.
function autenticarSite(req, res, next) {
  const chave = process.env.PEDIDOS_API_KEY || "";
  if (!/^[0-9a-f]{64}$/i.test(chave)) {
    return res.status(503).json({ erro: "Recebimento de pedidos indisponível." });
  }
  const enviada = Buffer.from(req.get("X-API-Key") || "");
  const esperada = Buffer.from(chave);
  if (enviada.length !== esperada.length || !timingSafeEqual(enviada, esperada)) {
    return res.status(401).json({ erro: "Credencial de pedidos inválida." });
  }
  next();
}

router.get("/catalogo", autenticarSite, async (req, res) => {
  // Somente as variações alugáveis. A quantidade interna e os clientes ficam na gestão.
  const opcoes = await linhas(`
    SELECT v.id::text AS id, b.nome, v.descricao,
           (v.qtd_total - v.qtd_manutencao > 1) AS permite_quantidade
    FROM variacao v JOIN brinquedo b ON b.id = v.brinquedo_id
    WHERE v.ativa AND v.qtd_total > v.qtd_manutencao
    ORDER BY lower(b.nome), lower(v.descricao), v.id`);
  res.json(opcoes);
});

const limitar = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  keyGenerator: () => "pedidos-do-site",
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { erro: "Muitos pedidos. Tente novamente mais tarde." },
});

// A função autenticada fornece o IP visto pela Netlify. Clientes do navegador
// não escolhem este cabeçalho. Outros chamadores continuam sob o limite global.
const limitarVisitante = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skip: (req) => !isIP(req.get("X-Pedidos-IP") || ""),
  keyGenerator: (req) => ipKeyGenerator(req.get("X-Pedidos-IP")),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { erro: "Muitos pedidos. Tente novamente em 15 minutos." },
});

router.post("/", autenticarSite, limitarVisitante, limitar, async (req, res) => {
  const p = req.body;
  // Um preenchimento automático também pode atingir o campo antispam.
  // O site antigo já entende uma recusa e conserva os campos para nova tentativa.
  if (p.website) {
    if (process.env.NODE_ENV !== "test") console.info("pedido_site", "validacao_automatica", 422);
    return res.status(422).json({
      codigo: "REVER_FORMULARIO",
      erro: "Pedido não registrado. Desative o preenchimento automático e tente novamente.",
    });
  }
  exigir(Array.isArray(p.itens) && p.itens.length > 0 && p.itens.length <= 200, "Escolha os itens da festa.");
  const itens = p.itens.map((item) => {
    exigir(item && typeof item === "object" && !Array.isArray(item), "Item inválido.");
    exigir(["string", "number"].includes(typeof item.variacao_id), "Variação inválida.");
    return { variacao_id: item.variacao_id, quantidade: item.quantidade };
  });
  const email = texto(p.cliente_email ?? "", "o e-mail", 254);
  exigir(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Confira o e-mail.");
  const mensagem = texto(p.observacoes ?? "", "as observações", 2000);
  // O app já mostra observações na festa. Assim a dona também vê o e-mail opcional.
  const observacoes = [email && "E-mail: " + email, mensagem].filter(Boolean).join("\n");
  try {
    // A lista explícita impede que o formulário escolha preço, pagamento ou situação.
    const gravado = await agenda.salvar(null, {
      chave_criacao: p.chave_criacao,
      cliente_nome: p.cliente_nome,
      cliente_telefone: p.cliente_telefone,
      endereco: p.endereco,
      inicio: p.inicio,
      fim: p.fim,
      observacoes,
      status: "pendente",
      itens,
    }, "site");
    // A transação já confirmou o pedido, os itens e a fila de notificação.
    // Não registrar nome, telefone, endereço, texto do formulário ou chave completa.
    exigir(gravado.protocolo, "Pedido sem protocolo.", 500);
    console.info("pedido_site", gravado.repetido ? "reenvio" : "gravado", gravado.protocolo);
    return res.status(202).json({
      mensagem: "Pedido recebido para análise.", protocolo: gravado.protocolo,
    });
  } catch (erro) {
    // O cliente pode escolher outro horário sem conhecer os números do estoque.
    if (erro.code === "ESTOQUE_INSUFICIENTE") {
      return res.status(409).json({ erro: "Um dos itens está indisponível nesse horário." });
    }
    throw erro;
  }
});

module.exports = router;
