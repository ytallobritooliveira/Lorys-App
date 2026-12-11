import React, { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import Endereco, { camposVazios, montarEndereco } from "../src/Endereco";
import Horario from "../src/Horario";
import { Agenda } from "../src/Agenda";

test("o rolinho conserva minutos exatos e permite cancelar", async () => {
  const set = jest.fn();
  await render(<Horario label="Início" value="08:37" set={set} />);
  await fireEvent.press(screen.getByLabelText("Início, 08:37"));
  await fireEvent(screen.getByLabelText("Minuto"), "accessibilityAction", { nativeEvent: { actionName: "increment" } });
  await fireEvent.press(screen.getByLabelText("Cancelar"));
  expect(set).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText("Início, 08:37"));
  await fireEvent(screen.getByLabelText("Hora"), "accessibilityAction", { nativeEvent: { actionName: "increment" } });
  await fireEvent.press(screen.getByLabelText("Usar horário"));
  expect(set).toHaveBeenCalledWith("09:37");
});

function Local() {
  const [dados, alterar] = useState(camposVazios);
  return <Endereco dados={dados} alterar={alterar} />;
}
test("consulta do CEP respeita uma rua digitada durante a busca e preserva o número", async () => {
  const original = global.fetch;
  let resposta;
  global.fetch = jest.fn(() => new Promise(ok => { resposta = ok; }));
  try {
    await render(<Local />);
    await fireEvent.changeText(screen.getByLabelText("Número ou S/N"), "33B");
    await fireEvent.changeText(screen.getByLabelText("CEP (opcional)"), "01001000");
    await fireEvent.changeText(screen.getByLabelText("Rua ou estrada"), "Entrada lateral");
    resposta({ ok: true, json: async () => ({ logradouro: "Praça da Sé", bairro: "Sé", localidade: "São Paulo", uf: "SP" }) });
    await waitFor(() => expect(screen.getByDisplayValue("São Paulo")).toBeTruthy());
    expect(screen.getByDisplayValue("Entrada lateral")).toBeTruthy();
    expect(screen.getByDisplayValue("33B")).toBeTruthy();
    expect(montarEndereco({ ...camposVazios, logradouro: "Rua A", numero: "33B", localidade: "São Paulo", uf: "SP" }))
      .toEqual("Rua A, 33B, São Paulo, SP");
  } finally { global.fetch = original; }
});

test("um dia com festa confirmada e pedido pendente mostra os dois estados", async () => {
  const festa = { inicio: "2031-01-03T10:00:00-03:00", fim: "2031-01-03T12:00:00-03:00", itens: [] };
  await render(<Agenda dia="2031-01-01" setDia={jest.fn()} festas={[
    { ...festa, id: "1", status: "confirmado" }, { ...festa, id: "2", status: "pendente" },
  ]} />);
  expect(screen.getByLabelText("03/01/2031, confirmado, pendente")).toBeTruthy();
});
