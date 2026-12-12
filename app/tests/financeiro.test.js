import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Agenda } from "../src/Agenda";

const confirmada = {
  inicio: "2030-05-11T10:00:00-03:00", fim: "2030-05-11T14:00:00-03:00",
  status: "confirmado", valor_total_centavos: 25000, sinal_centavos: 7000, pago: false,
};

test("a agenda soma as festas pelo mês de início em São Paulo e desconta apenas o que já foi recebido", async () => {
  const festas = [
    confirmada,
    { ...confirmada, pago: true, valor_total_centavos: 12000, sinal_centavos: 3000 },
    { ...confirmada, valor_total_centavos: null, sinal_centavos: 0 },
    { ...confirmada, status: "pendente" },
    { ...confirmada, status: "cancelado" },
    { ...confirmada, inicio: "2030-05-01T02:00:00Z", fim: "2030-05-01T05:00:00Z" },
  ];
  await render(<Agenda dia="2030-05-19" festas={festas} />);
  await fireEvent.press(screen.getByLabelText("Resumo financeiro do mês"));
  expect(screen.getByText(/Festas confirmadas com início neste mês: 3/)).toBeTruthy();
  expect(screen.getByText(/Festas com preço a combinar: 1/)).toBeTruthy();
  for (const valor of [/R\$\s*370,00/, /R\$\s*190,00/, /R\$\s*180,00/]) {
    expect(screen.getByText(valor)).toBeTruthy();
  }
  await fireEvent.press(screen.getByLabelText("Fechar resumo financeiro"));
  expect(screen.queryByText("Valor contratado")).toBeNull();
});

test("mostra valores zerados somente após carregar um mês vazio", async () => {
  const tela = (opcoes) => <Agenda dia="2030-05-19" festas={[]} {...opcoes} />;
  const { rerender } = await render(tela({ carregando: true }));
  await fireEvent.press(screen.getByLabelText("Resumo financeiro do mês"));
  expect(screen.queryByText("A receber")).toBeNull();
  await rerender(tela({ falha: true }));
  expect(screen.getByText(/Recarregue a agenda/)).toBeTruthy();
  expect(screen.queryByText("A receber")).toBeNull();
  await rerender(tela({}));
  expect(screen.getAllByText(/R\$\s*0,00/)).toHaveLength(3);
});
