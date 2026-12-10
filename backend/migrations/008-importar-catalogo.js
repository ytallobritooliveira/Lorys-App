// Retrato do catálogo publicado. A quantidade real é informada pela dona.
const modelos = [
  ["Centopeia gigante", "Padrão", "inflavel", true],
  ["Tobogã premium", "Padrão", "inflavel", true],
  ["Futebol de sabão", "10 × 5 m", "inflavel", true],
  ["Futebol de sabão", "8 × 4 m", "inflavel", true],
  ["Touro mecânico", "Padrão", "outro", true],
  ["Guerra de cotonetes", "Padrão", "inflavel", true],
  ["Pula-pula", "4,27 m", "outro", true],
  ["Pula-pula", "3 m", "outro", true],
  ["Pula-pula", "2,44 m", "outro", true],
  ["Piscina de bolinhas", "1,5 × 1,5 m", "outro", false],
  ["Piscina de bolinhas", "2 × 2 m", "outro", false],
  ["Mini tobogã", "Padrão", "inflavel", false],
  ["Castelinho", "Padrão", "inflavel", false],
  ["Fliperama", "Padrão", "outro", false],
  ["Canhão de espuma", "Padrão", "outro", false],
  ["Pingue-pongue", "Padrão", "outro", false],
  ["Air-game", "Padrão", "outro", false],
  ["Corrida maluca", "Padrão", "inflavel", false],
  ["Pebolim", "Padrão", "outro", false],
  ["Tombo Legal", "Padrão", "outro", false],
  ["Basquete eletrônico", "Padrão", "outro", false],
  ["Barraca", "Pipoca", "barraca", false],
  ["Barraca", "Algodão-doce", "barraca", false],
  ["Barraca", "Crepe", "barraca", false],
  ["Barraca", "Batata frita", "barraca", false],
  ["Barraca", "Hot dog", "barraca", false],
  ["Mesas e cadeiras", "1 mesa e 4 cadeiras", "outro", false],
  ["Personagem", "Minnie", "outro", false],
  ["Personagem", "Sonic", "outro", false],
  ["Playground", "Padrão", "outro", false],
  ["Decoração de aniversário", "Padrão", "outro", false],
];

function normalizar(texto) {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/×/g, "x").replace(/\bmetros?\b/g, "m").replace(/\b(de|padrao)\b/g, "")
    .replace(/[^a-z0-9]/g, "").replace(/(\d)m$/, "$1")
    .replace(/^mesapebolim/, "pebolim").replace(/^pingpong/, "pinguepongue");
}
async function up({ context: banco }) {
  await banco.transaction(async (transaction) => {
    const consultar = async (sql, bind = []) => (await banco.query(sql, { bind, transaction }))[0];
    await consultar("SELECT pg_advisory_xact_lock(174302, 1)");
    const atuais = await consultar("SELECT b.nome,v.descricao FROM variacao v JOIN brinquedo b ON b.id=v.brinquedo_id");
    const familias = await consultar("SELECT id,nome FROM brinquedo ORDER BY id");
    const porNome = new Map(familias.map((b) => [normalizar(b.nome), b.id]));
    const existentes = new Set(atuais.map((v) => normalizar(v.nome + " " + v.descricao)));
    for (const [nome, descricao, categoria, monitor] of modelos) {
      if (existentes.has(normalizar(nome + " " + descricao))) continue;
      const chave = normalizar(nome);
      if (!porNome.has(chave)) {
        const [nova] = await consultar("INSERT INTO brinquedo(nome) VALUES($1) RETURNING id", [nome]);
        porNome.set(chave, nova.id);
      }
      await consultar(`INSERT INTO variacao(brinquedo_id,descricao,categoria,precisa_monitor,qtd_total)
        VALUES($1,$2,$3,$4,0)`, [porNome.get(chave), descricao, categoria, monitor]);
    }
  });
}
module.exports = { up };
