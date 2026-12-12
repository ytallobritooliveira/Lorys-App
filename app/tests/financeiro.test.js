import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import Financeiro from "../src/Financeiro";
import FormFesta from "../src/FormFesta";

jest.mock("expo-crypto", () => ({ randomUUID: () => "12345678-1234-4234-a234-123456789abc" }));

const painel = {
  historico: [{ mes: "2032-02", entradas: 10000, saidas: 4100 }],
  extrato: [
    {
      chave: "f-1",
      data: "2032-02-29",
      valor: 10000,
      descricao: "Lia",
      categoria: "Sinal",
      origem: "site",
      forma: "Pix",
      festa_id: "7",
    },
    { chave: "d-1", data: "2032-02-15", valor: -4100, descricao: "Entrega", categoria: "Gasolina" },
  ],
  sem_data: [{ id: "3", descricao: "Rosa", festa_id: "5", categoria: "Pagamento", valor: 2000 }],
  previsto: { contratado: 30000, a_receber: 20000, sem_preco: 0 },
};
function vazio(mes) {
  return { ...painel, extrato: [], historico: [{ mes, entradas: 0, saidas: 0 }], sem_data: [] };
}
test("dashboard exibe caixa, origem e extrato; um toque na barra filtra o dia e a troca de mês limpa o filtro", async () => {
  const api = jest.fn(async (path) => (path.endsWith("02") ? painel : vazio("2032-03")));
  await render(<Financeiro mesInicial="2032-02" api={api} />);
  expect(await screen.findByText(/R\$\s*59,00/)).toBeTruthy();
  expect(screen.getByText("Pedidos do site")).toBeTruthy();
  expect(screen.getByText("Sinal · Festa #7 · Pedido do site · Pix")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(/^29\/02\/2032, entradas/));
  expect(screen.getByText("Lia")).toBeTruthy();
  expect(screen.queryByText("Entrega")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Ver mês inteiro"));
  expect(screen.getByText("Entrega")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Próximo mês"));
  expect(await screen.findByText("Sem lançamentos neste mês.")).toBeTruthy();
  expect(screen.queryByText("Lia")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Mês anterior"));
  expect(await screen.findByText("Lia")).toBeTruthy();
});
test("despesa registra valor em centavos com data escolhida e abre o extrato desse mês", async () => {
  const api = jest.fn(async (path) =>
    path.startsWith("/api/financeiro?") ? vazio(path.slice(-7)) : { id: "1" },
  );
  await render(<Financeiro mesInicial="2032-02" api={api} />);
  await fireEvent.press(screen.getByLabelText("+ Despesa"));
  await fireEvent.changeText(screen.getByLabelText("Data do lançamento"), "30/02/2032");
  await fireEvent.changeText(screen.getByLabelText("Descrição da despesa"), "Diária João");
  await fireEvent.changeText(screen.getByLabelText("Valor da despesa (R$)"), "140,50");
  await fireEvent.press(screen.getByLabelText("Monitor"));
  await fireEvent.press(screen.getByLabelText("Salvar lançamento"));
  expect(screen.getByText("Dia inválido.")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Data do lançamento"), "02/03/2032");
  await fireEvent.press(screen.getByLabelText("Salvar lançamento"));
  expect(api).toHaveBeenCalledWith("/api/financeiro/despesas", {
    method: "POST",
    data: {
      chave_criacao: "12345678-1234-4234-a234-123456789abc",
      categoria: "Monitor",
      data: "2032-03-02",
      descricao: "Diária João",
      valor_centavos: 14050,
    },
  });
  await waitFor(() => expect(api).toHaveBeenCalledWith("/api/financeiro?mes=2032-03"));
});
test("erro de rede permite tentar de novo; lançamento antigo só entra após informar o dia", async () => {
  const api = jest.fn().mockRejectedValueOnce(Error("Sem conexão")).mockResolvedValue(painel);
  await render(<Financeiro mesInicial="2032-02" api={api} />);
  await fireEvent.press(await screen.findByLabelText("Recarregar financeiro"));
  await fireEvent.press(await screen.findByLabelText(/^Rosa · Festa/));
  expect(screen.getByDisplayValue("")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Data do lançamento"), "29/02/2032");
  await fireEvent.press(screen.getByLabelText("Salvar lançamento"));
  expect(api).toHaveBeenCalledWith("/api/financeiro/movimentos/3/data", {
    method: "PUT",
    data: { data: "2032-02-29" },
  });
});
test("editar festa envia os dias distintos do novo sinal e da quitação", async () => {
  const festa = {
    id: "9",
    inicio: "2032-05-01T13:00Z",
    fim: "2032-05-01T17:00Z",
    cliente_nome: "Rosa",
    cliente_telefone: "11900000000",
    endereco: "Rua A, 1",
    status: "confirmado",
    monitores: 0,
    valor_total_centavos: 30000,
    sinal_centavos: 5000,
    pago: false,
    itens: [{ variacao_id: "1", quantidade: 1 }],
  };
  const salvar = jest.fn().mockResolvedValue({});
  await render(
    <FormFesta
      festa={festa}
      estoque={[{ id: "1", ativa: true, qtd_total: 2, qtd_manutencao: 0 }]}
      salvar={salvar}
    />,
  );
  expect(screen.queryByLabelText("Dia em que o sinal entrou")).toBeNull();
  await fireEvent.changeText(screen.getByLabelText("Sinal recebido (R$)"), "100");
  await fireEvent.press(screen.getByLabelText("Pago"));
  await fireEvent.changeText(screen.getByLabelText("Dia em que o sinal entrou"), "29/02/2032");
  await fireEvent.changeText(screen.getByLabelText("Dia em que o pagamento entrou"), "10/03/2032");
  await fireEvent.press(screen.getByLabelText("Salvar festa"));
  expect(salvar).toHaveBeenCalledWith(
    expect.objectContaining({ data_sinal: "2032-02-29", data_pagamento: "2032-03-10" }),
  );
});

jest.mock("../src/sessao", () => ({ ler: jest.fn(async () => "sessao-de-teste") }));
jest.mock("../src/toqueNoAviso", () => ({ observarAberturaDaNotificacao: () => () => {} }));
jest.mock("../src/api", () => ({ requisitar: jest.fn() }));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);

test("a aba Financeiro abre uma tela própria e permite voltar à agenda", async () => {
  const App = require("../App").default;
  const { requisitar } = require("../src/api");
  requisitar.mockImplementation(async (path) =>
    path.startsWith("/api/financeiro?") ? vazio(path.slice(-7)) : [],
  );
  await render(<App />);
  await fireEvent.press(await screen.findByLabelText("Financeiro"));
  expect(await screen.findByText("Saldo do mês")).toBeTruthy();
  expect(screen.queryByLabelText("+ Nova festa")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Agenda"));
  expect(await screen.findByLabelText("+ Nova festa")).toBeTruthy();
  expect(screen.queryByText("Saldo do mês")).toBeNull();
});
