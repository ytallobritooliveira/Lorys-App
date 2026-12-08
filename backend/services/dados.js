const { QueryTypes, Transaction } = require("sequelize");
const banco = require("../config/banco");

class ErroAPI extends Error {
  constructor(status, message, code = "DADOS_INVALIDOS") {
    super(message);
    this.status = status;
    this.code = code;
  }
}
function exigir(ok, mensagem, status = 400, code) {
  if (!ok) throw new ErroAPI(status, mensagem, code);
}
function linhas(sql, bind = [], transaction) {
  return banco.query(sql, { type: QueryTypes.SELECT, bind, transaction });
}
function escrita(operacao) {
  // Todas as mutações da locadora entram nesta fila curta, inclusive manutenção.
  // Trava transacional liberada pelo PostgreSQL no commit ou no rollback.
  return banco.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
    async (transaction) => {
      await linhas("SELECT pg_advisory_xact_lock(174302, 1)", [], transaction);
      return operacao(transaction);
    },
  );
}
function numero(v, nome, min = 0) {
  exigir(
    Number.isSafeInteger(v) && v >= min && v <= 2147483647,
    nome + " inválido.",
  );
  return v;
}
function texto(v, nome, max, obrigatorio = false) {
  exigir(
    typeof v === "string" &&
      v.trim().length <= max &&
      (!obrigatorio || v.trim().length > 0),
    "Confira " + nome + ".",
  );
  return v.trim();
}
function id(v) {
  const s = String(v);
  exigir(
    /^[1-9]\d{0,18}$/.test(s) && BigInt(s) <= 9223372036854775807n,
    "Identificador inválido.",
  );
  return s;
}
function conferirVersao(atual, versao) {
  exigir(
    atual.versao === versao,
    "O registro mudou. Atualize a tela e tente novamente.",
    409,
    "VERSAO",
  );
}
module.exports = {
  ErroAPI,
  exigir,
  linhas,
  escrita,
  numero,
  texto,
  id,
  conferirVersao,
};
