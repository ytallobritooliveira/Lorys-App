import React from "react";
import { Linking } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Checklist, Mensagens, Roteiro, mensagem } from "../src/Operacao";

const festa = { id: "42", cliente_nome: "Ana", cliente_telefone: "(55) 99999-1234", status: "confirmado",
  endereco: "Praça da Sé, 10 & portão B", inicio: "2031-03-31T20:00:00-03:00", fim: "2031-04-01T00:00:00-03:00",
  itens: [{ nome: "Barraca", descricao: "Crepe", quantidade: 1 }], valor_total_centavos: "30000", sinal_centavos: "7500", pago: false };

afterEach(() => jest.restoreAllMocks());
test("WhatsApp abre a conversa correta e o saldo usa centavos", async () => {
  const abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  await render(<Mensagens festa={festa} />);
  await fireEvent.press(screen.getByLabelText("Cobrar restante"));
  const url = abrir.mock.calls[0][0];
  expect(url).toMatch(/^https:\/\/wa.me\/5555999991234\?text=/);
  expect(decodeURIComponent(url)).toContain("225,00");
  expect(decodeURIComponent(mensagem(festa, "confirmacao"))).toContain("01/04/2031 às 00:00");
  expect(decodeURIComponent(mensagem(festa, "lembrete"))).toContain("portão B");
  expect(() => mensagem({ ...festa, pago: true }, "cobranca")).toThrow();
  expect(() => mensagem({ ...festa, valor_total_centavos: null }, "cobranca")).toThrow();
});
test("roteiro leva o endereço completo ao Maps e permite abrir a festa", async () => {
  const abrir = jest.fn(), setDia = jest.fn();
  const mapas = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  const api = jest.fn().mockResolvedValue([{ festa_id: "42", tipo: "retirada", horario: festa.fim,
    cliente_nome: festa.cliente_nome, endereco: festa.endereco }]);
  await render(<Roteiro dia="2031-04-01" api={api} abrir={abrir} setDia={setDia} voltar={jest.fn()} />);
  await waitFor(() => expect(screen.getByText("00:00 · Retirada")).toBeTruthy());
  await fireEvent.press(screen.getByLabelText("Abrir no Maps"));
  expect(mapas).toHaveBeenCalledWith("https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(festa.endereco));
  await fireEvent.press(screen.getByLabelText("Ver festa"));
  expect(abrir).toHaveBeenCalledWith("42");
  await fireEvent.press(screen.getByLabelText("Anterior"));
  expect(setDia).toHaveBeenCalledWith("2031-03-31");
});
test("checklist carrega, marca e restaura o valor gravado ao reabrir", async () => {
  const linha = { chave: "motor", descricao: "Motor", feito: false };
  const api = jest.fn(async (url, opcoes) => {
    if (opcoes?.method === "PUT") linha.feito = opcoes.data.feito;
    return [{ ...linha }];
  });
  const tela = await render(<Checklist api={api} festaId="42" />);
  await fireEvent.press(await screen.findByRole("checkbox", { name: "Motor" }));
  await waitFor(() => expect(screen.getByText("1 de 1 prontos")).toBeTruthy());
  expect(api).toHaveBeenCalledWith("/api/agendamentos/42/checklist/motor", { method: "PUT", data: { feito: true } });
  await tela.unmount();
  await render(<Checklist api={api} festaId="42" />);
  expect(await screen.findByText("1 de 1 prontos")).toBeTruthy();
});

function servidorLento() {
  const banco = [
    { chave: "motor", descricao: "Motor", feito: false },
    { chave: "lona", descricao: "Lona", feito: false },
  ];
  const escritas = [];
  const api = jest.fn(async (url, opcoes) => {
    if (!opcoes) return banco.map(t => ({ ...t }));
    return new Promise((resolve, reject) => {
      escritas.push({ falhar: reject, concluir() {
        if (opcoes.method === "POST") banco.push({ chave: "extra", descricao: opcoes.data.descricao, feito: false });
        else banco.find(t => url.endsWith("/" + t.chave)).feito = opcoes.data.feito;
        resolve(banco.map(t => ({ ...t })));
      } });
    });
  });
  return { api, escritas, banco };
}
test("toques rápidos, desmarcação e nova tarefa preservam a lista enquanto a rede responde fora de ordem", async () => {
  const { api, escritas, banco } = servidorLento();
  const tela = await render(<Checklist api={api} festaId="42" />);
  await fireEvent.press(await screen.findByLabelText("Motor"));
  await fireEvent.press(screen.getByLabelText("Lona"));
  expect(screen.getByText("2 de 2 prontos")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Motor"));
  expect(screen.getByText("1 de 2 prontos")).toBeTruthy();
  expect(escritas).toHaveLength(2);
  await fireEvent.changeText(screen.getByLabelText("Outra tarefa"), "Corda");
  await fireEvent.press(screen.getByLabelText("Adicionar ao checklist"));
  await act(async () => escritas[2].concluir());
  expect(screen.getByText("1 de 3 prontos")).toBeTruthy();
  await act(async () => escritas[1].concluir());
  await act(async () => escritas[0].concluir());
  expect(screen.getByText("1 de 3 prontos")).toBeTruthy();
  expect(screen.queryByText("Carregando checklist…")).toBeNull();
  expect(api.mock.calls.filter(([,opcoes]) => !opcoes)).toHaveLength(1);
  // Sai da festa com o segundo PUT da mesma tarefa ainda pendente.
  await tela.unmount();
  await render(<Checklist api={api} festaId="42" />);
  await act(async () => escritas[3].concluir());
  expect(await screen.findByText("1 de 3 prontos")).toBeTruthy();
  expect(banco.map(t => t.feito)).toEqual([false, true, false]);
  expect(api.mock.calls.filter(([,opcoes]) => !opcoes)).toHaveLength(2);
});
test("uma falha devolve a marcação confirmada e permite repetir só aquele item", async () => {
  const { api, escritas } = servidorLento();
  await render(<Checklist api={api} festaId="9" />);
  await fireEvent.press(await screen.findByLabelText("Motor"));
  await fireEvent.press(screen.getByLabelText("Lona"));
  await act(async () => escritas[1].concluir());
  await act(async () => escritas[0].falhar(Error("Conexão caiu.")));
  expect(screen.getByText("1 de 2 prontos")).toBeTruthy();
  expect(screen.getByText(/Conexão caiu/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Tentar salvar Motor"));
  await act(async () => escritas[2].concluir());
  expect(screen.getByText("2 de 2 prontos")).toBeTruthy();
  expect(screen.queryByText(/Conexão caiu/)).toBeNull();
  expect(api.mock.calls.filter(([,opcoes]) => !opcoes)).toHaveLength(1);
});
