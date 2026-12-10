async function up({ context: banco }) {
  await banco.transaction(async (transaction) => {
    // Festas antigas continuam ligadas ao item original. O nome pode ser usado de novo.
    await banco.query(`
      ALTER TABLE variacao ADD COLUMN excluida boolean NOT NULL DEFAULT false,
        DROP CONSTRAINT variacao_descricao_unica,
        ADD CONSTRAINT variacao_excluida_inativa CHECK (NOT excluida OR NOT ativa);
      CREATE UNIQUE INDEX variacao_descricao_disponivel
        ON variacao (brinquedo_id, descricao) WHERE NOT excluida;
    `, { transaction });
  });
}
module.exports = { up };
