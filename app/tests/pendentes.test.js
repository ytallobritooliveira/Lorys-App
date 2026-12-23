import React from "react";
import { AppState } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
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

test("Pendentes atualiza sem push, recupera a rede e para ao sair da tela", async () => {
  jest.useFakeTimers();
  const anterior = AppState.currentState;
  let consultas = 0;
  const novo = {
    id: "310", cliente_nome: "Festa de teste", origem: "site", protocolo: "LY-ABCDE1234567",
    inicio: "2190-01-11T10:00:00-03:00", fim: "2190-01-11T12:00:00-03:00", itens: [],
  };
  requisitar.mockImplementation(async rota => {
    if (rota !== "/api/pendentes") return [];
    consultas++;
    if (consultas === 1) return [];
    if (consultas === 2) throw Error("Sem internet");
    return [novo];
  });
  const passarTempo = () => act(async () => { await jest.advanceTimersByTimeAsync(30000); });
  try {
    AppState.currentState = "active";
    await render(<App />);
    await fireEvent.press(await screen.findByLabelText("Pendentes"));
    expect(await screen.findByText("Nenhum pedido pendente.")).toBeTruthy();
    await passarTempo();
    expect(screen.getByText(/Não foi possível atualizar os pedidos/)).toBeTruthy();
    expect(screen.queryByText("Nenhum pedido pendente.")).toBeNull();
    AppState.currentState = "background";
    await passarTempo();
    expect(consultas).toBe(2);
    AppState.currentState = "active";
    await passarTempo();
    expect(screen.getByText("Protocolo LY-ABCDE1234567")).toBeTruthy();
    expect(screen.queryByText(/Não foi possível atualizar os pedidos/)).toBeNull();
    await fireEvent.press(screen.getByLabelText("Agenda"));
    await passarTempo();
    expect(consultas).toBe(3);
  } finally {
    AppState.currentState = anterior;
    jest.useRealTimers();
  }
});
