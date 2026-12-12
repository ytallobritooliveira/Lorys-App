import React from "react";
import { View, Text, Pressable } from "react-native";
import { s, Botao, Situacao, cor, coresSituacao } from "./ui";
import { Mensagens, Checklist } from "./Operacao";
import ResumoFinanceiro from "./ResumoFinanceiro";
import { civil, diasMes, diasDaFesta, trocarMes, dataBR, reais } from "./tempo";

export function Agenda({ dia, setDia, festas, nova, abrir, roteiro, carregando, falha }) {
  const mes = dia.slice(0, 7),
    dias = diasMes(mes);
  const turno = festas.filter((a) => diasDaFesta(a, dia));
  const celulas = [
    ...Array(new Date(mes + "-01T12:00Z").getUTCDay()).fill(null),
    ...dias,
  ];
  while (celulas.length % 7) celulas.push(null);
  const grupos = [];
  for (let i = 0; i < celulas.length; i += 7)
    grupos.push(celulas.slice(i, i + 7));
  const mesTexto = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(dia + "T12:00Z"));
  return (
    <>
      <View style={s.between}>
        <Text style={s.title}>Agenda</Text>
        <Botao text="+ Nova festa" primary onPress={nova} />
      </View>
      <View style={s.card}>
        <View style={s.between}>
          <Botao
            text="Anterior"
            onPress={() => setDia(trocarMes(mes, -1) + "-01")}
          />
          <Text style={[s.label, { flex: 1, textAlign: "center" }]}>
            {mesTexto}
          </Text>
          <Botao
            text="Próximo"
            onPress={() => setDia(trocarMes(mes, 1) + "-01")}
          />
        </View>
        <View style={s.between}>
          {["D", "S", "T", "Q", "Q", "S", "S"].map((v, i) => (
            <Text key={i} style={[s.muted, { flex: 1, textAlign: "center" }]}>
              {v}
            </Text>
          ))}
        </View>
        {grupos.map((grupo, i) => (
          <View key={i} style={{ flexDirection: "row", gap: 3 }}>
            {grupo.map((d, j) => {
              if (!d) return <View key={j} style={{ flex: 1 }} />;
              const noDia = festas.filter((a) => a.status !== "cancelado" && diasDaFesta(a, d));
              const estados = ["confirmado", "pendente"].filter((status) =>
                noDia.some((a) => a.status === status),
              );
              const selecionado = d === dia;
              return (
                <Pressable
                  key={j}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selecionado }}
                  accessibilityLabel={[dataBR(d), ...estados].join(", ")}
                  onPress={() => setDia(d)}
                  style={{
                    flex: 1,
                    alignItems: "center",
                    paddingVertical: 7,
                    borderRadius: 10,
                    backgroundColor: estados.length === 1 ? coresSituacao[estados[0]].fundo : "#f6f7fa",
                    borderWidth: 2,
                    borderColor: selecionado ? cor.blue : "transparent",
                    minHeight: 44,
                  }}
                >
                  <Text
                    style={{
                      color: cor.ink,
                      fontWeight: estados.length || selecionado ? "800" : "500",
                    }}
                  >
                    {Number(d.slice(-2))}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 3, height: 7 }}>
                    {estados.map((status) => <View key={status} style={{
                      width: 8, height: 6, borderRadius: 3, backgroundColor: coresSituacao[status].marca,
                    }} />)}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
        <View style={s.row}><Situacao status="confirmado" /><Situacao status="pendente" /></View>
      </View>
      <ResumoFinanceiro festas={festas} mes={mes} mesTexto={mesTexto} carregando={carregando} falha={falha} />
      <View style={s.between}><Text style={[s.h2, { flex: 1 }]}>Festas de {dataBR(dia)}</Text>
        <Botao text="Roteiro do dia" onPress={roteiro} /></View>
      {!turno.length && <Text style={s.muted}>Nenhuma festa neste dia.</Text>}
      {turno.map((a) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={"Abrir " + a.cliente_nome}
          key={a.id}
          onPress={() => abrir(a.id)}
          style={[s.card, { borderLeftWidth: 4, borderLeftColor: coresSituacao[a.status].marca }]}
        >
          <View style={s.between}>
            <Text style={[s.label, { color: cor.blue }]}>
              {civil(a.inicio).slice(11)} – {civil(a.fim).slice(11)}
            </Text>
            <Situacao status={a.status} />
          </View>
          <Text style={s.h2}>{a.cliente_nome}</Text>
          <Text style={s.muted}>
            {a.itens
              .map((i) => i.quantidade + " × " + i.nome + " · " + i.descricao)
              .join(", ")}
          </Text>
          <Text style={s.muted}>
            {a.endereco} · Monitores: {a.monitores}
          </Text>
        </Pressable>
      ))}
    </>
  );
}
export function Detalhe({ a, editar, situacao, excluir, voltar, busy, api }) {
  const [pedir, setPedir] = React.useState(false);
  return (
    <>
      <Text style={s.title}>{a.cliente_nome}</Text>
      <View style={s.card}>
        <Situacao status={a.status} />
        <Text style={s.label}>
          Início · {dataBR(civil(a.inicio))} às {civil(a.inicio).slice(11)}
        </Text>
        <Text style={s.label}>
          Término · {dataBR(civil(a.fim))} às {civil(a.fim).slice(11)}
        </Text>
        <Text style={s.text}>{a.endereco}</Text>
        <Text style={s.muted}>
          {a.cliente_telefone}
          {a.cliente_cpf ? " · CPF " + a.cliente_cpf : ""}
        </Text>
        <Text style={s.h2}>Itens da festa</Text>
        {a.itens.map((i) => (
          <Text key={i.variacao_id} style={s.text}>
            {i.quantidade} × {i.nome} · {i.descricao}
          </Text>
        ))}
        <Text style={s.muted}>
          Monitores: {a.monitores} · Origem: {a.origem}
        </Text>
        <Text style={s.text}>
          Total: {reais(a.valor_total_centavos)} · Sinal:{" "}
          {reais(a.sinal_centavos)}
        </Text>
        <Text style={s.muted}>
          {a.pago ? "Pago" : "Em aberto"}
          {a.forma_pagamento ? " · " + a.forma_pagamento : ""}
        </Text>
        {!!a.observacoes && <Text style={s.text}>{a.observacoes}</Text>}
      </View>
      {pedir ? (
        <View style={s.card}>
          <Text style={s.text} accessibilityLiveRegion="polite">
            Excluir definitivamente a festa de {a.cliente_nome} e seus itens?
          </Text>
          <View style={s.row}>
            <Botao
              text="Sim, excluir"
              danger
              disabled={busy}
              onPress={excluir}
            />
            <Botao text="Manter festa" disabled={busy} onPress={() => setPedir(false)} />
          </View>
        </View>
      ) : (
        <View style={s.row}>
          <Botao text="Editar festa" onPress={editar} disabled={busy} />
          {a.status === "pendente" && (
            <>
              <Botao text="Aceitar" primary disabled={busy} onPress={() => situacao("confirmado")} />
              <Botao text="Recusar" disabled={busy} onPress={() => situacao("cancelado")} />
            </>
          )}
          <Botao text="Excluir festa" danger disabled={busy} onPress={() => setPedir(true)} />
        </View>
      )}
      <Mensagens festa={a} />
      {api && <Checklist api={api} festaId={a.id} />}
      <Botao text="Voltar à agenda" onPress={voltar} />
    </>
  );
}
