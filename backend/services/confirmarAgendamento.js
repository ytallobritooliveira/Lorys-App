const { QueryTypes, Transaction } = require("sequelize");
const banco = require("../config/banco");
const { consultarDisponibilidade } = require("../repositories/estoqueRepository");

async function confirmarAgendamento(agendamentoId) {
  // O Sequelize abre a transação antes de executar a função abaixo.
  // Se tudo der certo, ele faz commit. Se houver erro, faz rollback.
  return banco.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
    async (transaction) => {
      // 1. Busca e trava a própria festa.
      // Isso também protege contra dois toques em "Aceitar" na MESMA festa.
      const [festa] = await banco.query(`
        SELECT id, inicio, fim, status
        FROM agendamento
        WHERE id = $1
        FOR UPDATE
      `, {
        bind: [agendamentoId],
        type: QueryTypes.SELECT,
        transaction,
      });

      if (!festa) {
        throw new Error("Agendamento não encontrado.");
      }

      // Se o primeiro toque já confirmou, o segundo recebe o mesmo resultado.
      if (festa.status === "confirmado") {
        return { id: festa.id, status: "confirmado" };
      }

      if (festa.status !== "pendente") {
        throw new Error("Só é possível confirmar uma festa pendente.");
      }

      // 2. Busca os itens e trava as variações que esta festa vai usar.
      // O ORDER BY faz todas as confirmações pegarem as travas na mesma ordem.
      const itens = await banco.query(`
        SELECT v.id, b.nome, v.descricao, i.quantidade
        FROM item_agendamento AS i
        JOIN variacao AS v ON v.id = i.variacao_id
        JOIN brinquedo AS b ON b.id = v.brinquedo_id
        WHERE i.agendamento_id = $1
        ORDER BY v.id
        FOR UPDATE OF v
      `, {
        bind: [festa.id],
        type: QueryTypes.SELECT,
        transaction,
      });

      if (itens.length === 0) {
        throw new Error("A festa precisa ter pelo menos um item.");
      }

      // 3. Com as travas em mãos, confere o saldo de CADA item.
      for (const item of itens) {
        const saldo = await consultarDisponibilidade(
          item.id,
          { inicio: festa.inicio, fim: festa.fim },
          { transaction, ignorarAgendamentoId: festa.id }
        );

        if (saldo.disponiveis < item.quantidade) {
          const erro = new Error(
            `${item.nome} (${item.descricao}): ` +
            `pedido ${item.quantidade}, disponível ${saldo.disponiveis}.`
          );

          // O app poderá usar este código para reconhecer uma falta de estoque.
          erro.code = "ESTOQUE_INSUFICIENTE";
          throw erro;
        }
      }

      // 4. Só chegamos aqui se TODOS os itens couberem na agenda.
      await banco.query(`
        UPDATE agendamento SET status = 'confirmado' WHERE id = $1
      `, { bind: [festa.id], transaction });

      return { id: festa.id, status: "confirmado" };
    }
  );
}

module.exports = { confirmarAgendamento };