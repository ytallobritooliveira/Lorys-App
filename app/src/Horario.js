import React, { useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Botao, cor, s } from "./ui";

const altura = 44;
const dois = (n) => String(n).padStart(2, "0");

function Roda({ nome, limite, inicial, mudar }) {
  const lista = useRef(null);
  const [valor, setValor] = useState(inicial);
  function selecionar(n) {
    setValor(n);
    mudar(n);
  }
  function rolar(n) {
    const proximo = Math.min(limite - 1, Math.max(0, n));
    lista.current?.scrollTo({ y: proximo * altura, animated: false });
    selecionar(proximo);
  }
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel={nome}
      accessibilityValue={{ min: 0, max: limite - 1, now: valor, text: dois(valor) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={({ nativeEvent }) => rolar(valor + (nativeEvent.actionName === "increment" ? 1 : -1))}
      style={{ width: 84 }}>
      <ScrollView ref={lista} showsVerticalScrollIndicator={false} snapToInterval={altura}
        decelerationRate="fast" nestedScrollEnabled scrollEventThrottle={16}
        contentContainerStyle={{ paddingVertical: altura * 2 }}
        onContentSizeChange={() => lista.current?.scrollTo({ y: inicial * altura, animated: false })}
        onScroll={({ nativeEvent }) => selecionar(Math.max(0, Math.min(limite - 1, Math.round(nativeEvent.contentOffset.y / altura))))}>
        {Array.from({ length: limite }, (_, n) => (
          <Pressable key={n} accessible={false} onPress={() => rolar(n)} style={estilo.linha}>
            <Text style={[estilo.numero, n === valor && estilo.ativo]}>{dois(n)}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
export default function Horario({ label, value, set }) {
  const [aberto, abrir] = useState(false);
  const rascunho = useRef([0, 0]);
  const [h, m] = value.split(":").map(Number);
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.label}>{label}</Text>
      <Botao text={value} accessibilityLabel={label + ", " + value} onPress={() => {
        rascunho.current = [h, m];
        abrir(true);
      }} />
      {aberto && <Modal transparent animationType="fade" onRequestClose={() => abrir(false)}>
        <View style={estilo.fundo}><View style={estilo.painel} accessibilityViewIsModal>
          <Text style={s.h2}>{label} da festa</Text>
          <View style={estilo.rodas}>
            <View pointerEvents="none" style={estilo.faixa} />
            <Roda nome="Hora" limite={24} inicial={h} mudar={(n) => { rascunho.current[0] = n; }} />
            <Text style={estilo.ativo}>:</Text>
            <Roda nome="Minuto" limite={60} inicial={m} mudar={(n) => { rascunho.current[1] = n; }} />
          </View>
          <View style={s.between}>
            <Botao text="Cancelar" onPress={() => abrir(false)} />
            <Botao primary text="Usar horário" onPress={() => {
              set(rascunho.current.map(dois).join(":"));
              abrir(false);
            }} />
          </View>
        </View></View>
      </Modal>}
    </View>
  );
}
const estilo = StyleSheet.create({
  fundo: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#17264288", padding: 22 },
  painel: { width: "100%", maxWidth: 360, backgroundColor: "white", borderRadius: 20, padding: 20, gap: 10 },
  rodas: { height: altura * 5, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  linha: { height: altura, alignItems: "center", justifyContent: "center" },
  numero: { fontSize: 22, color: cor.muted, fontVariant: ["tabular-nums"] },
  ativo: { fontSize: 24, fontWeight: "800", color: cor.ink },
  faixa: { position: "absolute", left: 0, right: 0, top: altura * 2, height: altura, backgroundColor: "#e6effa", borderRadius: 10 },
});
