import { Platform } from "react-native";
import { isRunningInExpoGo } from "expo";

export function observarAberturaDaNotificacao(abrirPendentes, atualizar) {
  if (Platform.OS !== "android" || isRunningInExpoGo()) return;
  const avisos = require("expo-notifications");
  let ultimoId;
  function aoTocar(resposta) {
    if (resposta?.actionIdentifier !== avisos.DEFAULT_ACTION_IDENTIFIER) return;
    const id = resposta.notification.request.identifier;
    if (id === ultimoId) return;
    ultimoId = id;
    abrirPendentes();
    avisos.clearLastNotificationResponse();
  }
  // O listener recebe toques com o app aberto; a leitura inicial cobre a inicialização pelo aviso.
  const inscricao = avisos.addNotificationResponseReceivedListener(aoTocar);
  aoTocar(avisos.getLastNotificationResponse());
  const recebimento = avisos.addNotificationReceivedListener((aviso) => {
    if (aviso.request.content.data?.pedidoId) atualizar();
  });
  return () => { inscricao.remove(); recebimento.remove(); };
}
