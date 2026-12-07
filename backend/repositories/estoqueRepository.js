const { QueryTypes } = require("sequelize");
const banco = require("../config/banco");
const { calcularDisponiveis } = require("../services/disponibilidade");

async function consultarDisponibilidade(variacaoId, pedido, opcoes = {}) {
  // Normalmente queremos considerar todas as festas confirmadas.
  // Na edição, podemos informar o ID da festa que deve ser ignorada.
  const { ignorarAgendamentoId = null, transaction } = opcoes;

  // Estes são os três valores que o SQL vai receber.
  // $1 = ID da variação, $2 = início do pedido, $3 = fim do pedido.
  const valores = [variacaoId, pedido.inicio, pedido.fim];

    const linhas = await banco.query(`
    WITH reservas AS (
      SELECT
        i.variacao_id,
        i.agendamento_id,
        i.quantidade,
        a.inicio,
        a.fim,
        a.status
      FROM item_agendamento AS i
      JOIN agendamento AS a ON a.id = i.agendamento_id
      WHERE i.variacao_id = $1
        AND a.status = 'confirmado'
        AND a.fim    >= CAST($2 AS timestamptz) - INTERVAL '2 days'
        AND a.inicio <= CAST($3 AS timestamptz) + INTERVAL '2 days'
    )
    SELECT
      v.id,
      v.descricao,
      v.categoria,
      v.ativa,
      v.qtd_total,
      v.qtd_manutencao,
      r.variacao_id,
      r.agendamento_id,
      r.quantidade,
      r.inicio,
      r.fim,
      r.status
    FROM variacao AS v
    LEFT JOIN reservas AS r ON r.variacao_id = v.id
    WHERE v.id = $1
  `, {
    bind: valores,
    type: QueryTypes.SELECT,
    transaction,
  });

  // Aqui existe uma diferença importante:
  // lista vazia = o ID da variação não existe no catálogo.
  if (linhas.length === 0) {
    throw new Error("Variação não encontrada.");
  }

  // Os campos de estoque se repetem em cada linha da consulta.
  // Para saber o total e a manutenção, basta ler a primeira.
  const variacao = linhas[0];

  // Uma variação sem reservas também aparece, graças ao LEFT JOIN.
  // Nesse caso, agendamento_id vem nulo e a lista de reservas fica vazia.
  const reservas = linhas.filter((linha) => linha.agendamento_id !== null);

  const disponiveis = calcularDisponiveis(
    variacao,
    pedido,
    reservas,
    ignorarAgendamentoId
  );

  return {
    variacaoId: variacao.id,
    descricao: variacao.descricao,
    disponiveis,
  };
}

module.exports = { consultarDisponibilidade };