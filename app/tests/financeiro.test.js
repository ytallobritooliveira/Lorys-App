import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import Financeiro from "../src/Financeiro";
import FormFesta from "../src/FormFesta";

jest.mock("expo-crypto", () => ({ randomUUID: jest.fn(() => "12345678-1234-4234-a234-123456789abc") }));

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
      data_festa: "2032-03-12",
    },
    { chave: "d-1", data: "2032-02-15", valor: -4100, descricao: "Entrega", categoria: "Gasolina" },
  ],
  sem_data: [{ id: "3", descricao: "Rosa", festa_id: "5", categoria: "Pagamento", valor: 2000 }],
  previsto: { festas_no_mes: 3, festas_confirmadas: 2, pedidos_pendentes: 1, contratado: 30000, a_receber: 20000, sem_preco: 0 },
};
function vazio(mes) {
  return { ...painel, extrato: [], historico: [{ mes, entradas: 0, saidas: 0 }], sem_data: [] };
}
test("dashboard exibe caixa, origem e extrato; um toque na barra filtra o dia e a troca de mês limpa o filtro", async () => {
  const api = jest.fn(async (path) => (path.endsWith("02") ? painel : vazio("2032-03")));
  await render(<Financeiro diaInicial="2032-02-18" api={api} />);
  expect(await screen.findByText(/R\$\s*59,00/)).toBeTruthy();
  expect(screen.getByText("Festas do mês · 3")).toBeTruthy();
  expect(screen.getByText("Confirmadas · 2")).toBeTruthy();
  expect(screen.getByText("Pedidos pendentes · 1")).toBeTruthy();
  expect(screen.getByText("Lia · Festa #7 · 12/03/2032")).toBeTruthy();
  expect(screen.getByText("Sinal · Festa #7 · 12/03/2032 · Pix")).toBeTruthy();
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
test("soma as parcelas da mesma festa e separa duas festas de uma cliente", async () => {
  const sinal = painel.extrato[0];
  const api = async () => ({ ...painel, extrato: [
    sinal, { ...sinal, chave: "f-2", categoria: "Pagamento", valor: 2200 },
    { ...sinal, chave: "f-3", valor: 4000, festa_id: "8", data_festa: "2032-03-14" },
    { ...sinal, chave: "f-4", valor: -500, categoria: "Ajuste de recebimento" },
  ] });
  await render(<Financeiro diaInicial="2032-02-18" api={api} />);
  expect(await screen.findByText("Lia · Festa #7 · 12/03/2032")).toBeTruthy();
  expect(screen.getByText("Lia · Festa #8 · 14/03/2032")).toBeTruthy();
  expect(screen.getByText(/^R\$\s*122,00$/)).toBeTruthy();
  expect(screen.getByText(/^R\$\s*40,00$/)).toBeTruthy();
});
test("despesa registra valor em centavos com data escolhida e abre o extrato desse mês", async () => {
  const api = jest.fn(async (path) =>
    path.startsWith("/api/financeiro?") ? vazio(path.slice(-7)) : { id: "1" },
  );
  await render(<Financeiro diaInicial="2032-02-18" api={api} />);
  expect(screen.queryByLabelText("Valor da despesa (R$)")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Adicionar despesa", expanded: false }));
  expect(screen.getByDisplayValue("18/02/2032")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Data do lançamento"), "30/02/2032");
  await fireEvent.changeText(screen.getByLabelText("Valor da despesa (R$)"), "140,50");
  await fireEvent.press(screen.getByLabelText("Monitor"));
  await fireEvent.press(screen.getByRole("button", { name: "Recolher despesa", expanded: true }));
  expect(screen.queryByLabelText("Data do lançamento")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Adicionar despesa"));
  expect(screen.getByDisplayValue("140,50")).toBeTruthy();
  expect(screen.getByDisplayValue("30/02/2032")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Salvar despesa"));
  expect(screen.getByText("Dia inválido.")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Data do lançamento"), "02/03/2032");
  await fireEvent.press(screen.getByLabelText("Salvar despesa"));
  expect(api).toHaveBeenCalledWith("/api/financeiro/despesas", {
    method: "POST",
    data: {
      chave_criacao: "12345678-1234-4234-a234-123456789abc",
      categoria: "Monitor",
      data: "2032-03-02",
      descricao: "",
      valor_centavos: 14050,
    },
  });
  await waitFor(() => expect(api).toHaveBeenCalledWith("/api/financeiro?mes=2032-03"));
});
test("erro de rede permite tentar de novo; lançamento antigo só entra após informar o dia", async () => {
  const api = jest.fn().mockRejectedValueOnce(Error("Sem conexão")).mockResolvedValue(painel);
  await render(<Financeiro diaInicial="2032-02-18" api={api} />);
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

test("a agenda lança a despesa no dia selecionado e o financeiro a exibe como saída", async () => {
  const App = require("../App").default;
  const { requisitar } = require("../src/api");
  let despesa;
  requisitar.mockImplementation(async (path, opcoes) => {
    if (path === "/api/financeiro/despesas") {
      despesa = opcoes.data;
      return { id: "15" };
    }
    if (path.startsWith("/api/financeiro?")) {
      const mes = path.slice(-7), dados = vazio(mes);
      dados.historico[0].saidas = despesa.valor_centavos;
      dados.extrato = [{ ...despesa, chave: "d-15", valor: -despesa.valor_centavos }];
      return dados;
    }
    return [];
  });
  await render(<App />);
  await fireEvent.press(await screen.findByLabelText("Próximo"));
  const dia = screen.getByLabelText(/^09\/\d{2}\/\d{4}$/);
  const data = dia.props.accessibilityLabel;
  await fireEvent.press(dia);
  expect(screen.queryByLabelText("Data do lançamento")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Adicionar despesa"));
  expect(screen.getByDisplayValue(data)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Descrição da despesa (opcional)"), "Combustível da entrega");
  await fireEvent.changeText(screen.getByLabelText("Valor da despesa (R$)"), "72,60");
  await fireEvent.press(screen.getByLabelText("Salvar despesa"));
  expect(await screen.findByText(/72,60 salva em/)).toBeTruthy();
  expect(despesa.data).toBe(data.split("/").reverse().join("-"));
  expect(screen.queryByLabelText("Valor da despesa (R$)")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Adicionar despesa"));
  expect(screen.getByLabelText("Valor da despesa (R$)").props.value).toBe("");
  await fireEvent.press(screen.getByLabelText("Financeiro"));
  expect(await screen.findByText("Combustível da entrega")).toBeTruthy();
  expect(screen.getByText(/Saiu.*72,60/)).toBeTruthy();
  expect(screen.queryByLabelText("Data do lançamento")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Adicionar despesa"));
  expect(screen.getByDisplayValue(data)).toBeTruthy();
});

test("reenvio conserva a chave da despesa e um novo lançamento ganha outra chave", async () => {
  const { randomUUID } = require("expo-crypto");
  randomUUID.mockReturnValueOnce("primeira-chave").mockReturnValueOnce("segunda-chave");
  const gravacoes = [];
  const api = jest.fn(async (path, opcoes) => {
    if (!opcoes) return vazio("2032-03");
    gravacoes.push(opcoes.data);
    if (gravacoes.length === 1) throw Error("Resposta perdida");
    return { id: "1" };
  });
  await render(<Financeiro api={api} diaInicial="2032-03-09" />);
  await fireEvent.press(screen.getByLabelText("Adicionar despesa"));
  await fireEvent.changeText(screen.getByLabelText("Descrição da despesa (opcional)"), "Gasolina");
  await fireEvent.changeText(screen.getByLabelText("Valor da despesa (R$)"), "70");
  await fireEvent.press(screen.getByLabelText("Salvar despesa"));
  expect(screen.getByDisplayValue("Gasolina")).toBeTruthy();
  expect(screen.getByText("Resposta perdida")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Salvar despesa"));
  await fireEvent.press(screen.getByLabelText("Adicionar despesa"));
  await fireEvent.changeText(screen.getByLabelText("Descrição da despesa (opcional)"), "Sabão");
  await fireEvent.changeText(screen.getByLabelText("Valor da despesa (R$)"), "20");
  await fireEvent.press(screen.getByLabelText("Salvar despesa"));
  expect(gravacoes[0]).toEqual(gravacoes[1]);
  expect(gravacoes[2].chave_criacao).not.toBe(gravacoes[0].chave_criacao);
});

test("a despesa do extrato abre preenchida e permite alterar o valor e o mês", async () => {
  const item = { ...painel.extrato[1], despesa_id: "1", versao: 2, descricao_despesa: null, descricao: "Gasolina" };
  const api = jest.fn(async (path, opcoes) => {
    if (opcoes) return { id: "1", versao: 3 };
    return path.endsWith("02") ? { ...painel, extrato: [painel.extrato[0], item] } : vazio("2032-03");
  });
  await render(<Financeiro api={api} diaInicial="2032-02-01" />);
  await fireEvent.press(await screen.findByLabelText("Editar despesa Gasolina"));
  expect(screen.getByDisplayValue("15/02/2032")).toBeTruthy();
  expect(screen.getByDisplayValue("41,00")).toBeTruthy();
  expect(screen.getByLabelText("Descrição da despesa (opcional)").props.value).toBe("");
  await fireEvent.changeText(screen.getByLabelText("Data do lançamento"), "01/03/2032");
  await fireEvent.changeText(screen.getByLabelText("Valor da despesa (R$)"), "51,45");
  await fireEvent.press(screen.getByLabelText("Manutenção"));
  await fireEvent.press(screen.getByLabelText("Salvar alterações"));
  expect(api).toHaveBeenCalledWith("/api/financeiro/despesas/1", { method: "PUT", data: {
    data: "2032-03-01", descricao: "", categoria: "Manutenção", valor_centavos: 5145, versao: 2,
  } });
  await waitFor(() => expect(api).toHaveBeenCalledWith("/api/financeiro?mes=2032-03"));
});

test("exclusão permite desistir e só remove a despesa após confirmação", async () => {
  const item = { ...painel.extrato[1], despesa_id: "12", versao: 1, descricao_despesa: "Entrega" };
  let excluida = false;
  const api = jest.fn(async (path, opcoes) => {
    if (opcoes?.method === "DELETE") { excluida = true; return; }
    return { ...painel, extrato: excluida ? [painel.extrato[0]] : [painel.extrato[0], item] };
  });
  await render(<Financeiro api={api} diaInicial="2032-02-01" />);
  await fireEvent.press(await screen.findByLabelText("Excluir despesa Entrega"));
  await fireEvent.press(screen.getByLabelText("Manter despesa"));
  expect(excluida).toBe(false);
  expect(screen.queryByLabelText("Excluir despesa Lia")).toBeNull();
  await fireEvent.press(await screen.findByLabelText("Excluir despesa Entrega"));
  await fireEvent.press(screen.getByLabelText("Sim, excluir despesa"));
  expect(api).toHaveBeenCalledWith("/api/financeiro/despesas/12", { method: "DELETE", data: { versao: 1 } });
  expect(await screen.findByText("Sem lançamentos neste dia.")).toBeTruthy();
  expect(screen.queryByLabelText("Excluir despesa Entrega")).toBeNull();
});
