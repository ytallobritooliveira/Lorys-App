const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const banco = require("./config/banco");
const Brinquedo = require("./models/Brinquedo");
const Variacao = require("./models/Variacao");
const { consultarDisponibilidade } = require("./repositories/estoqueRepository");

async function testar() {
  const transaction = await banco.transaction();

  try {
    // Nome exclusivo para podermos rodar o teste quantas vezes quisermos.
    const familia = await Brinquedo.create(
      { nome: `Barraca de teste ${randomUUID()}` },
      { transaction }
    );

    const pipoca = await Variacao.create({
      brinquedo_id: familia.id,
      descricao: "Pipoca",
      categoria: "barraca",
      qtd_total: 5,
      qtd_manutencao: 1,
    }, { transaction });

    const pedido = {
      inicio: new Date("2030-06-15T16:00:00-03:00"),
      fim: new Date("2030-06-15T18:00:00-03:00"),
    };

    // Sem festas: 5 no total - 1 em manutenção = 4 disponíveis.
    const antes = await consultarDisponibilidade(pipoca.id, pedido, { transaction });
    assert.equal(antes.disponiveis, 4);
    console.log("OK: barraca sem reservas tem 4 unidades disponíveis.");

        // Esta festa termina às 15h. Para o pedido das 16h só há 1h de folga.
    const [festas] = await banco.query(`
      INSERT INTO agendamento
        (cliente_nome, cliente_telefone, endereco, inicio, fim, status, origem)
      VALUES
        ('Cliente de teste', '11900000000', 'Rua de Exemplo, 10',
         '2030-06-15T12:00:00-03:00', '2030-06-15T15:00:00-03:00',
         'confirmado', 'manual')
      RETURNING id
    `, { transaction });

    const festaId = festas[0].id;

    // A festa leva DUAS unidades da mesma variação.
    await banco.query(`
      INSERT INTO item_agendamento (agendamento_id, variacao_id, quantidade)
      VALUES ($1, $2, 2)
    `, {
      bind: [festaId, pipoca.id],
      transaction,
    });

    const depois = await consultarDisponibilidade(pipoca.id, pedido, { transaction });
    assert.equal(depois.disponiveis, 2);
    console.log("OK: com 2 unidades comprometidas, o saldo caiu de 4 para 2.");

    // Agora simulamos a dona editando essa mesma festa para as 16h.
    // A reserva antiga dela sai da conta.
    const naEdicao = await consultarDisponibilidade(pipoca.id, pedido, {
      ignorarAgendamentoId: festaId,
      transaction,
    });

    assert.equal(naEdicao.disponiveis, 4);
    console.log("OK: ao editar a própria festa, o saldo calculado é 4.");
  } finally {
    // Desfaz apenas os dados temporários criados neste teste.
    await transaction.rollback();
  }
}

testar()
  .catch((erro) => {
    console.error("Teste falhou:", erro.message);
    process.exitCode = 1;
  })
  .finally(() => banco.close());