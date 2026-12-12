import React from "react";
import {render, screen, fireEvent} from "@testing-library/react-native";
import {Agenda,Detalhe} from "../src/Agenda";
import FormEstoque from "../src/FormEstoque";
import {instante,diasDaFesta} from "../src/tempo";

const festa = {id:"7",cliente_nome:"Luna",inicio:"2030-05-31T22:00:00-03:00",
  fim:"2030-06-01T01:00:00-03:00",status:"pendente",itens:[],monitores:0,
  cliente_telefone:"11900000000",endereco:"Rua Exemplo",origem:"manual",sinal_centavos:0};
test("agenda marca a festa no segundo dia e abre seu detalhe", async()=>{
  const abrir=jest.fn();
  await render(<Agenda dia="2030-06-01" setDia={jest.fn()} festas={[festa]} nova={jest.fn()} abrir={abrir}/>);
  await fireEvent.press(screen.getByLabelText("Abrir Luna"));
  expect(abrir).toHaveBeenCalledWith("7");
  expect(screen.getByLabelText("01/06/2030, pendente")).toBeTruthy();
});
test("exclusão exige confirmação e pode ser desfeita antes de enviar",async()=>{
  const excluir=jest.fn();
  await render(<Detalhe a={festa} editar={jest.fn()} situacao={jest.fn()} excluir={excluir} voltar={jest.fn()}/>);
  expect(screen.queryByLabelText("Sim, excluir")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Excluir festa"));
  expect(screen.queryByLabelText("Excluir festa")).toBeNull();
  expect(screen.getByLabelText("Sim, excluir")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Manter festa"));
  expect(excluir).not.toHaveBeenCalled();
  expect(screen.queryByLabelText("Sim, excluir")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Excluir festa"));
  await fireEvent.press(screen.getByLabelText("Sim, excluir"));
  expect(excluir).toHaveBeenCalledTimes(1);
});
test("formulário de estoque envia manutenção e categoria ao salvar",async()=>{
  const salvar=jest.fn().mockResolvedValue(null);
  await render(<FormEstoque item={{nome:"Barraca",descricao:"Pipoca",id:"1",ativa:true,
    precisa_monitor:false,categoria:"barraca",qtd_total:3,qtd_manutencao:0,versao:2}} salvar={salvar} voltar={jest.fn()}/>);
  await fireEvent.changeText(screen.getByLabelText("Em manutenção"),"1");
  await fireEvent.press(screen.getByLabelText("Salvar item"));
  expect(salvar).toHaveBeenCalledWith(expect.objectContaining({qtd_manutencao:1,categoria:"barraca",versao:2}));
});
test("o fim é exclusivo e a data inválida não é normalizada silenciosamente",()=>{
  expect(diasDaFesta({...festa,fim:"2030-06-01T00:00:00-03:00"},"2030-06-01")).toBe(false);
  expect(()=>instante("31/02/2030","10:00")).toThrow();
  expect(instante("01/06/2030","10:00")).toBe("2030-06-01T13:00:00.000Z");
});

test("novo item abre com modelo Padrão, permite personalizar e aceita o campo vazio", async () => {
  const salvar = jest.fn().mockResolvedValue(null);
  await render(<FormEstoque salvar={salvar} voltar={jest.fn()} />);
  const modelo = screen.getByLabelText("Tamanho ou modelo");
  expect(modelo.props.value).toBe("Padrão");
  await fireEvent.changeText(modelo, "8 × 4 m");
  await fireEvent.press(screen.getByLabelText("Salvar item"));
  expect(salvar).toHaveBeenLastCalledWith(expect.objectContaining({ descricao: "8 × 4 m" }));
  await fireEvent.changeText(modelo, " ");
  await fireEvent.press(screen.getByLabelText("Salvar item"));
  expect(salvar).toHaveBeenLastCalledWith(expect.objectContaining({ descricao: "Padrão" }));
});
