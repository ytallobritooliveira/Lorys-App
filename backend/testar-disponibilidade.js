const test = require("node:test");
const assert = require("node:assert/strict");
const {
  periodosConflitam,
  calcularDisponiveis,
} = require("./services/disponibilidade");

// O -03:00 deixa explícito o horário usado nos exemplos.
function festa(inicio, fim) {
  return {
    inicio: new Date(`${inicio}:00-03:00`),
    fim: new Date(`${fim}:00-03:00`),
  };
}

const manha = festa("2030-06-15T08:00", "2030-06-15T10:00");
const meioDia = festa("2030-06-15T12:00", "2030-06-15T14:00");
const tarde = festa("2030-06-15T16:00", "2030-06-15T18:00");

test("barraca pode fazer a terceira festa com 2h de folga", () => {
  const confirmadas = [manha, meioDia];

  const temConflito = confirmadas.some((reserva) =>
    periodosConflitam("barraca", tarde, reserva)
  );

  assert.equal(temConflito, false);
});

test("inflável fica bloqueado quando falta um minuto", () => {
  const pedido = festa("2030-06-15T15:59", "2030-06-15T18:00");
  assert.equal(periodosConflitam("inflavel", pedido, meioDia), true);
});

test("barraca pode encaixar uma festa entre duas já confirmadas", () => {
  const confirmadas = [manha, tarde];

  const temConflito = confirmadas.some((reserva) =>
    periodosConflitam("barraca", meioDia, reserva)
  );

  assert.equal(temConflito, false);
});

test("o mesmo kit de mesa fica bloqueado pelo restante do dia", () => {
  assert.equal(periodosConflitam("outro", tarde, manha), true);
});

test("virar o dia não elimina a folga de 2h", () => {
  const noite = festa("2030-06-15T20:00", "2030-06-15T23:00");
  const madrugada = festa("2030-06-16T00:30", "2030-06-16T03:00");

  assert.equal(periodosConflitam("barraca", madrugada, noite), true);
});

test("kit que termina à meia-noite pode sair às 2h do novo dia", () => {
  const noite = festa("2030-06-15T20:00", "2030-06-16T00:00");
  const novoDia = festa("2030-06-16T02:00", "2030-06-16T05:00");

  assert.equal(periodosConflitam("outro", novoDia, noite), false);
});

// Esta é a variação que a cliente quer alugar.
const barracaPipoca = {
  id: "7",
  categoria: "barraca",
  ativa: true,
  qtd_total: 5,
  qtd_manutencao: 1,
};

// A função festa() já existe neste arquivo desde o passo anterior.
// Ela monta um objeto com as datas de início e fim.
const pedidoDas16 = festa("2030-06-15T16:00", "2030-06-15T18:00");

// O "..." copia inicio e fim para dentro de cada reserva.
// Os outros campos dizem qual festa é, qual variação usa e quantas leva.
const agendaPipoca = [
  {
    ...festa("2030-06-15T10:00", "2030-06-15T14:00"),
    agendamento_id: "41",
    variacao_id: "7",
    status: "confirmado",
    quantidade: 1,
  },
  {
    ...festa("2030-06-15T12:00", "2030-06-15T15:00"),
    agendamento_id: "42",
    variacao_id: "7",
    status: "confirmado",
    quantidade: 2,
  },
  {
    ...pedidoDas16,
    agendamento_id: "43",
    variacao_id: "7",
    status: "pendente",
    quantidade: 1,
  },
];

test("sobram 2 barracas após considerar manutenção, folga e status", () => {
  const saldo = calcularDisponiveis(barracaPipoca, pedidoDas16, agendaPipoca);

  // 5 no total - 1 em manutenção - 2 da festa 42 = 2 disponíveis.
  assert.equal(saldo, 2);
});

test("ao editar a festa 42, ela pode reaproveitar suas próprias barracas", () => {
  // A dona quer mover a festa 42 para as 16h.
  // Passar 42 no final manda ignorar a reserva antiga dessa festa.
  const saldo = calcularDisponiveis(barracaPipoca, pedidoDas16, agendaPipoca, 42);

  // A festa 41 já cumpriu a folga e a 43 ainda está pendente.
  // As 4 barracas operacionais podem ser consideradas para a edição.
  assert.equal(saldo, 4);
});

test("uma reserva de crepe não reduz o saldo de pipoca", () => {
  const reservaCrepe = {
    ...pedidoDas16,
    agendamento_id: "44",
    variacao_id: "8", // Pipoca é 7. Crepe é outra variação.
    status: "confirmado",
    quantidade: 3,
  };

  // Cria uma lista nova com as três reservas anteriores mais a de crepe.
  const agendaCompleta = [...agendaPipoca, reservaCrepe];

  assert.equal(calcularDisponiveis(barracaPipoca, pedidoDas16, agendaCompleta), 2);
});