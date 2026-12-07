const bcrypt = require("bcryptjs");
const { QueryTypes } = require("sequelize");
const banco = require("./config/banco");

async function criarUsuario() {
  // O PowerShell vai fornecer esses valores só na hora do cadastro.
  // Padronizamos o e-mail para o login aceitar "Nome@" e "nome@" igualmente.
  const email = (process.env.LORYS_EMAIL || "").trim().toLowerCase();
  const senha = process.env.LORYS_SENHA;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Confira o e-mail informado.");
  }

  if (!senha || !senha.trim()) {
    throw new Error("Informe uma senha.");
  }

  if (Buffer.byteLength(senha, "utf8") > 72) {
    throw new Error("Escolha uma senha de até 72 bytes.");
  }

  // O 12 é o custo de cálculo do bcrypt. A biblioteca gera o sal aleatório.
  const hash = await bcrypt.hash(senha, 12);

  await banco.transaction(async (transaction) => {
    const inseridos = await banco.query(`
      INSERT INTO usuario (email, senha_hash)
      VALUES ($1, $2)
      ON CONFLICT (id) DO NOTHING
      RETURNING id, senha_hash
    `, {
      bind: [email, hash],
      type: QueryTypes.SELECT,
      transaction,
    });

    // Se já existe a conta de ID 1, o INSERT não devolve uma linha.
    if (inseridos.length === 0) {
      console.log("Já existe uma conta. O cadastro anterior foi preservado.");
      return;
    }

    // Confere a senha contra o hash que o PostgreSQL acabou de devolver.
    const confere = await bcrypt.compare(senha, inseridos[0].senha_hash);

    if (!confere) {
      throw new Error("A conferência da senha falhou.");
    }
  });
}

criarUsuario()
  .then(() => console.log("Cadastro verificado."))
  .catch((erro) => {
    console.error("Falha ao cadastrar:", erro.message);
    process.exitCode = 1;
  })
  .finally(() => banco.close());