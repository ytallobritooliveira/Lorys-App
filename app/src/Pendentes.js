import React from "react";
import { Text, View } from "react-native";
import { Botao, s } from "./ui";
import { civil, dataBR } from "./tempo";

export default function Pendentes({ pedidos, ocupado, recarregar, decidir, retorno }) {
  return (
    <>
      <View style={s.between}>
        <Text accessibilityRole="header" style={s.title}>Pendentes</Text>
        <Botao text="Recarregar" disabled={ocupado} onPress={recarregar} />
      </View>
      {!!retorno && <Text accessibilityLiveRegion="polite" style={s.text}>{retorno}</Text>}
      {pedidos?.length === 0 && <Text style={s.muted}>Nenhum pedido pendente.</Text>}
      {pedidos?.map((pedido) => {
        const inicio = civil(pedido.inicio);
        const fim = civil(pedido.fim);
        const mesmoDia = inicio.slice(0, 10) === fim.slice(0, 10);
        return (
          <View key={pedido.id} style={s.card}>
            <Text style={s.label}>
              {dataBR(inicio)} às {inicio.slice(11)} até {mesmoDia ? "" : dataBR(fim) + " às "}{fim.slice(11)}
            </Text>
            <Text style={s.h2}>{pedido.cliente_nome}</Text>
            <Text style={s.muted}>{pedido.origem === "site" ? "Pedido pelo site" : "Cadastro manual"}</Text>
            <Text style={s.text}>{pedido.itens.map((i) =>
              i.quantidade + " × " + i.nome + " · " + i.descricao
            ).join("\n")}</Text>
            <Text style={s.muted}>{pedido.endereco}</Text>
            <Text style={s.muted}>{pedido.cliente_telefone}</Text>
            {!!pedido.observacoes && <Text style={s.text}>{pedido.observacoes}</Text>}
            <View style={s.row}>
              <Botao text="Aceitar" accessibilityLabel={"Aceitar pedido de " + pedido.cliente_nome}
                primary disabled={ocupado} onPress={() => decidir("confirmado", pedido)} />
              <Botao text="Recusar" accessibilityLabel={"Recusar pedido de " + pedido.cliente_nome}
                disabled={ocupado} onPress={() => decidir("cancelado", pedido)} />
            </View>
          </View>
        );
      })}
    </>
  );
}
