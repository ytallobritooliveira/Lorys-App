const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const banco = require("./config/banco");
const Brinquedo = require("./models/Brinquedo");
const Variacao = require("./models/Variacao");

async function testar() {
  const transaction = await banco.transaction();

  try {
    // Nome único para o teste funcionar mesmo se já existir uma família Barraca.
    const familia = await Brinquedo.create(
      { nome: `Barraca de teste ${randomUUID()}` },
      { transaction }
    );

    const dados = {
      brinquedo_id: familia.id,
      categoria: "barraca",
      qtd_total: 1,
    };

    const pipoca = await Variacao.create(
      { ...dados, descricao: "Pipoca" },
      { transaction }
    );

    const crepe = await Variacao.create(
      { ...dados, descricao: "Crepe" },
      { transaction }
    );

    // Simula arquivar a barraca de crepe.
    await crepe.update({ ativa: false }, { transaction });

    // Consulta que servirá de base para o catálogo de novos pedidos.
    const catalogo = await Variacao.findAll({
      where: { brinquedo_id: familia.id, ativa: true },
      transaction,
    });

    assert.equal(catalogo.length, 1);
    assert.equal(catalogo[0].id, pipoca.id);
    assert.equal(catalogo[0].categoria, "barraca");

    // Uma consulta pelo ID ainda encontra a variação arquivada.
    const arquivada = await Variacao.findByPk(crepe.id, { transaction });
    assert.ok(arquivada);
    assert.equal(arquivada.ativa, false);

    console.log("OK: só a barraca de pipoca aparece no catálogo.");
    console.log("OK: a barraca de crepe continua cadastrada para o histórico.");
  } finally {
    await transaction.rollback(); // Limpa apenas os dados deste teste.
  }
}

testar()
  .catch((erro) => {
    console.error("Teste falhou:", erro.message);
    process.exitCode = 1;
  })
  .finally(() => banco.close());