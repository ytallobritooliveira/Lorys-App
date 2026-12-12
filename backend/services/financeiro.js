const { exigir, linhas, escrita, id, numero, texto } = require("./dados");

function dataCivil(data) {
  exigir(typeof data === "string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(data), "Informe uma data válida.");
  const dia = new Date(data + "T12:00:00Z");
  exigir(Number.isFinite(+dia) && dia.toISOString().slice(0, 10) === data, "Dia inválido.");
  return data;
}

// As datas são locais à transação. Gravações por versões antigas ficam disponíveis para conciliação.
async function datasDoRecebimento(p, t) {
  if (p.data_sinal == null && p.data_pagamento == null) return;
  await linhas(
    "SELECT set_config('lorys.data_sinal',$1,true), set_config('lorys.data_pagamento',$2,true)",
    [
      p.data_sinal == null ? "" : dataCivil(p.data_sinal),
      p.data_pagamento == null ? "" : dataCivil(p.data_pagamento),
    ],
    t,
  );
}

async function painel(mes) {
  exigir(
    typeof mes === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(mes),
    "Informe o mês no formato AAAA-MM.",
  );
  // Uma consulta dá aos totais, gráficos e extrato a mesma fotografia dos dados.
  const [dados] = await linhas(
    `
    WITH limites AS (SELECT $1::date AS inicio, $1::date + interval '1 month' AS fim),
    movimentos AS (
      SELECT data, valor, tipo AS categoria, cliente AS descricao, origem, forma, festa_id::text, 'f-'||id AS chave
      FROM movimento_festa, limites WHERE data >= inicio - interval '5 months' AND data < fim
      UNION ALL
      SELECT data,-valor_centavos,categoria,coalesce(descricao,categoria),NULL,NULL,NULL,'d-'||id
      FROM despesas, limites WHERE data >= inicio - interval '5 months' AND data < fim
    ), meses AS (
      SELECT serie::date AS inicio FROM limites, generate_series(inicio - interval '5 months', inicio, interval '1 month') serie
    ), historico AS (
      SELECT to_char(m.inicio,'YYYY-MM') AS mes,
        coalesce(sum(valor) FILTER (WHERE valor>0),0) AS entradas,
        coalesce(-sum(valor) FILTER (WHERE valor<0),0) AS saidas
      FROM meses m LEFT JOIN movimentos v ON v.data >= m.inicio AND v.data < m.inicio + interval '1 month'
      GROUP BY m.inicio
    ), previsto AS (
      SELECT count(*) AS festas_no_mes, count(*) FILTER (WHERE status='confirmado') AS festas_confirmadas,
        count(*) FILTER (WHERE status='pendente') AS pedidos_pendentes,
        coalesce(sum(valor_total_centavos) FILTER (WHERE status='confirmado'),0) AS contratado,
        coalesce(sum(valor_total_centavos-sinal_centavos) FILTER (WHERE status='confirmado' AND NOT pago),0) AS a_receber,
        count(*) FILTER (WHERE status='confirmado' AND valor_total_centavos IS NULL) AS sem_preco
      FROM agendamento a CROSS JOIN limites l WHERE a.status IN ('confirmado','pendente')
        AND a.inicio >= (l.inicio::timestamp AT TIME ZONE 'America/Sao_Paulo')
        AND a.inicio < (l.fim AT TIME ZONE 'America/Sao_Paulo')
    )
    SELECT (SELECT jsonb_agg(to_jsonb(h) ORDER BY mes) FROM historico h) AS historico,
      coalesce((SELECT jsonb_agg(to_jsonb(v) ORDER BY data DESC,chave) FROM movimentos v, limites l WHERE v.data>=l.inicio),'[]') AS extrato,
      coalesce((SELECT jsonb_agg(jsonb_build_object('id',id::text,'descricao',cliente,'categoria',tipo,'valor',valor,'festa_id',festa_id::text) ORDER BY id)
        FROM movimento_festa WHERE data IS NULL),'[]') AS sem_data,
      (SELECT to_jsonb(p) FROM previsto p) AS previsto`,
    [mes + "-01"],
  );
  return dados;
}

async function datar(chave, data) {
  const [mov] = await linhas(
    "UPDATE movimento_festa SET data=$2::date WHERE id=$1 AND (data IS NULL OR data=$2::date) RETURNING id",
    [id(chave), dataCivil(data)],
  );
  exigir(mov, "Este lançamento mudou. Atualize o financeiro.", 409);
}

async function despesa(p) {
  const data = dataCivil(p.data);
  const descricao = texto(p.descricao ?? "", "a descrição", 200) || null;
  const categoria = texto(p.categoria, "a categoria", 60, true);
  const valor = numero(p.valor_centavos, "Valor", 1);
  exigir(
    typeof p.chave_criacao === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(p.chave_criacao),
    "Chave da despesa inválida.",
  );
  return escrita(async (t) => {
    const [linha] = await linhas(
      `INSERT INTO despesas(data,descricao,categoria,valor_centavos,chave_criacao)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT(chave_criacao) DO NOTHING RETURNING id`,
      [data, descricao, categoria, valor, p.chave_criacao],
      t,
    );
    if (linha) return linha;
    const [anterior] = await linhas(
      `SELECT id FROM despesas WHERE chave_criacao=$1 AND data=$2 AND
      descricao IS NOT DISTINCT FROM $3 AND categoria=$4 AND valor_centavos=$5`,
      [p.chave_criacao, data, descricao, categoria, valor],
      t,
    );
    exigir(anterior, "A despesa anterior já foi salva com outros dados. Reabra o formulário.", 409);
    return anterior;
  });
}

module.exports = { painel, despesa, datar, datasDoRecebimento };
