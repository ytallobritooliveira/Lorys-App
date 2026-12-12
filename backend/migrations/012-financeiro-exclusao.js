async function up({ context: banco }) {
  await banco.transaction(async transaction => {
    await banco.query(`
      ALTER TABLE despesas ALTER COLUMN descricao DROP NOT NULL;
      CREATE INDEX movimentos_por_festa ON movimento_festa(festa_id);

      ALTER TABLE movimento_festa ADD CONSTRAINT movimento_festa_agendamento_fk
        FOREIGN KEY (festa_id) REFERENCES agendamento(id) ON DELETE CASCADE NOT VALID;
      DELETE FROM movimento_festa m WHERE NOT EXISTS
        (SELECT 1 FROM agendamento a WHERE a.id = m.festa_id);
      ALTER TABLE movimento_festa VALIDATE CONSTRAINT movimento_festa_agendamento_fk;
    `, { transaction });
  });
}
module.exports = { up };
