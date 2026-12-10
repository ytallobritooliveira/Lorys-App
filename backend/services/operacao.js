const { createHash } = require("node:crypto");
const { linhas, escrita, exigir, id, texto } = require("./dados");
const agenda = require("./agenda");

async function roteiro(dia) {
  exigir(typeof dia === "string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(dia), "Informe um dia válido.");
  const data = new Date(dia + "T12:00:00Z");
  exigir(Number.isFinite(+data) && data.toISOString().startsWith(dia), "Dia inexistente.");
  // A retirada à meia-noite pertence ao novo dia, inclusive na virada do mês.
  return linhas(`SELECT a.id::text AS festa_id, a.cliente_nome, a.endereco, passo.tipo, passo.horario
    FROM agendamento a CROSS JOIN LATERAL (VALUES ('entrega',a.inicio),('retirada',a.fim)) passo(tipo,horario)
    WHERE a.status='confirmado'
      AND passo.horario >= ($1::date::timestamp AT TIME ZONE 'America/Sao_Paulo')
      AND passo.horario < (($1::date+1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
    ORDER BY passo.horario, passo.tipo DESC, a.id`, [dia]);
}

function tarefasDaFesta(festa) {
  const tarefas = festa.itens.map(i => ({
    chave: "item-" + i.variacao_id + "-" + i.quantidade,
    descricao: i.quantidade + " × " + i.nome + " · " + i.descricao,
  }));
  if (festa.itens.some(i => i.categoria === "inflavel")) tarefas.push(
    { chave: "motor", descricao: "Motor" }, { chave: "extensao", descricao: "Extensão" }, { chave: "lona", descricao: "Lona" },
  );
  if (festa.itens.some(i => /futebol.*sab[aã]o/i.test(i.nome + " " + i.descricao))) {
    tarefas.push({ chave: "sabao", descricao: "Sabão" });
  }
  if (festa.monitores > 0) tarefas.push({ chave: "monitores-" + festa.monitores, descricao: "Conferir monitores (" + festa.monitores + ")" });
  return tarefas;
}
async function checklist(festaId, t) {
  const festa = await agenda.obter(festaId, t);
  const salvos = await linhas("SELECT chave, descricao, feito FROM checklist_festa WHERE agendamento_id=$1 ORDER BY descricao,chave", [festa.id], t);
  const porChave = new Map(salvos.map(r => [r.chave, r]));
  return [...tarefasDaFesta(festa).map(r => ({ ...r, feito: porChave.get(r.chave)?.feito || false, extra: false })),
    ...salvos.filter(r => r.descricao != null).map(r => ({ ...r, extra: true }))];
}
function marcar(festaId, chave, feito) {
  exigir(typeof feito === "boolean", "Informe se a tarefa está pronta.");
  return escrita(async t => {
    const tarefas = await checklist(festaId, t);
    exigir(tarefas.some(r => r.chave === chave), "A tarefa mudou. Atualize o checklist.", 409);
    await linhas(`INSERT INTO checklist_festa(agendamento_id,chave,feito) VALUES($1,$2,$3)
      ON CONFLICT(agendamento_id,chave) DO UPDATE SET feito=EXCLUDED.feito RETURNING chave`, [id(festaId), chave, feito], t);
    return tarefas.map(r => r.chave === chave ? { ...r, feito } : r);
  });
}
function adicionar(festaId, valor) {
  const descricao = texto(valor, "a descrição da tarefa", 120, true);
  // Reenviar a mesma tarefa após perder a conexão não gera duas linhas.
  const chave = "extra-" + createHash("sha256").update(descricao.normalize("NFC").toLowerCase()).digest("hex");
  return escrita(async t => {
    await agenda.obter(festaId, t);
    await linhas(`INSERT INTO checklist_festa(agendamento_id,chave,descricao) VALUES($1,$2,$3)
      ON CONFLICT DO NOTHING RETURNING chave`, [id(festaId), chave, descricao], t);
    return checklist(festaId, t);
  });
}
module.exports = { roteiro, checklist, marcar, adicionar };
