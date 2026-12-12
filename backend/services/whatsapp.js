const { linhas } = require("./dados");

const destino = "5511988681520";

function configurado() {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim()) &&
    /^\d+$/.test(process.env.WHATSAPP_PHONE_NUMBER_ID || "") &&
    /^v\d+\.\d+$/.test(process.env.WHATSAPP_GRAPH_VERSION || "");
}

async function enviar(pedidoId) {
  const [pedido] = await linhas(`SELECT
    to_char(inicio AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY') AS dia,
    to_char(inicio AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI') AS inicio,
    to_char(fim AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI') AS fim
    FROM agendamento WHERE id=$1 AND origem='site'`, [pedidoId]);
  if (!pedido) return;

  const { WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_GRAPH_VERSION } = process.env;
  const resposta = await fetch(`https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { Authorization: "Bearer " + WHATSAPP_ACCESS_TOKEN.trim(), "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", to: destino, type: "template",
      template: {
        name: "novo_pedido_site", language: { code: "pt_BR" },
        components: [{ type: "body", parameters: [String(pedidoId), pedido.dia, pedido.inicio, pedido.fim]
          .map(text => ({ type: "text", text })) }],
      },
    }),
  });
  if (!resposta.ok) throw Error("WhatsApp HTTP " + resposta.status);
  const dados = await resposta.json();
  if (!dados.messages?.[0]?.id) throw Error("WhatsApp não aceitou o aviso");
}
module.exports = { configurado, enviar };
