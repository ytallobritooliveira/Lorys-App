import { observarAberturaDaNotificacao } from "../src/toqueNoAviso";
import * as avisos from "expo-notifications";
jest.mock("expo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("expo-notifications", () => ({
  DEFAULT_ACTION_IDENTIFIER: "abrir",
  addNotificationResponseReceivedListener: jest.fn(), addNotificationReceivedListener: jest.fn(),
  getLastNotificationResponse: jest.fn(), clearLastNotificationResponse: jest.fn(),
}));
test("toque em aviso com o app fechado ou aberto navega uma vez; recebimento atualiza a lista", () => {
  const abrir = jest.fn(), atualizar = jest.fn(), remove = jest.fn();
  const resposta = id => ({ actionIdentifier: "abrir", notification: { request: { identifier: id } } });
  avisos.getLastNotificationResponse.mockReturnValue(resposta("primeiro"));
  avisos.addNotificationResponseReceivedListener.mockReturnValue({ remove });
  avisos.addNotificationReceivedListener.mockReturnValue({ remove });
  const limpar = observarAberturaDaNotificacao(abrir, atualizar);
  expect(abrir).toHaveBeenCalledTimes(1);
  const toque = avisos.addNotificationResponseReceivedListener.mock.calls[0][0];
  toque(resposta("primeiro"));
  toque(resposta("segundo"));
  expect(abrir).toHaveBeenCalledTimes(2);
  avisos.addNotificationReceivedListener.mock.calls[0][0]({ request: { content: { data: { pedidoId: "3" } } } });
  expect(atualizar).toHaveBeenCalledTimes(1);
  limpar();
  expect(remove).toHaveBeenCalledTimes(2);
});
