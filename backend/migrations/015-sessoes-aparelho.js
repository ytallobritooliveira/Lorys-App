async function up({ context: banco }) {
  await banco.query(`
    CREATE TABLE sessao_aparelho (
      id uuid PRIMARY KEY,
      usuario_id smallint NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
      versao_login integer NOT NULL,
      chave_hash bytea UNIQUE NOT NULL,
      anterior_hash bytea
    );
  `);
}

module.exports = { up };
