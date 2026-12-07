const banco = require("./config/banco");

async function testarConexao() {
  try {
    // Faz uma consulta simples para conferir a conexão.
    await banco.authenticate();
    console.log("Sequelize conectado ao Neon!");
  } catch (erro) {
    console.error("Falha na conexão:", erro.original?.code || erro.name);
  } finally {
    await banco.close(); // Libera a conexão ao terminar o teste.
  }
}

testarConexao();