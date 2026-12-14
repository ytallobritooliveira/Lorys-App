// Preserva o estoque se a dona já cadastrou o tamanho no nome ou no modelo.
function chave(texto) {
  return texto.normalize("NFD").toLowerCase().replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(de|padrao)\b/g, "").replace(/[^a-z0-9]/g, "");
}

async function up({ context: banco }) {
  await banco.transaction(async (transaction) => {
    await banco.query("SELECT pg_advisory_xact_lock(174302, 1)", { transaction });
    const [itens] = await banco.query(
      "SELECT b.id, b.nome, v.descricao FROM brinquedo b LEFT JOIN variacao v ON v.brinquedo_id = b.id",
      { transaction },
    );
    const jaExiste = itens.some(({ nome, descricao }) =>
      /^fliperama(?:grande)?32(?:pol(?:egadas?)?)?$/.test(chave(nome + " " + (descricao || ""))));
    if (jaExiste) return;

    let familia = itens.find(item => chave(item.nome) === "fliperama");
    if (!familia) {
      const [criadas] = await banco.query("INSERT INTO brinquedo(nome) VALUES ('Fliperama') RETURNING id", { transaction });
      familia = criadas[0];
    }
    await banco.query(
      "INSERT INTO variacao(brinquedo_id, descricao, categoria, qtd_total) VALUES ($1, '32 polegadas', 'outro', 0)",
      { transaction, bind: [familia.id] },
    );
  });
}

module.exports = { up };
