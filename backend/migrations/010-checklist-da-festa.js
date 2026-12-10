async function up({ context: banco }) {
  await banco.query(`CREATE TABLE checklist_festa (
    agendamento_id bigint NOT NULL REFERENCES agendamento(id) ON DELETE CASCADE,
    chave text NOT NULL,
    descricao text,
    feito boolean NOT NULL DEFAULT false,
    PRIMARY KEY (agendamento_id, chave)
  )`);
}
module.exports = { up };
