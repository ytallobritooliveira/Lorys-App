const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { QueryTypes } = require("sequelize");
const banco = require("./config/banco");
const Brinquedo = require("./models/Brinquedo");
const Variacao = require("./models/variacao");
const { confirmarAgendamento } = require("./services/confirmarAgendamento");

async function prepararCenario() {
  return banco.transaction(async (transaction) => {
    const familia = await Brinquedo.create(
      { nome: `Barraca teste ${randomUUID()}` },
      { transaction }
    );

    const pipoca = await Variacao.create({
      brinquedo_id: familia.id,
      descricao: "Pipoca",
      categoria: "barraca",
      qtd_total: 1, // Uma unidade para dois pedidos.
    }, { transaction });

    const idsFestas = [];

    for (const cliente of ["Cliente de teste A", "Cliente de teste B"]) {
      // Mesmo dia, mesmo horário. O status começa como pendente.
      const [linhas] = await banco.query(`
        INSERT INTO agendamento
          (cliente_nome, cliente_telefone, endereco, inicio, fim, origem)
        VALUES
          ($1, '11900000000', 'Rua de Teste, 10',
           '2030-06-15T14:00:00-03:00', '2030-06-15T18:00:00-03:00', 'site')
        RETURNING id
      `, { bind: [cliente], transaction });

      const festaId = linhas[0].id;

      await banco.query(`
        INSERT INTO item_agendamento (agendamento_id, variacao_id, quantidade)
        VALUES ($1, $2, 1)
      `, { bind: [festaId, pipoca.id], transaction });

      idsFestas.push(festaId);
    }

    return { idsFestas, variacaoId: pipoca.id, familiaId: familia.id };
  });
}

async function limparCenario(cenario) {
  await banco.transaction(async (transaction) => {
    // Os IDs vieram dos INSERTs deste teste.
    // Apagar as festas também apaga os itens delas, por causa do ON DELETE CASCADE.
    for (const id of cenario.idsFestas) {
      await banco.query("DELETE FROM agendamento WHERE id = $1", {
        bind: [id],
        transaction,
      });
    }

    // Agora a variação já pode ser removida, seguida da família.
    await Variacao.destroy({ where: { id: cenario.variacaoId }, transaction });
    await Brinquedo.destroy({ where: { id: cenario.familiaId }, transaction });
  });
}

async function testar() {
  const cenario = await prepararCenario();

  try {
    const [idA, idB] = cenario.idsFestas;

    // Inicia as duas tentativas sem esperar a primeira acabar.
    // allSettled guarda os dois resultados, inclusive o erro esperado.
    const resultados = await Promise.allSettled([
      confirmarAgendamento(idA),
      confirmarAgendamento(idB),
    ]);

    const sucessos = resultados.filter(r => r.status === "fulfilled");
    const falhas = resultados.filter(r => r.status === "rejected");

    // Se houve um erro inesperado de SQL ou conexão, exibe a causa real.
    for (const falha of falhas) {
      if (falha.reason.code !== "ESTOQUE_INSUFICIENTE") {
        throw falha.reason;
      }
    }

    assert.equal(sucessos.length, 1);
    assert.equal(falhas.length, 1);
    console.log("OK: uma confirmação passou e a outra encontrou estoque insuficiente.");

    // Novo clique na festa vencedora deve continuar dando sucesso.
    const vencedora = sucessos[0].value;
    const repetida = await confirmarAgendamento(vencedora.id);
    assert.equal(repetida.status, "confirmado");
    console.log("OK: repetir o clique na festa confirmada é seguro.");

    // Conferimos o que FICOU GRAVADO no Neon.
    const festas = await banco.query(`
      SELECT status FROM agendamento WHERE id IN ($1, $2)
    `, { bind: [idA, idB], type: QueryTypes.SELECT });

    const situacoes = festas.map(festa => festa.status).sort();
    assert.deepEqual(situacoes, ["confirmado", "pendente"]);
    console.log("OK: o Neon guardou uma festa confirmada e uma pendente.");
  } finally {
    await limparCenario(cenario);
  }
}

testar()
  .catch((erro) => {
    console.error("Teste falhou:", erro.message);
    process.exitCode = 1;
  })
  .finally(() => banco.close());    