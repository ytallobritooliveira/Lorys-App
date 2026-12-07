async function up({ context: banco }) {
  await banco.query(`
    CREATE TABLE usuario (
      id SMALLINT PRIMARY KEY DEFAULT 1,
      email TEXT NOT NULL CHECK (trim(email) <> ''),
      senha_hash TEXT NOT NULL,

      CONSTRAINT usuario_conta_unica CHECK (id = 1)
    );
  `);
}

module.exports = { up };