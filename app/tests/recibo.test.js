import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import Recibo from "../src/Recibo";
import { montarRecibo, opcoesDeRecibo } from "../src/modeloRecibo";
import { emitir, lerLocadora, lerEmitente, salvarEmitente } from "../src/documentoContrato";

jest.mock("../src/documentoContrato", () => ({
  emitir: jest.fn(), lerLocadora: jest.fn(), lerEmitente: jest.fn(), salvarEmitente: jest.fn(),
}));
const marca = "/9j/4AAQ"; // Apenas um prefixo fictício, sem a assinatura real.
const festa = {
  status: "confirmado", versao: 3,
  id: "7", inicio: "2026-11-01T01:00:00Z", cliente_nome: "Cliente Exemplo",
  valor_total_centavos: 80000, sinal_centavos: 30000, pago: true,
  recebimentos: [
    { id: "1", tipo: "Sinal", valor: 30000, data: "2026-10-07" },
    { id: "2", tipo: "Pagamento", valor: 50000, data: "2026-10-20" },
  ],
};
const emitente = { responsavel: "Responsável Exemplo", endereco: "Rua Um, 12", cidade: "Itapecerica da Serra" };
const dados = { id: "1", pagador: "Cliente & Filhos", finalidade: "a festa das crianças", emissao: "21/10/2026" };

test("o recibo usa a data do sinal, o dia local da festa e a data de emissão", () => {
  const html = montarRecibo(festa, emitente, dados, marca);
  expect(html).toContain("base64," + marca);
  expect(html).toContain("RECIBO");
  expect(html).toContain("data:image/jpeg;base64,");
  expect(html).toContain("Cliente &amp; Filhos");
  expect(html).toContain("7 de outubro de 2026");
  expect(html).toContain("31 de outubro de 2026");
  expect(html).toContain("21 de outubro de 2026");
  expect(html).toContain("300,00");
  expect(html).not.toContain("800,00");
});
test("o recibo total detalha as parcelas sem somar sinal em dobro", () => {
  const html = montarRecibo(festa, emitente, { ...dados, id: "total", pagador: "<script>" }, marca);
  expect(html).toContain("800,00");
  expect(html).toContain("300,00 em 7 de outubro");
  expect(html).toContain("500,00 em 20 de outubro");
  expect(html).toContain("&lt;script&gt;");
});
test("pagamento ajustado ou de versão antiga pede a data e respeita o saldo real", () => {
  const ajustada = { ...festa, pago: false, recebimentos: [
    ...festa.recebimentos, { id: "3", tipo: "Ajuste de recebimento", valor: -50000 },
  ] };
  expect(opcoesDeRecibo(ajustada)).toEqual([{ id: "saldo", tipo: "Valor recebido", valor: 30000, data: null }]);
  expect(opcoesDeRecibo({ ...ajustada, sinal_centavos: 0 })).toEqual([]);
  const antigo = { ...ajustada, recebimentos: undefined };
  expect(() => montarRecibo(antigo, emitente, { ...dados, id: "saldo", data: "" })).toThrow("DD/MM/AAAA");
  expect(() => montarRecibo(antigo, emitente, { ...dados, id: "saldo", data: "22/10/2026" })).toThrow("emissão");
});
test("compartilha o sinal e salva só a identificação do emitente", async () => {
  lerEmitente.mockResolvedValue(null);
  lerLocadora.mockResolvedValue(JSON.stringify({ nome: emitente.responsavel, endereco: emitente.endereco }));
  const api = jest.fn().mockResolvedValue({ imagem: marca });
  await render(<Recibo festa={festa} api={api} />);
  await fireEvent.press(screen.getByLabelText("Recibo em PDF"));
  await fireEvent.press(await screen.findByLabelText(/Sinal · .*300,00/));
  await fireEvent.changeText(screen.getByLabelText("Data de emissão"), dados.emissao);
  await fireEvent.press(screen.getByLabelText("Compartilhar recibo"));
  expect(api).toHaveBeenCalledWith("/api/agendamentos/7/recibo?versao=3");
  expect(emitir).toHaveBeenCalledWith(expect.stringContaining("300,00"), true, "recibo");
  expect(JSON.parse(salvarEmitente.mock.calls[0][0])).toEqual({ ...emitente, documento: "" });
});

test("não gera recibo com imagem ausente ou conteúdo HTML", () => {
  for (const invalida of [null, "", '<img src="http://teste">']) {
    expect(() => montarRecibo(festa, emitente, dados, invalida)).toThrow("Carimbo");
  }
});
test("falha na assinatura bloqueia impressão e permite tentar de novo", async () => {
  emitir.mockClear();
  lerEmitente.mockResolvedValue(JSON.stringify(emitente));
  const api = jest.fn().mockRejectedValueOnce(Error("Tente de novo")).mockResolvedValue({ imagem: marca });
  await render(<Recibo festa={festa} api={api} />);
  await fireEvent.press(screen.getByLabelText("Recibo em PDF"));
  const botao = await screen.findByLabelText("Imprimir ou salvar recibo");
  await fireEvent.press(botao);
  expect(emitir).not.toHaveBeenCalled();
  await fireEvent.press(botao);
  expect(emitir).toHaveBeenCalledWith(expect.stringContaining("base64," + marca), false, "recibo");
});
