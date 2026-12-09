// O migrador entrega a conexão com o banco quando chama a função up.
async function up({ context: banco }) {
  await banco.query(`
    ALTER TABLE usuario
    ADD COLUMN expo_push_token TEXT;
  `);
}

module.exports = { up };