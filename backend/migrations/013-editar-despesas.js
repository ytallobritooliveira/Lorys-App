async function up({ context: banco }) {
  await banco.query(`
    ALTER TABLE despesas
      ADD COLUMN versao integer NOT NULL DEFAULT 1,
      ADD COLUMN excluida boolean NOT NULL DEFAULT false
  `);
}
module.exports = { up };
