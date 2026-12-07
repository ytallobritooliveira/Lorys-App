const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const banco = require("./config/banco");

async function testarAgenda() {
  const transaction = await banco.transaction();

  // Todos os comandos deste teste usam a mesma transação.
  function consultar(sql, valores = []) {
    return banco.query(sql, { bind: valores, transaction });
  }

  try {
    // Cria um brinquedo temporário com duas variações.
    const [brinquedos] = await consultar(
      "INSERT INTO brinquedo (nome) VALUES ($1) RETURNING id",
      [`Pula-pula de teste ${randomUUID()}`]
    );

    const [variacoes] = await consultar(`
      INSERT INTO variacao (brinquedo_id, descricao, qtd_total)
      VALUES ($1, '3 metros', 2), ($1, '4 metros', 1)
      RETURNING id, descricao
    `, [brinquedos[0].id]);

    // A festa atravessa a meia-noite. O -03:00 informa o fuso explicitamente.
    const [festas] = await consultar(`
      INSERT INTO agendamento
        (cliente_nome, cliente_telefone, endereco, inicio, fim, origem)
      VALUES
        ('Cliente de teste', '11900000000', 'Rua de Exemplo, 10',
         '2030-06-15 22:00:00-03:00', '2030-06-16 01:00:00-03:00', 'site')
      RETURNING id, status
    `);

    const festa = festas[0];
    const menor = variacoes.find(v => v.descricao === "3 metros");
    const maior = variacoes.find(v => v.descricao === "4 metros");

    await consultar(`
      INSERT INTO item_agendamento (agendamento_id, variacao_id, quantidade)
      VALUES ($1, $2, 2), ($1, $3, 1)
    `, [festa.id, menor.id, maior.id]);

    // O JOIN traz a descrição do catálogo junto da quantidade pedida.
    const [itens] = await consultar(`
      SELECT v.descricao, i.quantidade
      FROM item_agendamento AS i
      JOIN variacao AS v ON v.id = i.variacao_id
      WHERE i.agendamento_id = $1
      ORDER BY v.descricao
    `, [festa.id]);

    assert.equal(festa.status, "pendente");
    assert.deepEqual(itens, [
      { descricao: "3 metros", quantidade: 2 },
      { descricao: "4 metros", quantidade: 1 },
    ]);

    console.table(itens);
    console.log("OK: a festa ficou pendente e os dois itens foram conferidos.");
  } finally {
    // Desfaz a festa e o catálogo de exemplo, inclusive se o teste falhar.
    await transaction.rollback();
  }
}

testarAgenda()
  .catch((erro) => {
    console.error("Teste falhou:", erro.message);
    process.exitCode = 1;
  })
  .finally(() => banco.close());