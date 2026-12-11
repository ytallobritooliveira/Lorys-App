const FOLGA_MS = 2 * 60 * 60 * 1000; // 2 horas em milissegundos

// Para a Lory’s, “mesmo dia” significa o dia no horário de São Paulo.
const calendarioLocal = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function mesmoDiaEmSaoPaulo(inicio, fim) {
  return calendarioLocal.format(inicio) === calendarioLocal.format(fim);
}

function validarPeriodo({ inicio, fim }) {
  if (!(inicio instanceof Date) || !(fim instanceof Date)) {
    throw new Error("Informe início e fim como datas.");
  }

  if (!(fim.getTime() > inicio.getTime())) {
    throw new Error("O fim da festa precisa ser depois do início.");
  }
}

function periodosConflitam(categoria, pedido, reserva) {
  validarPeriodo(pedido);
  validarPeriodo(reserva);

  // Coloca as festas em ordem de horário, mesmo que o pedido seja o mais cedo.
  const [primeira, segunda] = pedido.inicio <= reserva.inicio
    ? [pedido, reserva]
    : [reserva, pedido];

  const intervalo = segunda.inicio.getTime() - primeira.fim.getTime();

  // Um valor negativo significa que as festas se sobrepõem.
  // Com exatamente 2 horas, a folga já foi cumprida.
  if (intervalo < FOLGA_MS) return true;

  // Infláveis e barracas podem voltar a trabalhar depois da folga.
  if (categoria === "inflavel" || categoria === "barraca") return false;

  // Para os demais itens, a unidade só pode atender uma festa por dia.
  // Se uma festa termina às 00h00, seu último instante de uso foi na véspera.
  const ultimoInstanteDeUso = new Date(primeira.fim.getTime() - 1);

  return mesmoDiaEmSaoPaulo(ultimoInstanteDeUso, segunda.inicio);
}

function calcularDisponiveis(variacao, pedido, reservas, ignorarAgendamentoId = null) {
  // Confere o início e o fim mesmo que a agenda esteja vazia.
  validarPeriodo(pedido);

  // Uma variação arquivada oferece zero unidades para um novo pedido.
  if (!variacao.ativa) {
    return 0;
  }

  // Exemplo: 5 barracas no total, 1 na manutenção.
  // Começamos com 4. Usamos "let" porque o saldo pode diminuir no laço.
  let saldo = variacao.qtd_total - variacao.qtd_manutencao;

  // "reserva" representa UM item de UMA festa a cada volta do laço.
  for (const reserva of reservas) {
    // Estamos calculando um modelo específico.
    // Reservar barraca de crepe não tira barraca de pipoca do estoque.
    if (String(reserva.variacao_id) !== String(variacao.id)) {
      continue;
    }

    // Só as confirmadas ocupam estoque.
    // "continue" pula esta reserva e passa para a próxima.
    if (reserva.status !== "confirmado") {
      continue;
    }

    // Ao editar uma festa, desconsideramos a reserva antiga dela mesma.
    // Sem isso, a festa poderia disputar estoque consigo própria.
    if (
      ignorarAgendamentoId !== null &&
      String(reserva.agendamento_id) === String(ignorarAgendamentoId)
    ) {
      continue;
    }

    // Reaproveitamos a regra que já passou nos seis testes.
    // Ela conhece a folga de 2h e a regra dos itens de uso diário.
    const conflita = periodosConflitam(variacao.categoria, pedido, reserva);

    if (conflita) {
      // Descontamos a QUANTIDADE. Uma única festa pode levar 2 barracas.
      saldo = saldo - reserva.quantidade;
    }
  }

  // O menor resultado que faz sentido oferecer ao cliente é zero.
  return Math.max(0, saldo);
}

// Os outros arquivos agora podem usar as duas funções.
module.exports = { periodosConflitam, calcularDisponiveis, mesmoDiaEmSaoPaulo };