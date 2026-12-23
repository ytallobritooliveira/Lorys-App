import React from "react";
import { Platform, Text, View } from "react-native";
import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import { Aviso, Botao, s } from "./ui";
import { civil, dataBR } from "./tempo";

export default function Pendentes({ api, pedidos, falha, ocupado, recarregar, decidir, retorno }) {
    const [resultadoPush, setResultadoPush] = React.useState("");
  const [buscandoToken, setBuscandoToken] = React.useState(false);

  async function testarPush() {
    setBuscandoToken(true);
    try {
      // Carrega as notificações quando você toca no botão.
      const avisos = require("expo-notifications");

      // O canal agrupa os avisos de pedidos nas configurações do Android.
      await avisos.setNotificationChannelAsync("pedidos", {
        name: "Pedidos da Lory’s",
        importance: avisos.AndroidImportance.HIGH,
      });

      const permissao = await avisos.requestPermissionsAsync();
      if (!permissao.granted) {
        setResultadoPush("Ative as notificações da Lory’s nos ajustes do Android.");
        return;
      }

      // Usa o projeto que você vinculou com o EAS.
      const projectId = Constants.expoConfig?.extra?.eas?.projectId
        ?? Constants.easConfig?.projectId;
      if (!projectId) throw new Error("O app não encontrou o ID do projeto Expo.");

      const token = await avisos.getExpoPushTokenAsync({ projectId });
      // Espera o backend gravar antes de mostrar que deu certo.
      await api("/api/notificacoes/aparelho", {
        method: "PUT",
        data: { expoPushToken: token.data },
      });
      setResultadoPush("Avisos ativados neste Android.");
    } catch (erro) {
      setResultadoPush("Falha ao ativar avisos: " + erro.message);
    } finally {
      setBuscandoToken(false);
    }
  }
  return (
    <>
      <View style={s.between}>
        <Text accessibilityRole="header" style={s.title}>Pendentes</Text>
        <Botao text="Recarregar" disabled={ocupado} onPress={recarregar} />
      </View>
            {Platform.OS === "android" && !isRunningInExpoGo() && (
        <View style={s.card}>
          <Botao
            text={buscandoToken ? "Buscando token…" : "Ativar avisos neste Android"}
            disabled={buscandoToken}
            onPress={testarPush}
          />
          {!!resultadoPush && <Text selectable>{resultadoPush}</Text>}
        </View>
      )}
      {!!retorno && <Text accessibilityLiveRegion="polite" style={s.text}>{retorno}</Text>}
      <Aviso text={falha} />
      {!falha && !ocupado && pedidos?.length === 0 && <Text style={s.muted}>Nenhum pedido pendente.</Text>}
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
            {!!pedido.protocolo && <Text selectable style={s.label}>Protocolo {pedido.protocolo}</Text>}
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
