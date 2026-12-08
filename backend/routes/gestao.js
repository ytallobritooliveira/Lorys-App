const express = require("express");
const agenda = require("../services/agenda");
const estoque = require("../services/estoque");
const { numero } = require("../services/dados");
const router = express.Router();

router.get("/estoque", async (req, res) => res.json(await estoque.listar()));
router.post("/estoque", async (req, res) =>
  res.status(201).json(await estoque.salvar(null, req.body)),
);
router.put("/estoque/:id", async (req, res) =>
  res.json(await estoque.salvar(req.params.id, req.body)),
);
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
module.exports = router;
