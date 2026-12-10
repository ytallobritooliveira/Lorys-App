async function up({ context: banco }) {
  await banco.query(`CREATE TABLE aviso_pedido (
    pedido_id bigint PRIMARY KEY REFERENCES agendamento(id) ON DELETE CASCADE,
    proxima_tentativa timestamptz NOT NULL DEFAULT now(),
    tentativas integer NOT NULL DEFAULT 0
  )`);
}
module.exports = { up };
