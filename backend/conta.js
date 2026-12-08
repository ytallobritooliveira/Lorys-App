// Executado localmente pelo CONFIGURAR-CONTA.cmd. Não registra dados de acesso.
const bcrypt = require("bcryptjs");
const { linhas, exigir, escrita } = require("./services/dados");
const banco = require("./config/banco");
async function configurar() {
  const email = (process.env.LORYS_EMAIL || "").trim().toLowerCase();
  const senha = process.env.LORYS_SENHA || "";
  exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Confira o e-mail.");
  exigir(
    senha.trim().length >= 12 && Buffer.byteLength(senha) <= 72,
    "Use uma senha exclusiva com pelo menos 12 caracteres e até 72 bytes.",
  );
  const hash = await bcrypt.hash(senha, 12);
  await escrita(async (t) => {
    const [u] = await linhas("SELECT email FROM usuario WHERE id=1", [], t);
    if (u) {
      exigir(
        u.email === email,
        "O e-mail informado não é o da conta cadastrada.",
      );
      await linhas(
        "UPDATE usuario SET senha_hash=$1,versao_login=versao_login+1 WHERE id=1 RETURNING id",
        [hash],
        t,
      );
    } else {
      await linhas(
        "INSERT INTO usuario(email,senha_hash) VALUES($1,$2) RETURNING id",
        [email, hash],
        t,
      );
    }
  });
}
configurar()
  .then(() => console.log("Conta configurada. Entre com a nova senha."))
  .catch((e) => {
    console.error(
      e.status
        ? e.message
        : "Falha ao configurar. Confira as migrações e a conexão.",
    );
    process.exitCode = 1;
  })
  .finally(() => banco.close());
