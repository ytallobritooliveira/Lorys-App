const { Umzug, SequelizeStorage } = require("umzug");
const banco = require("./config/banco");

const migrador = new Umzug({
  migrations: { glob: "migrations/*.js" },          // Onde ficam as mudanças.
  context: banco,                                  // Conexão usada por cada arquivo.
  storage: new SequelizeStorage({ sequelize: banco }),
  logger: console,
});

async function migrar() {
  try {
    const aplicadas = await migrador.up();
    console.log("Migrações aplicadas agora:", aplicadas.length);
  } catch (erro) {
    console.error("Falha na migração:", erro.cause?.message || erro.message);
    process.exitCode = 1;
  } finally {
    await banco.close();
  }
}

migrar();