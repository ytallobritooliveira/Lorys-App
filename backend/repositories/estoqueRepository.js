const { linhas } = require("../services/dados");
const { calcularDisponiveis } = require("../services/disponibilidade");

// Um retrato do estoque e das reservas confirmadas cobre o período inteiro do calendário.
async function carregarReservas(ids, inicio, fim, transaction) {
  const registros = await linhas(`
    WITH reservas AS (
      SELECT i.variacao_id,i.agendamento_id,i.quantidade,a.inicio,a.fim,a.status
      FROM item_agendamento i JOIN agendamento a ON a.id=i.agendamento_id
      WHERE i.variacao_id=ANY($1::bigint[]) AND a.status='confirmado'
        AND a.fim >= $2::timestamptz - interval '2 days'
        AND a.inicio <= $3::timestamptz + interval '2 days'
    )
    SELECT v.id,v.descricao,v.categoria,v.ativa,v.qtd_total,v.qtd_manutencao,
           r.variacao_id,r.agendamento_id,r.quantidade,r.inicio,r.fim,r.status
    FROM variacao v LEFT JOIN reservas r ON r.variacao_id=v.id
    WHERE v.id=ANY($1::bigint[])`, [ids, inicio, fim], transaction);
  const modelos = new Map();
  for (const registro of registros) {
    if (!modelos.has(registro.id)) modelos.set(registro.id, { variacao: registro, reservas: [] });
    if (registro.agendamento_id != null) modelos.get(registro.id).reservas.push(registro);
  }
  return modelos;
}
async function consultarDisponibilidade(variacaoId, pedido, opcoes = {}) {
  const modelos = await carregarReservas([variacaoId], pedido.inicio, pedido.fim, opcoes.transaction);
  const modelo = modelos.get(String(variacaoId));
  if (!modelo) throw Error("Variação não encontrada.");
  return {
    variacaoId: modelo.variacao.id,
    descricao: modelo.variacao.descricao,
    disponiveis: calcularDisponiveis(modelo.variacao, pedido, modelo.reservas, opcoes.ignorarAgendamentoId),
  };
}
module.exports = { consultarDisponibilidade, carregarReservas };
