const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { linhas, exigir } = require("../services/dados");

const hex = process.env.JWT_SECRET || "";
if (!/^[a-f0-9]{64}$/i.test(hex))
  throw new Error("Configure JWT_SECRET com 64 caracteres hexadecimais.");
const chave = Buffer.from(hex, "hex");
async function login(req, res) {
  const { email, senha } = req.body || {};
  exigir(
    typeof email === "string" &&
      email.trim() &&
      typeof senha === "string" &&
      senha &&
      Buffer.byteLength(senha) <= 72,
    "Confira o e-mail e a senha.",
  );
  const [u] = await linhas(
    "SELECT id,email,senha_hash,versao_login FROM usuario WHERE id=1",
  );
  const ok = u && (await bcrypt.compare(senha, u.senha_hash));
  exigir(
    ok && email.trim().toLowerCase() === u.email,
    "E-mail ou senha incorretos.",
    401,
    "CREDENCIAIS",
  );
  const token = jwt.sign({ v: u.versao_login }, chave, {
    algorithm: "HS256",
    subject: String(u.id),
    expiresIn: "8h",
    issuer: "lorys-api",
  });
  res.json({ token });
}
async function autenticar(req, res, next) {
  const token = /^Bearer ([^ ]+)$/.exec(req.get("Authorization") || "")?.[1];
  let payload;
  try {
    payload = jwt.verify(token, chave, {
      algorithms: ["HS256"],
      issuer: "lorys-api",
    });
  } catch {
    return res.status(401).json({ erro: "Entre novamente.", codigo: "SESSAO" });
  }
  const [u] = await linhas("SELECT versao_login FROM usuario WHERE id=1");
  exigir(
    payload.sub === "1" && u?.versao_login === payload.v,
    "Entre novamente.",
    401,
    "SESSAO",
  );
  next();
}
module.exports = { login, autenticar };
