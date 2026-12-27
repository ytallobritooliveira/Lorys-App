import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Detalhe } from "../src/Agenda";
import { montarContrato, locadoraVazia } from "../src/modeloContrato";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as SecureStore from "expo-secure-store";

jest.mock("expo-print", () => ({ printAsync: jest.fn(), printToFileAsync: jest.fn() }));
jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));

const locadora = { nome: "Locadora Exemplo", documento: "Documento de teste", endereco: "Rua de teste, 10" };
const imagem = "/9j/4AAQ";
const api = jest.fn();
const festa = {
  versao: 4,
  id: "23", status: "confirmado", cliente_nome: "Ana & Bia", cliente_cpf: "00000000000",
  cliente_telefone: "11000000000", endereco: "Praça de teste, 1", monitores: 1,
  inicio: "2032-05-02T01:00:00Z", fim: "2032-05-02T04:30:00Z",
  itens: [{ variacao_id: "1", nome: "Pula-pula <M>", descricao: "3 m", quantidade: 2 }],
  valor_total_centavos: "45055", sinal_centavos: "12550", pago: false, forma_pagamento: "Pix",
};
beforeEach(() => {
  jest.resetAllMocks();
  api.mockImplementation(async url => url.includes("/contrato?") ? { imagem } : []);
  SecureStore.getItemAsync.mockResolvedValue(JSON.stringify(locadora));
  Print.printToFileAsync.mockResolvedValue({ uri: "file:///cache/contrato.pdf" });
  Sharing.isAvailableAsync.mockResolvedValue(true);
});
test("o PDF preenche contratantes, período em São Paulo, itens, valores, cláusulas e assinaturas", () => {
  const html = montarContrato(festa, locadora, imagem);
  expect(html.match(/<img /g)).toHaveLength(1);
  expect(html).toContain("base64," + imagem);
  expect(html).toContain('<div class="linha"><span>Contratante</span></div>');
  expect(html).toContain("<h1>Contrato de locação");
  for (const texto of ["Ana &amp; Bia", "000.000.000-00", locadora.nome, locadora.documento, locadora.endereco,
    festa.endereco, "01/05/2032 às 22:00", "02/05/2032 às 01:30", "Pula-pula &lt;M&gt;", "3 m", '>2</td>',
    "450,55", "125,50", "325,05", "Pix", "220 V", "Espaço e piso", "Chuva e cancelamento",
    "Danos", "Supervisão das crianças", "data da assinatura"]) expect(html).toContain(texto);
});
test("pagamento integral zera o saldo e dados antigos incompletos geram minuta", () => {
  expect(montarContrato({ ...festa, pago: true }, locadora, imagem)).toMatch(/Saldo a pagar<\/b> · R\$\s*0,00/);
  for (const status of ["pendente", "cancelado"]) {
    expect(montarContrato({ ...festa, status }, locadora)).toContain("<h1>Minuta");
  }
  const html = montarContrato({ ...festa, cliente_cpf: null, valor_total_centavos: null }, locadoraVazia);
  expect(html).toContain("<h1>Minuta");
  expect(html).toContain("CPF do cliente, valor da locação");
  expect(html).toContain("A combinar");
  expect(html).not.toMatch(/undefined|NaN/);
});
test("a dona cadastra a identificação, compartilha um PDF e pode imprimir pela tela da festa", async () => {
  SecureStore.getItemAsync.mockResolvedValue(null);
  await render(<Detalhe a={festa} api={api} />);
  await fireEvent.press(screen.getByLabelText("Contrato em PDF"));
  await fireEvent.press(await screen.findByLabelText("Cadastrar dados da locadora"));
  await fireEvent.changeText(screen.getByLabelText("Nome ou razão social"), locadora.nome);
  await fireEvent.changeText(screen.getByLabelText("CPF ou CNPJ da locadora"), locadora.documento);
  await fireEvent.changeText(screen.getByLabelText("Endereço da locadora"), locadora.endereco);
  await fireEvent.press(screen.getByLabelText("Salvar dados da locadora"));
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith("lorys.locadora.contrato", JSON.stringify(locadora));
  await fireEvent.press(await screen.findByLabelText("Compartilhar PDF"));
  expect(Print.printToFileAsync).toHaveBeenCalledWith(expect.objectContaining({ html: montarContrato(festa, locadora, imagem) }));
  expect(Sharing.shareAsync).toHaveBeenCalledWith("file:///cache/contrato.pdf", expect.objectContaining({ mimeType: "application/pdf" }));
  await fireEvent.press(screen.getByLabelText("Imprimir ou salvar PDF"));
  expect(Print.printAsync).toHaveBeenCalledWith(expect.objectContaining({ html: montarContrato(festa, locadora, imagem) }));
});
test("falha ao gerar permite nova tentativa, sem compartilhar arquivo inválido", async () => {
  Print.printToFileAsync.mockRejectedValueOnce(Error("Falha ao gerar o PDF"));
  await render(<Detalhe a={festa} api={api} />);
  await fireEvent.press(screen.getByLabelText("Contrato em PDF"));
  await fireEvent.press(await screen.findByLabelText("Compartilhar PDF"));
  expect(await screen.findByText("Falha ao gerar o PDF")).toBeTruthy();
  expect(Sharing.shareAsync).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText("Compartilhar PDF"));
  expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
});

test("minutas nunca recebem a assinatura, mesmo com imagem disponível", () => {
  for (const dados of [{status: "pendente"}, {status: "cancelado"}, {cliente_cpf: null}, {valor_total_centavos: null}]) {
    expect(montarContrato({...festa, ...dados}, locadora, imagem)).not.toContain("<img");
  }
  expect(montarContrato(festa, locadoraVazia, imagem)).not.toContain("<img");
});
test("documento definitivo exige imagem válida e permite nova tentativa", async () => {
  expect(() => montarContrato(festa, locadora, '"><script>')).toThrow("Carimbo");
  await render(<Detalhe a={festa} api={api} />);
  await fireEvent.press(screen.getByLabelText("Contrato em PDF"));
  const botao = await screen.findByLabelText("Compartilhar PDF");
  api.mockResolvedValueOnce({});
  await fireEvent.press(botao);
  expect(api).toHaveBeenCalledWith("/api/agendamentos/23/contrato?versao=4");
  expect(Print.printToFileAsync).not.toHaveBeenCalled();
  await fireEvent.press(botao);
  expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
});
