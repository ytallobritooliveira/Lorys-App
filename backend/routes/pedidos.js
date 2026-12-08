const express = require("express");
const { timingSafeEqual } = require("node:crypto");
const { rateLimit } = require("express-rate-limit");
const agenda = require("../services/agenda");
const { exigir } = require("../services/dados");

const router = express.Router();
const origens = new Set(["https://lorysbrinquedos.com.br", "https://www.lorysbrinquedos.com.br"]);
const recebido = { mensagem: "Pedido recebido para análise." };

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

const limitar = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  keyGenerator: () => "pedidos-do-site",
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { erro: "Muitos pedidos. Tente novamente mais tarde." },
});

router.post("/", autenticarSite, limitar, async (req, res) => {
  const p = req.body;
  // O formulário deixa este campo escondido e vazio. Um robô que o preencher
  // recebe o mesmo aviso genérico, mas nenhuma festa entra na agenda.
  if (p.website) return res.status(202).json(recebido);
  exigir(Array.isArray(p.itens) && p.itens.length > 0 && p.itens.length <= 200, "Escolha os itens da festa.");
  const itens = p.itens.map((item) => {
    exigir(item && typeof item === "object" && !Array.isArray(item), "Item inválido.");
    exigir(["string", "number"].includes(typeof item.variacao_id), "Variação inválida.");
    return { variacao_id: item.variacao_id, quantidade: item.quantidade };
  });
  try {
    // A lista explícita impede que o formulário escolha preço, pagamento ou situação.
    await agenda.salvar(null, {
      chave_criacao: p.chave_criacao,
      cliente_nome: p.cliente_nome,
      cliente_telefone: p.cliente_telefone,
      endereco: p.endereco,
      inicio: p.inicio,
      fim: p.fim,
      observacoes: p.observacoes,
      status: "pendente",
      itens,
    }, "site");
  } catch (erro) {
    // O cliente pode escolher outro horário sem conhecer os números do estoque.
    if (erro.code === "ESTOQUE_INSUFICIENTE") {
      return res.status(409).json({ erro: "Um dos itens está indisponível nesse horário." });
    }
    throw erro;
  }
  res.status(202).json(recebido);
});

module.exports = router;
