async function up({ context: banco }) {
  // Cada canal confirma os próprios envios e pode tentar de novo independentemente.
  await banco.query(`CREATE TABLE aviso_whatsapp (
    pedido_id bigint PRIMARY KEY REFERENCES agendamento(id) ON DELETE CASCADE,
    proxima_tentativa timestamptz NOT NULL DEFAULT now(),
    tentativas integer NOT NULL DEFAULT 0
  )`);
}
module.exports = { up };
