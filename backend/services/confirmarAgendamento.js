// Entrada usada também pelos testes da mentoria. Todas as confirmações usam a mesma trava.
const { situacao } = require("./agenda");
const confirmarAgendamento = (id) => situacao(id, "confirmado");
module.exports = { confirmarAgendamento };
