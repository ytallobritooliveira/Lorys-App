import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import FormFesta from "../src/FormFesta";

jest.mock("expo-crypto", () => ({ randomUUID: () => "f78758df-7e10-443e-86a6-e768b266755c" }));

const estoque = [
  { id: "1", nome: "Castelo", descricao: "Padrão", ativa: true, qtd_total: 3, qtd_manutencao: 2 },
  { id: "2", nome: "Barraca", descricao: "Crepe", ativa: true, qtd_total: 4, qtd_manutencao: 1, precisa_monitor: true },
  { id: "3", nome: "Tobogã", descricao: "Médio", ativa: true, qtd_total: 1, qtd_manutencao: 1 },
];
const festa = {
  id: "9", inicio: "2032-05-01T13:00Z", fim: "2032-05-01T17:00Z", cliente_nome: "Rosa",
  cliente_telefone: "11900000000", endereco: "Rua A, 1", status: "confirmado", monitores: 1,
  itens: [{ variacao_id: "1", quantidade: 1 }, { variacao_id: "2", quantidade: 2, preco_unitario_centavos: 3500 }],
};
const secao = () => screen.getByRole("button", { name: /Brinquedos e quantidades/ });
const quantidade = "Quantidade de Barraca · Crepe";

test("editar começa recolhido e permite marcar itens, mudar quantidades e salvar a seleção", async () => {
  const salvar = jest.fn();
  await render(<FormFesta festa={festa} estoque={estoque} salvar={salvar} />);
  expect(secao().props.accessibilityState.expanded).toBe(false);
  expect(screen.queryByRole("checkbox")).toBeNull();
  await fireEvent.press(secao());
  const castelo = screen.getByRole("checkbox", { name: "Castelo · Padrão", checked: true });
  expect(screen.queryByLabelText("Quantidade de Castelo · Padrão")).toBeNull();
  expect(screen.queryByLabelText(/Tobogã/)).toBeNull();
  expect(screen.getByLabelText(quantidade).props.value).toBe("2");
  await fireEvent.press(castelo);
  await fireEvent.changeText(screen.getByLabelText(quantidade), "");
  await fireEvent.press(secao());
  await fireEvent.press(screen.getByLabelText("Salvar festa"));
  expect(screen.getByText(/Informe uma quantidade inteira/)).toBeTruthy();
  expect(salvar).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText(quantidade), "3");
  expect(screen.getByText(/Sugestão de monitores: 3/)).toBeTruthy();
  await fireEvent.press(secao());
  await fireEvent.press(screen.getByLabelText("Salvar festa"));
  expect(salvar).toHaveBeenCalledWith(expect.objectContaining({
    itens: [{ variacao_id: "2", quantidade: 3, preco_unitario_centavos: 3500 }],
  }));
});

test("nova festa atribui uma unidade ao marcar e só pergunta quantidade para múltiplas", async () => {
  await render(<FormFesta dia="2032-05-01" estoque={estoque} />);
  await fireEvent.press(screen.getByRole("checkbox", { name: "Castelo · Padrão", checked: false }));
  expect(screen.getByRole("checkbox", { name: "Castelo · Padrão", checked: true })).toBeTruthy();
  expect(screen.queryByLabelText(/Quantidade de Castelo/)).toBeNull();
  await fireEvent.press(screen.getByLabelText("Barraca · Crepe"));
  expect(screen.getByLabelText(quantidade).props.value).toBe("1");
  await fireEvent.press(screen.getByLabelText("Barraca · Crepe"));
  expect(screen.queryByLabelText(quantidade)).toBeNull();
});

test("salvar com o painel recolhido conserva itens antigos que já saíram do estoque", async () => {
  const salvar = jest.fn();
  const itens = [...festa.itens, { variacao_id: "7", nome: "Piscina", descricao: "M", excluida: true, quantidade: 3, preco_unitario_centavos: 7000 }];
  await render(<FormFesta festa={{ ...festa, itens }} estoque={estoque} salvar={salvar} />);
  await fireEvent.press(screen.getByLabelText("Salvar festa"));
  expect(salvar.mock.calls[0][0].itens).toHaveLength(3);
  expect(salvar.mock.calls[0][0].itens).toContainEqual({ variacao_id: "7", quantidade: 3, preco_unitario_centavos: 7000 });
});
