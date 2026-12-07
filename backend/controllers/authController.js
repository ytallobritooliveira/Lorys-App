const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { QueryTypes } = require("sequelize");
const banco = require("../config/banco");

// A chave criada no passo anterior tem 64 dígitos hexadecimais.
const chaveHex = process.env.JWT_SECRET || "";

if (!/^[0-9a-f]{64}$/i.test(chaveHex)) {
  throw new Error("Confira a configuração de JWT_SECRET no backend.");
}

const chave = Buffer.from(chaveHex, "hex");

async function login(req, res) {
  // Express coloca o JSON enviado pelo cliente dentro de req.body.
  const { email, senha } = req.body || {};

  if (typeof email !== "string" || typeof senha !== "string") {
    return res.status(400).json({ erro: "Informe e-mail e senha." });
  }

  // O cadastro também padronizou o e-mail em letras minúsculas.
  // A senha é comparada exatamente como a dona digitou.
  const emailDigitado = email.trim().toLowerCase();

  if (!emailDigitado || !senha || Buffer.byteLength(senha, "utf8") > 72) {
    return res.status(400).json({ erro: "Confira o e-mail e a senha." });
  }

  try {
    // Nosso banco permite uma única conta, sempre com id = 1.
    const [usuario] = await banco.query(
      "SELECT id, email, senha_hash FROM usuario WHERE id = 1",
      { type: QueryTypes.SELECT }
    );

    // compare() recebe a senha digitada e o hash que veio do Neon.
    const senhaCorreta = usuario
      ? await bcrypt.compare(senha, usuario.senha_hash)
      : false;

    if (!senhaCorreta || usuario.email !== emailDigitado) {
      return res.status(401).json({ erro: "E-mail ou senha incorretos." });
    }

    // "subject" identifica quem fez login. Dentro do JWT ele se chama "sub".
    const token = jwt.sign({}, chave, {
      algorithm: "HS256",
      subject: String(usuario.id),
      expiresIn: "8h",
    });

    res.set("Cache-Control", "no-store");
    return res.status(200).json({ token });
  } catch (erro) {
    // O terminal informa o tipo da falha. O cliente recebe uma mensagem simples.
    console.error("Falha ao processar login:", erro.name);
    return res.status(500).json({ erro: "Não foi possível fazer login agora." });
  }
}

module.exports = { login };