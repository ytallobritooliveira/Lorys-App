async function up({ context: banco }) {
  await banco.query(`
    ALTER TABLE variacao
      ADD COLUMN categoria VARCHAR(20) NOT NULL DEFAULT 'outro',
      ADD COLUMN ativa BOOLEAN NOT NULL DEFAULT TRUE,
      ADD CONSTRAINT variacao_categoria_valida
        CHECK (categoria IN ('inflavel', 'barraca', 'outro'));
  `);
}

module.exports = { up };