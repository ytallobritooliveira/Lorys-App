const { linhas } = require("./dados");

async function avisarPedidoDoSite(pedidoId) {
  // A falha no aviso não muda a resposta de um pedido já gravado.
  try {
    const [dona] = await linhas("SELECT expo_push_token FROM usuario WHERE id = 1");
    const token = dona?.expo_push_token;
    if (!token) return;

    const resposta = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
      // A tela bloqueada mostra só o aviso. Os dados do cliente ficam na agenda.
      body: JSON.stringify([{
        to: token,
        channelId: "pedidos",
        sound: "default",
        title: "Novo pedido no site",
        body: "Abra Pendentes na agenda para aceitar ou recusar.",
        data: { pedidoId: String(pedidoId) },
      }]),
    });
    if (!resposta.ok) {
      console.warn("Aviso de pedido: Expo respondeu com HTTP", resposta.status);
      return;
    }

    const { data } = await resposta.json();
    const ticket = data?.[0];
    if (ticket?.status === "ok") return;

    if (ticket?.details?.error === "DeviceNotRegistered") {
      // Se a dona já cadastrou outro celular, preserve o novo token.
      await linhas(
        "UPDATE usuario SET expo_push_token = NULL WHERE id = 1 AND expo_push_token = $1 RETURNING id",
        [token],
      );
    }
    console.warn("Aviso de pedido: o Expo não aceitou a notificação.");
  } catch {
    console.warn("Falha ao enviar o aviso. O pedido continua disponível em Pendentes.");
  }
}

module.exports = { avisarPedidoDoSite };
