const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const banco = require("./config/banco");

async function testar() {
  const transaction = await banco.transaction();

  try {
    // Cria uma família temporária para testar a variação.
    const [linhas] = await banco.query(
      "INSERT INTO brinquedo (nome) VALUES ($1) RETURNING id",
      { bind: [`Teste-${randomUUID()}`], transaction }
    );

    // Temos 2 unidades e tentamos colocar 3 em manutenção.
    await assert.rejects(
      () => banco.query(`
        INSERT INTO variacao (brinquedo_id, descricao, qtd_total, qtd_manutencao)
        VALUES ($1, '8 × 4 m', 2, 3)
      `, { bind: [linhas[0].id], transaction }),

      // O teste só passa se o banco apontar exatamente a regra esperada.
      (erro) => erro.original?.constraint === "variacao_manutencao_valida"
    );
  } finally {
    // Remove os dados de teste. As tabelas da migração continuam lá.
    await transaction.rollback();
  }

  console.log("OK: o Neon bloqueou 3 unidades em manutenção de um total de 2.");
}

testar()
  .catch((erro) => {
    console.error("Teste falhou:", erro.message);
    process.exitCode = 1;
  })
  .finally(() => banco.close());