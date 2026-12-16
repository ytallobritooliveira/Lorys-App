const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { createHmac, randomBytes, randomUUID } = require("node:crypto");
const { linhas, exigir } = require("../services/dados");

const hex = process.env.JWT_SECRET || "";
if (!/^[a-f0-9]{64}$/i.test(hex))
  throw new Error("Configure JWT_SECRET com 64 caracteres hexadecimais.");
const chave = Buffer.from(hex, "hex");
function tokenDeAcesso(usuario, sessao) {
  return jwt.sign({ v: usuario.versao_login, sid: sessao }, chave, {
    algorithm: "HS256",
    subject: String(usuario.id),
    expiresIn: "8h",
    issuer: "lorys-api",
  });
}

function resumo(valor) {
  exigir(typeof valor === "string" && /^[a-f0-9]{64}$/.test(valor), "Entre novamente.", 401, "SESSAO");
  return createHmac("sha256", chave).update("aparelho:" + valor).digest();
}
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
  if (req.body.lembrar !== true) return res.json({ token: tokenDeAcesso(u) });

  const sessao = randomUUID();
  const renovacao = randomBytes(32).toString("hex");
  await linhas(
    `INSERT INTO sessao_aparelho(id, usuario_id, versao_login, chave_hash)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [sessao, u.id, u.versao_login, resumo(renovacao)],
  );
  res.json({ token: tokenDeAcesso(u, sessao), renovacao });
}

async function renovar(req, res) {
  const { renovacao, proxima } = req.body;
  const atual = resumo(renovacao);
  const nova = resumo(proxima);
  exigir(renovacao !== proxima, "A chave precisa mudar.", 400);
  // O aparelho já guardou as duas chaves. Se perder a resposta pode repetir
  // o mesmo par, mas a chave anterior sozinha não autoriza outra troca.
  const [u] = await linhas(
    `UPDATE sessao_aparelho s SET anterior_hash=$1, chave_hash=$2
     FROM usuario u WHERE s.usuario_id=u.id AND s.versao_login=u.versao_login
       AND (s.chave_hash=$1 OR (s.anterior_hash=$1 AND s.chave_hash=$2))
     RETURNING u.id, u.versao_login, s.id AS sessao`,
    [atual, nova],
  );
  exigir(u, "Entre novamente.", 401, "SESSAO");
  res.json({ token: tokenDeAcesso(u, u.sessao) });
}

async function sair(req, res) {
  const { renovacao, proxima } = req.body;
  await linhas("DELETE FROM sessao_aparelho WHERE chave_hash IN ($1,$2) RETURNING id",
    [resumo(renovacao), resumo(proxima)]);
  res.sendStatus(204);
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
  // Versões antigas do app e sessões web usam o JWT de oito horas sem sid.
  const [u] = payload.sid
    ? await linhas(`SELECT u.versao_login FROM usuario u
        JOIN sessao_aparelho s ON s.usuario_id=u.id AND s.versao_login=u.versao_login
        WHERE u.id=1 AND s.id=$1`, [payload.sid])
    : await linhas("SELECT versao_login FROM usuario WHERE id=1");
  exigir(
    payload.sub === "1" && u?.versao_login === payload.v,
    "Entre novamente.",
    401,
    "SESSAO",
  );
  next();
}
module.exports = { login, autenticar, renovar, sair };
