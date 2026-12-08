import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import App from "../App";
import { requisitar } from "../src/api";

jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default
);
jest.mock("../src/sessao", () => ({ ler: jest.fn(async () => "sessao-de-teste") }));
jest.mock("../src/api", () => ({ requisitar: jest.fn() }));

test("dona resolve pedidos de outros meses e vê a mensagem de conflito de estoque", async () => {
  const primeiro = {
    id: "12", cliente_nome: "Lia", cliente_telefone: "11900000000", origem: "site",
    endereco: "Endereço de teste", inicio: "2180-04-30T23:00:00-03:00",
    fim: "2180-05-01T01:00:00-03:00", versao: 3,
    itens: [{ nome: "Barraca", descricao: "Pipoca", quantidade: 1 }],
  };
  const segundo = { ...primeiro, id: "13", cliente_nome: "Bia", origem: "manual",
    inicio: "2180-06-10T09:00:00-03:00", fim: "2180-06-10T14:00:00-03:00" };
  let lista = [primeiro, segundo];
  let conflito = true;
  requisitar.mockImplementation(async (rota, opcoes) => {
    if (rota === "/api/pendentes") return lista;
    if (rota.endsWith("/status")) {
      if (conflito) {
        conflito = false;
        throw new Error("Barraca · Pipoca: pedido 1, disponível 0.");
      }
      const id = rota.split("/")[3];
      lista = lista.filter((p) => p.id !== id);
      return { id, status: opcoes.data.status };
    }
    if (rota === "/api/estoque" || rota.startsWith("/api/agendamentos?mes=")) return [];
    throw new Error("Rota inesperada: " + rota);
  });
  await render(<App />);
  await fireEvent.press(await screen.findByLabelText("Pendentes"));
  expect(await screen.findByText("30/04/2180 às 23:00 até 01/05/2180 às 01:00")).toBeTruthy();
  expect(screen.getByText("10/06/2180 às 09:00 até 14:00")).toBeTruthy();
  expect(screen.getByText("Pedido pelo site")).toBeTruthy();
  expect(screen.getByText("Cadastro manual")).toBeTruthy();

  await fireEvent.press(screen.getByLabelText("Aceitar pedido de Lia"));
  expect(await screen.findByText("Barraca · Pipoca: pedido 1, disponível 0.")).toBeTruthy();
  expect(screen.getByText("Lia")).toBeTruthy();

  await fireEvent.press(screen.getByLabelText("Aceitar pedido de Lia"));
  expect(await screen.findByText("Pedido de Lia aceito.")).toBeTruthy();
  expect(screen.queryByLabelText("Aceitar pedido de Lia")).toBeNull();
  expect(requisitar).toHaveBeenCalledWith("/api/agendamentos/12/status", {
    token: "sessao-de-teste", method: "PATCH", data: { status: "confirmado", versao: 3 },
  });

  await fireEvent.press(screen.getByLabelText("Recusar pedido de Bia"));
  expect(await screen.findByText("Pedido de Bia recusado.")).toBeTruthy();
  expect(await screen.findByText("Nenhum pedido pendente.")).toBeTruthy();
});
