const assert = require("node:assert/strict");
const Variacao = require("./models/variacao");

async function testarCatalogo() {
  // build monta um exemplo em memória. Nenhuma linha é gravada no Neon.
  const futebol = Variacao.build({
    brinquedo_id: 1,
    descricao: "8 × 4 m",
    qtd_total: 2,
    qtd_manutencao: 1,
    precisa_monitor: true,
  });

  await futebol.validate();
  console.log("OK: 1 unidade em manutenção de um total de 2.");

  // Agora simulamos um erro de digitação da dona.
  futebol.qtd_manutencao = 3;

  await assert.rejects(
    () => futebol.validate(),
    /A manutenção não pode ultrapassar a quantidade total/
  );

  console.log("OK: o modelo bloqueou 3 unidades em manutenção.");
}

testarCatalogo().catch((erro) => {
  console.error("Teste falhou:", erro.message);
  process.exitCode = 1;
});
