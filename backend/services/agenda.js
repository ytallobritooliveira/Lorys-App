const {
  exigir,
  linhas,
  escrita,
  numero,
  texto,
  id,
  conferirVersao,
} = require("./dados");
const estoque = require("./estoque");
const { datasDoRecebimento } = require("./financeiro");
const { mesmoDiaEmSaoPaulo } = require("./disponibilidade");
const { despacharAvisos } = require("./notificacoes");
const {
  consultarDisponibilidade,
} = require("../repositories/estoqueRepository");

const consulta = `SELECT a.*,
  COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'variacao_id',v.id::text,'quantidade',i.quantidade,'nome',b.nome,'descricao',v.descricao,
    'categoria',v.categoria,'excluida',v.excluida,'precisa_monitor',v.precisa_monitor,'preco_unitario_centavos',i.preco_unitario_centavos) ORDER BY b.nome,v.descricao)
    FROM item_agendamento i JOIN variacao v ON v.id=i.variacao_id JOIN brinquedo b ON b.id=v.brinquedo_id
    WHERE i.agendamento_id=a.id), '[]'::jsonb) AS itens FROM agendamento a`;
async function obter(chave, t) {
  // Os pagamentos de todos os meses acompanham apenas o detalhe da festa.
  const [a] = await linhas(`SELECT festa.*,
    COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id',m.id::text,'tipo',m.tipo,'valor',m.valor,'data',m.data) ORDER BY m.id)
      FROM movimento_festa m WHERE m.festa_id=festa.id), '[]'::jsonb) AS recebimentos
    FROM (${consulta} WHERE a.id=$1) festa`, [id(chave)], t);
  exigir(a, "Festa não encontrada.", 404);
  return a;
}
function listar(mes) {
  exigir(
    /^\d{4}-(0[1-9]|1[0-2])$/.test(mes),
    "Informe o mês no formato AAAA-MM.",
  );
  return linhas(
    consulta +
      ` WHERE a.inicio < (($1::date + INTERVAL '1 month') AT TIME ZONE 'America/Sao_Paulo')
    AND a.fim > ($1::date::timestamp AT TIME ZONE 'America/Sao_Paulo') ORDER BY a.inicio,a.id`,
    [mes + "-01"],
  );
}
// Referência curta para cruzar a mensagem do WhatsApp com a agenda.
// A chave completa continua sendo usada para impedir gravações repetidas.
function protocoloSite(chave) {
  return chave ? "LY-" + chave.replaceAll("-", "").slice(0, 12).toUpperCase() : null;
}

async function listarPendentes() {
  // A dona decide tanto os pedidos do site quanto as festas que deixou pendentes no app.
  // Aqui não filtramos pelo mês do calendário.
  const pedidos = await linhas(consulta + " WHERE a.status='pendente' ORDER BY a.inicio, a.id");
  return pedidos.map(a => a.origem === "site"
    ? { ...a, protocolo: protocoloSite(a.chave_criacao) } : a);
}
function instante(s) {
  exigir(
    typeof s === "string" &&
      /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(
        s,
      ),
    "Informe a data com horário e fuso.",
  );
  const d = new Date(s);
  exigir(Number.isFinite(d.getTime()), "Data inválida.");
  const dia = new Date(s.slice(0, 10) + "T12:00Z");
  exigir(
    Number.isFinite(dia.getTime()) &&
      dia.toISOString().startsWith(s.slice(0, 10)),
    "Dia inexistente.",
  );
  return d;
}
async function conferir(item, periodo, ignorar, t) {
  const saldo = await consultarDisponibilidade(item.variacao_id, periodo, {
    transaction: t,
    ignorarAgendamentoId: ignorar,
  });
  exigir(
    saldo.disponiveis >= item.quantidade,
    `${item.nome} · ${item.descricao}: pedido ${item.quantidade}, disponível ${saldo.disponiveis}.`,
    409,
    "ESTOQUE_INSUFICIENTE",
  );
}
// Uma resposta pode se perder depois do COMMIT. Só confirme a repetição
// quando a chave ainda identificar o mesmo pedido pendente e os mesmos itens.
function mesmoPedidoPendente(a, p) {
  const itens = new Map(p.itens.map(i => [String(i.variacao_id), i.quantidade]));
  return a.status === "pendente" &&
    a.cliente_nome === texto(p.cliente_nome, "o nome", 150, true) &&
    a.cliente_telefone === texto(p.cliente_telefone, "o telefone", 30, true).replace(/\D/g, "") &&
    a.endereco === texto(p.endereco, "o endereço", 350, true) &&
    +new Date(a.inicio) === +instante(p.inicio) && +new Date(a.fim) === +instante(p.fim) &&
    a.observacoes === texto(p.observacoes ?? "", "as observações", 2000) &&
    itens.size === p.itens.length && itens.size === a.itens.length &&
    a.itens.every(i => itens.get(String(i.variacao_id)) === i.quantidade);
}

