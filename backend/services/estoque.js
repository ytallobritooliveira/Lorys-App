const {
  exigir,
  linhas,
  escrita,
  numero,
  texto,
  id,
  conferirVersao,
} = require("./dados");
const { calcularDisponiveis } = require("./disponibilidade");

const campos = `SELECT v.*, b.nome FROM variacao v JOIN brinquedo b ON b.id=v.brinquedo_id`;
const listar = () =>
  linhas(campos + " ORDER BY lower(b.nome),lower(v.descricao),v.id");
async function obter(chave, t) {
  const [v] = await linhas(campos + " WHERE v.id=$1", [id(chave)], t);
  exigir(v, "Variação não encontrada.", 404);
  return v;
}

async function validarCompromissos(nova, t) {
  // Festas ainda em andamento/futuras devem caber após a modificação.
  // O histórico recente também participa do cálculo da folga e do uso diário.
  const reservas = await linhas(
    `
    SELECT a.id AS agendamento_id, i.variacao_id,i.quantidade,a.status,a.inicio,a.fim,
           (a.fim > CURRENT_TIMESTAMP) AS em_aberto
    FROM item_agendamento i JOIN agendamento a ON a.id=i.agendamento_id
    WHERE i.variacao_id=$1 AND a.status='confirmado'
      AND a.fim >= CURRENT_TIMESTAMP - INTERVAL '2 days'`,
    [nova.id],
    t,
  );
  for (const r of reservas.filter((r) => r.em_aberto)) {
    exigir(
      nova.ativa &&
        calcularDisponiveis(nova, r, reservas, r.agendamento_id) >=
          r.quantidade,
      "Esta alteração compromete a festa #" +
        r.agendamento_id +
        ". Ajuste a festa primeiro.",
      409,
      "RESERVADO",
    );
  }
}
function salvar(chave, p) {
  return escrita(async (t) => {
    const anterior = chave ? await obter(chave, t) : null;
    if (anterior) conferirVersao(anterior, p.versao);
    const nome = texto(p.nome, "o nome", 255, true);
    const descricao = texto(p.descricao, "a variação", 255, true);
    const qtd = numero(p.qtd_total, "Estoque total");
    const manut = numero(p.qtd_manutencao, "Manutenção");
    exigir(manut <= qtd, "A manutenção ultrapassa o estoque total.");
    exigir(
      ["inflavel", "barraca", "outro"].includes(p.categoria),
      "Escolha a categoria.",
    );
    exigir(
      typeof p.ativa === "boolean" && typeof p.precisa_monitor === "boolean",
      "Informe situação e monitor.",
    );
    const base =
      p.preco_base_centavos == null
        ? null
        : numero(p.preco_base_centavos, "Preço base");
    if (
      anterior &&
      (qtd - manut < anterior.qtd_total - anterior.qtd_manutencao ||
        (anterior.ativa && !p.ativa) ||
        (p.categoria === "outro" && anterior.categoria !== "outro"))
    ) {
      await validarCompromissos({ ...anterior, ...p, id: anterior.id }, t);
    }
    const [familia] = await linhas(
      `
      INSERT INTO brinquedo(nome) VALUES($1)
      ON CONFLICT(nome) DO UPDATE SET nome=EXCLUDED.nome RETURNING id`,
      [nome],
      t,
    );
    const valores = [
      familia.id,
      descricao,
      qtd,
      manut,
      p.categoria,
      p.ativa,
      p.precisa_monitor,
      base,
    ];
    let resultado;
    if (anterior) {
      [resultado] = await linhas(
        `UPDATE variacao SET brinquedo_id=$1,descricao=$2,qtd_total=$3,
        qtd_manutencao=$4,categoria=$5,ativa=$6,precisa_monitor=$7,preco_base_centavos=$8,
        versao=versao+1 WHERE id=$9 RETURNING id`,
        [...valores, anterior.id],
        t,
      );
    } else {
      [resultado] = await linhas(
        `INSERT INTO variacao(brinquedo_id,descricao,qtd_total,qtd_manutencao,
        categoria,ativa,precisa_monitor,preco_base_centavos) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        valores,
        t,
      );
    }
    return obter(resultado.id, t);
  });
}
module.exports = { listar, obter, salvar };
