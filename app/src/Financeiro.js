import React, { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Lancamento from "./Lancamento";
import { useConsulta } from "./Operacao";
import { Botao, Aviso, s, cor } from "./ui";
import { dataBR, diasMes, hoje, reais, trocarMes } from "./tempo";

const entrada = "#13674d",
  saida = "#a52659";
const fmtMes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const nomeMes = (mes) => fmtMes.format(new Date(mes + "-01T12:00Z"));
const css = StyleSheet.create({
  saldo: { backgroundColor: "#18365a", borderRadius: 18, padding: 18, gap: 5 },
  saldoValor: { color: "white", fontSize: 34, fontWeight: "800", fontVariant: ["tabular-nums"] },
  dupla: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  indicador: { flexGrow: 1, flexBasis: 120, borderRadius: 14, padding: 12, gap: 4 },
  valor: { fontSize: 20, fontWeight: "700", fontVariant: ["tabular-nums"] },
  par: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 3 },
  traco: { height: 6, borderRadius: 3, backgroundColor: "#e9eef4", overflow: "hidden" },
  lancamento: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: cor.border,
    paddingVertical: 7,
    gap: 3,
  },
});

function agruparPorDia(mes, extrato) {
  const dias = new Map(diasMes(mes).map((data) => [data, { data, entradas: 0, saidas: 0, itens: [] }]));
  for (const item of extrato) {
    const dia = dias.get(item.data);
    dia.itens.push(item);
    if (item.valor > 0) dia.entradas += item.valor;
    else dia.saidas -= item.valor;
  }
  return [...dias.values()];
}