async function salvar(chave, p, origem = "manual") {
  let novoPedidoDoSite = false;
  const salvo = await escrita(async (t) => {
    const antigo = chave ? await obter(chave, t) : null;
    if (antigo) conferirVersao(antigo, p.versao);
    else {
      exigir(
        typeof p.chave_criacao === "string" &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            p.chave_criacao,
          ),
        "Informe a chave de criação.",
      );
      const [ja] = await linhas(
        "SELECT id,origem FROM agendamento WHERE chave_criacao=$1",
        [p.chave_criacao],
        t,
      );
      if (ja) {
        exigir(ja.origem === origem, "Use uma nova chave de criação.", 409);
        const existente = await obter(ja.id, t);
        if (origem !== "site") return existente;
        exigir(mesmoPedidoPendente(existente, p),
          "Esse envio já foi processado ou alterado. Confira com a locadora antes de reenviar.",
          409, "PEDIDO_PROCESSADO");
        return { protocolo: protocoloSite(existente.chave_criacao), repetido: true };
      }
    }
    const inicio = instante(p.inicio),
      fim = instante(p.fim);
    exigir(fim > inicio, "O fim deve ser depois do início.");
    if (origem === "site") {
      exigir(inicio > new Date(), "Escolha um horário futuro.");
      exigir(mesmoDiaEmSaoPaulo(inicio, fim), "A festa precisa começar e terminar no mesmo dia.");
    }
    const nome = texto(p.cliente_nome, "o nome", 150, true);
    const fone = texto(p.cliente_telefone, "o telefone", 30, true).replace(
      /[^\d]/g,
      "",
    );
    exigir(/^(55)?\d{10,11}$/.test(fone), "Telefone com DDD inválido.");
    const cpf = texto(p.cliente_cpf ?? "", "o CPF", 20).replace(/[.\- ]/g, "");
    exigir(!cpf || /^\d{11}$/.test(cpf), "O CPF precisa ter 11 dígitos.");
    const endereco = texto(p.endereco, "o endereço", 350, true);
    exigir(
      ["pendente", "confirmado", "cancelado"].includes(p.status),
      "Situação inválida.",
    );
    exigir(
      Array.isArray(p.itens) && p.itens.length > 0 && p.itens.length <= 200,
      "Escolha os itens da festa.",
    );
    const vistos = new Set(),
      itens = [];
    let sugestao = 0;
    for (const i of p.itens) {
      exigir(i && typeof i === "object" && !Array.isArray(i), "Item inválido.");
      const chaveItem = id(i.variacao_id);
      exigir(!vistos.has(chaveItem), "Variação repetida.");
      vistos.add(chaveItem);
      const quantidade = numero(i.quantidade, "Quantidade", 1);
      const anterior = antigo?.itens.find(item => item.variacao_id === chaveItem);
      if (anterior?.excluida) {
        // A dona ainda pode corrigir contato e valores de uma festa antiga.
        exigir(+inicio === +new Date(antigo.inicio) && +fim === +new Date(antigo.fim) &&
          quantidade === anterior.quantidade && (p.status === antigo.status || p.status === "cancelado"),
          "Este item saiu do estoque. Retire-o antes de alterar o período ou a quantidade.", 409);
      }
      const v = anterior?.excluida ? { ...anterior, id: chaveItem } : await estoque.obter(chaveItem, t);
      const item = {
        ...v,
        variacao_id: v.id,
        quantidade,
        preco_unitario_centavos:
          i.preco_unitario_centavos == null
            ? null
            : numero(i.preco_unitario_centavos, "Preço por unidade"),
      };
      if (p.status !== "cancelado" && !anterior?.excluida)
        await conferir(item, { inicio, fim }, antigo?.id, t);
      if (v.precisa_monitor) sugestao += quantidade;
      itens.push(item);
    }
    const total =
      p.valor_total_centavos == null
        ? null
        : numero(p.valor_total_centavos, "Total");
    const sinal = numero(p.sinal_centavos ?? 0, "Sinal");
    exigir(
      typeof (p.pago ?? false) === "boolean",
      "Situação do pagamento inválida.",
    );
    exigir(
      sinal <= (total ?? 0) && (!p.pago || total !== null),
      "Confira o sinal e o total combinado.",
    );
    const dados = [
      nome,
      fone,
      cpf || null,
      endereco,
      inicio,
      fim,
      p.status,
      numero(p.monitores ?? sugestao, "Monitores"),
      texto(p.observacoes ?? "", "as observações", 2000),
      total,
      sinal,
      p.pago ?? false,
      texto(p.forma_pagamento ?? "", "a forma de pagamento", 60),
    ];
    if (origem !== "site") await datasDoRecebimento(p, t);
    let agendamentoId, chaveGravada;
    if (antigo) {
      await linhas(
        `UPDATE agendamento SET cliente_nome=$1,cliente_telefone=$2,cliente_cpf=$3,endereco=$4,
        inicio=$5,fim=$6,status=$7,monitores=$8,observacoes=$9,valor_total_centavos=$10,
        sinal_centavos=$11,pago=$12,forma_pagamento=$13,versao=versao+1 WHERE id=$14 RETURNING id`,
        [...dados, antigo.id],
        t,
      );
      agendamentoId = antigo.id;
      await linhas(
        "DELETE FROM item_agendamento WHERE agendamento_id=$1 RETURNING agendamento_id",
        [antigo.id],
        t,
      );
    } else {
      const [novo] = await linhas(
        `INSERT INTO agendamento(cliente_nome,cliente_telefone,cliente_cpf,endereco,
        inicio,fim,status,monitores,observacoes,valor_total_centavos,sinal_centavos,pago,forma_pagamento,
        origem,chave_criacao) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id, chave_criacao`,
        [...dados, origem, p.chave_criacao],
        t,
      );
      agendamentoId = novo.id;
      chaveGravada = novo.chave_criacao;
      novoPedidoDoSite = origem === "site";
    }
    // Um único envio ao PostgreSQL grava todas as linhas da festa.
    await linhas(
      `INSERT INTO item_agendamento(agendamento_id,variacao_id,quantidade,preco_unitario_centavos)
       SELECT $1, item.id, item.qtd, item.preco FROM
       unnest($2::bigint[], $3::integer[], $4::bigint[]) AS item(id,qtd,preco) RETURNING variacao_id`,
      [agendamentoId, itens.map(i => i.variacao_id), itens.map(i => i.quantidade), itens.map(i => i.preco_unitario_centavos)], t,
    );
    if (novoPedidoDoSite) {
      await linhas("INSERT INTO aviso_pedido(pedido_id) VALUES($1) RETURNING pedido_id", [agendamentoId], t);
    }
    return novoPedidoDoSite
      ? { protocolo: protocoloSite(chaveGravada), repetido: false }
      : obter(agendamentoId, t);
  });
  // Aqui o banco já confirmou a gravação. Reenvios da mesma chave não avisam de novo.
  if (novoPedidoDoSite) despacharAvisos();
  return salvo;
}
function situacao(chave, status, versao) {
  return escrita(async (t) => {
    const a = await obter(chave, t);
    exigir(["confirmado", "cancelado"].includes(status), "Situação inválida.");
    if (a.status === status) return a; // Retry após uma resposta perdida.
    if (versao !== undefined) conferirVersao(a, versao);
    if (status === "confirmado") {
      exigir(
        a.status === "pendente" && a.itens.length,
        "Só é possível confirmar uma festa pendente com itens.",
        409,
      );
      for (const i of a.itens) await conferir(i, a, a.id, t);
    }
    await linhas(
      "UPDATE agendamento SET status=$1,versao=versao+1 WHERE id=$2 RETURNING id",
      [status, a.id],
      t,
    );
    return obter(a.id, t);
  });
}
function excluir(chave, versao) {
  return escrita(async (t) => {
    const a = await obter(chave, t);
    conferirVersao(a, versao);
    await linhas("DELETE FROM agendamento WHERE id=$1 RETURNING id", [a.id], t);
  });
}
module.exports = { listar, listarPendentes, obter, salvar, situacao, excluir };
