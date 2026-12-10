const { exigir, id, numero } = require("./dados");
const { calcularDisponiveis } = require("./disponibilidade");
const { carregarReservas } = require("../repositories/estoqueRepository");

const DIA = 86400000;
const horaValida = /^([01]\d|2[0-3]):[0-5]\d$/;
const dois = n => String(n).padStart(2, "0");
const horaSP = data => new Date(+data - 3 * 3600000).toISOString().slice(11, 16);
function itensSolicitados(valor) {
  exigir(typeof valor === "string", "Escolha ao menos um brinquedo.");
  const pares = valor.split(",");
  exigir(pares.length <= 200, "Muitos itens na consulta.");
  const itens = new Map();
  for (const par of pares) {
    exigir(/^\d{1,19}:\d{1,10}$/.test(par), "Confira os brinquedos e quantidades.");
    const [chave, qtd] = par.split(":");
    const modelo = id(chave);
    exigir(!itens.has(modelo), "Variação repetida.");
    itens.set(modelo, numero(Number(qtd), "Quantidade", 1));
  }
  return itens;
}
async function consultar(q) {
  exigir(typeof q.mes === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(q.mes), "Informe um mês válido.");
  exigir(typeof q.inicio === "string" && horaValida.test(q.inicio) &&
    typeof q.fim === "string" && horaValida.test(q.fim), "Informe início e término.");
  const diasAteFim = q.dias ?? "0";
  exigir(typeof diasAteFim === "string" && /^\d{1,7}$/.test(diasAteFim), "Intervalo inválido.");
  const itens = itensSolicitados(q.itens);
  const primeiro = Date.parse(q.mes + "-01T00:00:00-03:00");
  const [ano, mes] = q.mes.split("-").map(Number);
  const nDias = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const inicio = Date.parse(q.mes + "-01T" + q.inicio + ":00-03:00");
  const duracao = Date.parse(q.mes + "-01T" + q.fim + ":00-03:00") + Number(diasAteFim) * DIA - inicio;
  exigir(duracao > 0 && primeiro + nDias * DIA + duracao <= Date.UTC(10000, 0, 1), "O término precisa vir depois do início, dentro do calendário.");
  if (q.dia !== undefined) {
    exigir(typeof q.dia === "string" && q.dia.startsWith(q.mes + "-") && /^\d{4}-\d\d-\d\d$/.test(q.dia) &&
      Number(q.dia.slice(-2)) >= 1 && Number(q.dia.slice(-2)) <= nDias, "Escolha um dia do mês consultado.");
  }
  const modelos = await carregarReservas([...itens.keys()], new Date(primeiro), new Date(primeiro + nDias * DIA + duracao));
  const agora = Date.now();
  function livre(instante) {
    if (instante <= agora) return false;
    const periodo = { inicio: new Date(instante), fim: new Date(instante + duracao) };
    for (const [chave, quantidade] of itens) {
      const modelo = modelos.get(chave);
      if (!modelo || calcularDisponiveis(modelo.variacao, periodo, modelo.reservas) < quantidade) return false;
    }
    return true;
  }
  const dias = Array.from({ length: nDias }, (_, i) => ({
    dia: q.mes + "-" + dois(i + 1), livre: livre(inicio + i * DIA),
  }));
  const horarios = [];
  if (q.dia) {
    // Mantém a duração e os minutos escolhidos. O rolinho permite consultar qualquer outro minuto.
    const minuto = q.inicio.slice(-2);
    for (let h = 0; h < 24; h++) {
      const relogio = dois(h) + ":" + minuto;
      const instante = Date.parse(q.dia + "T" + relogio + ":00-03:00");
      const fim = new Date(instante + duracao);
      horarios.push({ inicio: relogio, fim: horaSP(fim), diaFim: new Date(+fim - 3 * 3600000).toISOString().slice(0, 10), livre: livre(instante) });
    }
  }
  return { dias, horarios };
}
module.exports = { consultar };