function GraficoDiario({ dias, selecionado, selecionar }) {
  const max = Math.max(1, ...dias.map((d) => Math.max(d.entradas, d.saidas)));
  return (
    <View style={s.card}>
      <Text style={s.h2}>Caixa por dia</Text>
      <Text style={s.muted}>Deslize pelos dias e toque para ver os lançamentos.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ paddingBottom: 6 }}>
        {dias.map((d) => (
          <Pressable
            key={d.data}
            accessibilityRole="button"
            accessibilityLabel={
              dataBR(d.data) + ", entradas " + reais(d.entradas) + ", saídas " + reais(d.saidas)
            }
            accessibilityState={{ selected: selecionado === d.data }}
            onPress={() => selecionar(d.data)}
            style={{
              width: 44,
              justifyContent: "flex-end",
              alignItems: "center",
              paddingBottom: 2,
              backgroundColor: selecionado === d.data ? "#e2eaf6" : "transparent",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "flex-end", height: 85, width: 24, gap: 2 }}>
              <View
                style={{
                  flex: 1,
                  backgroundColor: entrada,
                  height: d.entradas ? Math.max(2, (85 * d.entradas) / max) : 0,
                }}
              />
              <View
                style={{
                  flex: 1,
                  backgroundColor: saida,
                  height: d.saidas ? Math.max(2, (85 * d.saidas) / max) : 0,
                }}
              />
            </View>
            <Text style={s.muted}>{d.data.slice(8)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={s.row}>
        <Text style={{ color: entrada }}>■ Entradas</Text>
        <Text style={{ color: saida }}>■ Saídas</Text>
      </View>
    </View>
  );
}

function Historico({ meses, selecionar }) {
  const max = Math.max(1, ...meses.map((m) => Math.max(m.entradas, m.saidas)));
  return (
    <View style={s.card}>
      <Text style={s.h2}>Últimos seis meses</Text>
      {meses.map((m) => (
        <Pressable
          key={m.mes}
          accessibilityRole="button"
          accessibilityLabel={
            nomeMes(m.mes) + ", entradas " + reais(m.entradas) + ", saídas " + reais(m.saidas)
          }
          onPress={() => selecionar(m.mes)}
          style={css.par}
        >
          <Text style={[s.label, { minWidth: 49 }]}>
            {m.mes.slice(5)}/{m.mes.slice(2, 4)}
          </Text>
          <View style={{ flex: 1, gap: 4 }}>
            {[
              [m.entradas, entrada],
              [m.saidas, saida],
            ].map(([valor, color]) => (
              <View key={color} style={css.traco}>
                <View style={{ width: (100 * valor) / max + "%", height: 6, backgroundColor: color }} />
              </View>
            ))}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ color: entrada }}>+ {reais(m.entradas)}</Text>
            <Text style={{ color: saida }}>− {reais(m.saidas)}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

function identificarFesta(item) {
  const data = item.data_festa ? " · " + dataBR(item.data_festa) : "";
  return "Festa #" + item.festa_id + data;
}

function EntradasPorFesta({ extrato }) {
  const festas = new Map();
  let total = 0;
  for (const item of extrato) {
    if (item.valor <= 0) continue;
    // O sinal e a quitação podem cair no mesmo mês. O nome pode se repetir.
    const id = item.festa_id;
    if (!festas.has(id)) festas.set(id, { item, valor: 0 });
    festas.get(id).valor += item.valor;
    total += item.valor;
  }
  return (
    <View style={s.card}>
      <Text style={s.h2}>Entradas por festa</Text>
      {total === 0 && <Text style={s.muted}>Sem entradas neste mês.</Text>}
      {[...festas.values()]
        .sort((a, b) => b.valor - a.valor)
        .map(({ item, valor }) => (
          <View key={item.festa_id} style={{ gap: 5 }}>
            <View style={s.between}>
              <Text style={[s.text, { flex: 1 }]}>{item.cliente_festa || item.descricao} · {identificarFesta(item)}</Text>
              <Text style={s.label}>{reais(valor)}</Text>
            </View>
            <View style={css.traco}>
              <View style={{ width: (100 * valor) / total + "%", height: 6, backgroundColor: entrada }} />
            </View>
          </View>
        ))}
    </View>
  );
}

function Extrato({ dias, filtro, limpar, selecionarDespesa }) {
  const lista = filtro
    ? dias.filter((d) => d.data === filtro)
    : dias.filter((d) => d.itens.length).reverse();
  return (
    <View style={s.card}>
      <View style={s.between}>
        <Text style={s.h2}>Extrato</Text>
        {filtro && <Botao text="Ver mês inteiro" onPress={limpar} />}
      </View>
      {!lista.length && <Text style={s.muted}>Sem lançamentos neste mês.</Text>}
      {lista.map((d) => (
        <View key={d.data} style={{ gap: 5 }}>
          <Text style={s.label}>{dataBR(d.data)}</Text>
          <Text style={s.muted}>
            Entrou {reais(d.entradas)} · Saiu {reais(d.saidas)}
          </Text>
          {!d.itens.length && <Text style={s.muted}>Sem lançamentos neste dia.</Text>}
          {d.itens.map((i) => (
            <View key={i.chave} style={css.lancamento}>
              <View style={s.between}>
                <Text style={[s.label, { flex: 1 }]}>{i.descricao}</Text>
                <Text style={{ fontWeight: "700", color: i.valor > 0 ? entrada : saida }}>
                  {i.valor > 0 ? "+ " : "− "}
                  {reais(Math.abs(i.valor))}
                </Text>
              </View>
              {(i.festa_id || i.descricao !== i.categoria) && <Text style={s.muted}>
                {[
                  i.categoria,
                  i.festa_id && identificarFesta(i),
                  i.forma,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>}
              {!!i.despesa_id && <View style={s.row}>
                <Botao text="Editar" accessibilityLabel={"Editar despesa " + i.descricao}
                  onPress={() => selecionarDespesa(i, "editar")} />
                <Botao text="Excluir" danger accessibilityLabel={"Excluir despesa " + i.descricao}
                  onPress={() => selecionarDespesa(i, "excluir")} />
              </View>}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function ConfirmarExclusao({ despesa, api, aoExcluir, cancelar }) {
  const [ocupado, setOcupado] = useState(false), [erro, setErro] = useState("");
  const enviando = useRef(false);
  async function confirmar() {
    if (enviando.current) return;
    enviando.current = true;
    setOcupado(true);
    setErro("");
    try {
      await api("/api/financeiro/despesas/" + despesa.despesa_id, {
        method: "DELETE", data: { versao: despesa.versao },
      });
      aoExcluir(despesa.data);
    } catch (e) { setErro(e.message); }
    finally { enviando.current = false; setOcupado(false); }
  }
  return <View style={s.card}>
    <Text style={s.h2}>Excluir esta despesa?</Text>
    <Text style={s.text}>{despesa.descricao} · {reais(-despesa.valor)} · {dataBR(despesa.data)}</Text>
    <Aviso text={erro} />
    <View style={s.row}>
      <Botao text="Manter despesa" disabled={ocupado} onPress={cancelar} />
      <Botao text="Sim, excluir despesa" danger disabled={ocupado} onPress={confirmar} />
    </View>
  </View>;
}

export default function Financeiro({ api, diaInicial, ciclo }) {
  const [mes, setMes] = useState(diaInicial.slice(0, 7)),
    [filtro, setFiltro] = useState(null);
  const [selecao, setSelecao] = useState(null);
  const { dados, erro, recarregar } = useConsulta(api, "/api/financeiro?mes=" + mes, ciclo);
  function mudarMes(novo) {
    setMes(novo);
    setFiltro(null);
  }
  function aposSalvar(dia) {
    setSelecao(null);
    setMes(dia.slice(0, 7));
    setFiltro(dia);
    recarregar();
  }
  function cancelar() {
    setSelecao(null);
    recarregar();
  }
  if (selecao) {
    const { item, acao } = selecao;
    if (acao === "excluir") return <ConfirmarExclusao despesa={item} api={api} aoExcluir={aposSalvar} cancelar={cancelar} />;
    return <Lancamento key={item.chave ?? item.id} api={api} diaInicial={item.data}
      movimento={acao === "datar" ? item : null} despesa={acao === "editar" ? item : null}
      cancelar={cancelar} aoSalvar={aposSalvar} />;
  }
  const diaDaDespesa = filtro || [diaInicial, hoje()].find((d) => d.startsWith(mes)) || mes + "-01";
  const dias = dados ? agruparPorDia(mes, dados.extrato) : [];
  const periodo = dados?.historico.find((m) => m.mes === mes);
  return (
    <>
      <Text style={s.title}>Financeiro</Text>
      <View style={s.between}>
        <Botao text="‹" accessibilityLabel="Mês anterior" onPress={() => mudarMes(trocarMes(mes, -1))} />
        <Text style={[s.label, { flex: 1, textAlign: "center" }]}>{nomeMes(mes)}</Text>
        <Botao text="›" accessibilityLabel="Próximo mês" onPress={() => mudarMes(trocarMes(mes, 1))} />
      </View>
      {erro && (
        <>
          <Aviso text={erro} />
          <Botao text="Recarregar financeiro" onPress={recarregar} />
        </>
      )}
      {!dados && !erro && <Text style={s.muted}>Carregando financeiro…</Text>}
      {periodo && (
        <>
          <View style={css.saldo}>
            <Text style={{ color: "white" }}>Saldo do mês</Text>
            <Text style={css.saldoValor}>{reais(periodo.entradas - periodo.saidas)}</Text>
          </View>
          <View style={css.dupla}>
            {[
              ["Entradas", periodo.entradas, entrada, "#dff3e9"],
              ["Saídas", periodo.saidas, saida, "#fce6ee"],
            ].map(([titulo, valor, color, fundo]) => (
              <View key={titulo} style={[css.indicador, { backgroundColor: fundo }]}>
                <Text style={{ color }}>{titulo}</Text>
                <Text style={[css.valor, { color }]}>{reais(valor)}</Text>
              </View>
            ))}
          </View>
          <View style={s.card}>
            <Text style={s.h2}>Festas do mês · {dados.previsto.festas_no_mes ?? "—"}</Text>
            <Text style={s.label}>Confirmadas · {dados.previsto.festas_confirmadas ?? "—"}</Text>
            <Text style={s.muted}>Pedidos pendentes · {dados.previsto.pedidos_pendentes ?? "—"}</Text>
            <Text style={s.text}>Contratado nas confirmadas · {reais(dados.previsto.contratado)}</Text>
            <Text style={s.text}>A receber · {reais(dados.previsto.a_receber)}</Text>
            {!!dados.previsto.sem_preco && (
              <Text style={s.muted}>Festas com preço a combinar: {dados.previsto.sem_preco}</Text>
            )}
          </View>
        </>
      )}
      <Lancamento api={api} diaInicial={diaDaDespesa} aoSalvar={aposSalvar} />
      {periodo && (
        <>
          <GraficoDiario dias={dias} selecionado={filtro} selecionar={setFiltro} />
          <EntradasPorFesta extrato={dados.extrato} />
          <Extrato dias={dias} filtro={filtro} limpar={() => setFiltro(null)} selecionarDespesa={(item, acao) => setSelecao({ item, acao })} />
          <Historico meses={dados.historico} selecionar={mudarMes} />
          {!!dados.sem_data.length && (
            <View style={s.card}>
              <Text style={s.h2}>Lançamentos sem data</Text>
              <Text style={s.muted}>
                Informe o dia em que o dinheiro foi movimentado para incluí-lo no mês correto.
              </Text>
              {dados.sem_data.map((i) => (
                <Botao
                  key={i.id}
                  text={
                    i.descricao + " · Festa #" + i.festa_id + " · " + i.categoria + " · " + reais(i.valor)
                  }
                  onPress={() => setSelecao({ item: i, acao: "datar" })}
                />
              ))}
            </View>
          )}
        </>
      )}
    </>
  );
}
