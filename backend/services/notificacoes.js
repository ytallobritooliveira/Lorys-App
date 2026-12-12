const { linhas } = require("./dados");

const whatsapp = require("./whatsapp");

async function enviarPush(pedidoId) {
  const [dona] = await linhas(`SELECT u.expo_push_token FROM usuario u, agendamento a
    WHERE u.id=1 AND a.id=$1 AND a.status='pendente'`, [pedidoId]);
  const token = dona?.expo_push_token;
  if (!token) return;
  const resposta = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(process.env.EXPO_ACCESS_TOKEN && { Authorization: "Bearer " + process.env.EXPO_ACCESS_TOKEN }),
    },
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify([{
      to: token, channelId: "pedidos", sound: "default",
      title: "Novo pedido no site", body: "Abra Pendentes na agenda para aceitar ou recusar.",
      data: { pedidoId: String(pedidoId) },
    }]),
  });
  if (!resposta.ok) throw Error("Expo HTTP " + resposta.status);
  const { data } = await resposta.json();
  if (data?.[0]?.status === "ok") return;
  if (data?.[0]?.details?.error === "DeviceNotRegistered") {
    await linhas("UPDATE usuario SET expo_push_token=NULL WHERE id=1 AND expo_push_token=$1 RETURNING id", [token]);
    return;
  }
  throw Error("Expo recusou o aviso");
}

// Os nomes das tabelas vêm exclusivamente das duas filas declaradas abaixo.
function criarFila(tabela, enviar) {
  async function processar() {
    for (;;) {
      // A reserva expira se o processo parar entre buscar e enviar. Outra instância pode continuar.
      const [aviso] = await linhas(`UPDATE ${tabela} SET tentativas=tentativas+1,
        proxima_tentativa=now()+interval '1 minute' WHERE pedido_id=(
          SELECT pedido_id FROM ${tabela} WHERE proxima_tentativa<=now()
          ORDER BY proxima_tentativa,pedido_id LIMIT 1 FOR UPDATE SKIP LOCKED
        ) RETURNING pedido_id,tentativas`);
      if (!aviso) return;
      try {
        await enviar(aviso.pedido_id);
      } catch {
        if (aviso.tentativas < 6) {
          await linhas(`UPDATE ${tabela} SET proxima_tentativa=now()+($3::integer * interval '1 second')
            WHERE pedido_id=$1 AND tentativas=$2 RETURNING pedido_id`,
            [aviso.pedido_id, aviso.tentativas, 15 * 2 ** (aviso.tentativas - 1)]);
          continue;
        }
        console.warn("Limite de tentativas atingido", tabela, aviso.pedido_id);
      }
      await linhas(`DELETE FROM ${tabela} WHERE pedido_id=$1 AND tentativas=$2 RETURNING pedido_id`,
        [aviso.pedido_id, aviso.tentativas]);
    }
  }

  // Agrupa chamadas simultâneas e lembra se chegou outro pedido enquanto consultávamos o banco.
  let alarme;
  function agendarConsulta(ms) {
    clearTimeout(alarme);
    if (ms != null) alarme = setTimeout(despachar, Math.max(1, Math.ceil(ms))).unref();
  }
  let emCurso;
  let solicitado = false;
  function despachar() {
    agendarConsulta(null);
    solicitado = true;
    if (!emCurso) {
      emCurso = (async () => {
        try {
          while (solicitado) {
            solicitado = false;
            await processar();
            // Acorda no próximo reenvio. Com a fila vazia, o Neon pode voltar a dormir.
            const [proximo] = await linhas(`SELECT extract(epoch FROM (min(proxima_tentativa)-now())) * 1000 AS ms FROM ${tabela}`);
            agendarConsulta(proximo.ms);
          }
        } catch {
          console.warn("A fila será consultada novamente", tabela);
          agendarConsulta(30_000);
        } finally {
          emCurso = undefined;
        }
      })();
    }
    return emCurso;
  }
  return despachar;
}

const despacharPush = criarFila("aviso_pedido", enviarPush);
const despacharWhatsApp = criarFila("aviso_whatsapp", whatsapp.enviar);

function despacharAvisos() {
  return Promise.all([despacharPush(), whatsapp.configurado() && despacharWhatsApp()]);
}
module.exports = { despacharAvisos };
