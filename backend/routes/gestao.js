const express = require("express");
const operacao = require("../services/operacao");
const agenda = require("../services/agenda");
const estoque = require("../services/estoque");
const { numero, texto, exigir, linhas } = require("../services/dados");
const financeiro = require("../services/financeiro");
const router = express.Router();

// O contrato pode ser emitido antes do primeiro pagamento.
router.get("/agendamentos/:id/contrato", async (req, res) => {
  const festa = await agenda.obter(req.params.id);
  exigir(festa.status === "confirmado" && festa.cliente_cpf && festa.valor_total_centavos != null,
    "Confirme a festa e preencha CPF e valor antes de emitir o contrato.", 409);
  exigir(String(festa.versao) === req.query.versao, "A festa mudou. Reabra o contrato.", 409);
  const imagem = await require("../services/recibo").carregarMarca();
  res.json({ imagem });
});

router.get("/agendamentos/:id/recibo", async (req, res) => {
  const festa = await agenda.obter(req.params.id);
  const recebido = festa.pago ? festa.valor_total_centavos : festa.sinal_centavos;
  exigir(festa.status === "confirmado" && Number(recebido) > 0,
    "Confirme a festa e registre o recebimento antes de emitir o recibo.", 409);
  exigir(String(festa.versao) === req.query.versao, "A festa mudou. Abra novamente o recibo.", 409);
  const imagem = await require("../services/recibo").carregarMarca();
  res.json({ imagem });
});

router.get("/financeiro", async (req, res) => res.json(await financeiro.painel(req.query.mes)));
router.post("/financeiro/despesas", async (req, res) => res.status(201).json(await financeiro.despesa(req.body)));
router.put("/financeiro/despesas/:id", async (req, res) => res.json(await financeiro.editarDespesa(req.params.id, req.body)));
router.delete("/financeiro/despesas/:id", async (req, res) => {
  await financeiro.excluirDespesa(req.params.id, req.body);
  res.sendStatus(204);
});
router.put("/financeiro/movimentos/:id/data", async (req, res) => {
  await financeiro.datar(req.params.id, req.body.data);
  res.sendStatus(204);
});

router.get("/roteiro", async (req, res) => res.json(await operacao.roteiro(req.query.dia)));
router.get("/agendamentos/:id/checklist", async (req, res) =>
  res.json(await operacao.checklist(req.params.id)));
router.post("/agendamentos/:id/checklist", async (req, res) =>
  res.json(await operacao.adicionar(req.params.id, req.body.descricao)));
router.put("/agendamentos/:id/checklist/:chave", async (req, res) =>
  res.json(await operacao.marcar(req.params.id, req.params.chave, req.body.feito)));

router.get("/estoque", async (req, res) => res.json(await estoque.listar()));
router.post("/estoque", async (req, res) =>
  res.status(201).json(await estoque.salvar(null, req.body)),
);
router.put("/estoque/:id", async (req, res) =>
  res.json(await estoque.salvar(req.params.id, req.body)),
);
router.delete("/estoque/:id", async (req, res) => {
  await estoque.excluir(req.params.id, numero(req.body.versao, "Versão", 1));
  res.sendStatus(204);
});
router.get("/agendamentos", async (req, res) =>
  res.json(await agenda.listar(req.query.mes)),
);
router.get("/pendentes", async (req, res) =>
  res.json(await agenda.listarPendentes()),
);
router.get("/agendamentos/:id", async (req, res) =>
  res.json(await agenda.obter(req.params.id)),
);
router.post("/agendamentos", async (req, res) =>
  res.status(201).json(await agenda.salvar(null, req.body)),
);
router.put("/agendamentos/:id", async (req, res) =>
  res.json(await agenda.salvar(req.params.id, req.body)),
);
router.patch("/agendamentos/:id/status", async (req, res) => {
  const versao = numero(req.body.versao, "Versão", 1);
  res.json(await agenda.situacao(req.params.id, req.body.status, versao));
});
router.delete("/agendamentos/:id", async (req, res) => {
  await agenda.excluir(req.params.id, numero(req.body.versao, "Versão", 1));
  res.sendStatus(204);
});

// O backend já exige login para todas as rotas deste arquivo.
router.put("/notificacoes/aparelho", async (req, res) => {
  const token = texto(req.body.expoPushToken, "o token do aparelho", 512, true);

  // Aceita os dois formatos de token que o Expo usa no app.
  exigir(
    /^(Expo|Exponent)PushToken\[[^\s[\]]+\]$/.test(token),
    "Token de notificação inválido.",
  );

  // O $1 recebe o token como dado. A conta única da dona tem id 1.
  const [conta] = await linhas(
    "UPDATE usuario SET expo_push_token = $1 WHERE id = 1 RETURNING id",
    [token],
  );

  exigir(conta, "Entre novamente.", 401, "SESSAO");
  res.sendStatus(204); // Salvou. O app só precisa da confirmação.
});

module.exports = router;
