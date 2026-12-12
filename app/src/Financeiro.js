import React, { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { useConsulta } from "./Operacao";
import { Botao, Campo, Opcoes, Aviso, s, cor } from "./ui";
import { centavos, dataBR, dataISO, diasMes, hoje, reais, trocarMes } from "./tempo";

const entrada = "#13674d",
  saida = "#a52659";
const fmtMes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const nomeMes = (mes) => fmtMes.format(new Date(mes + "-01T12:00Z"));
const categorias = ["Gasolina", "Sabão", "Manutenção", "Monitor", "Outros"];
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

function Origens({ extrato }) {
  const origens = new Map();
  let total = 0;
  for (const item of extrato) {
    if (item.valor <= 0) continue;
    const canal = item.origem === "site" ? "Pedidos do site" : "Festas da agenda";
    origens.set(canal, (origens.get(canal) || 0) + item.valor);
    total += item.valor;
  }
  return (
    <View style={s.card}>
      <Text style={s.h2}>De onde entrou</Text>
      {total === 0 && <Text style={s.muted}>Sem entradas neste mês.</Text>}
      {[...origens]
        .sort((a, b) => b[1] - a[1])
        .map(([nome, valor]) => (
          <View key={nome} style={{ gap: 5 }}>
            <View style={s.between}>
              <Text style={s.text}>{nome}</Text>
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

function Extrato({ dias, filtro, limpar }) {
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
              <Text style={s.muted}>
                {[
                  i.categoria,
                  i.festa_id && "Festa #" + i.festa_id,
                  i.origem && (i.origem === "site" ? "Pedido do site" : "Agenda"),
                  i.forma,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function Lancar({ api, movimento, aoSalvar, cancelar }) {
  const [data, setData] = useState(() => (movimento ? "" : dataBR(hoje())));
  const [valor, setValor] = useState(""),
    [descricao, setDescricao] = useState("");
  const [categoria, setCategoria] = useState(categorias[0]),
    [chave] = useState(randomUUID);
  const [erro, setErro] = useState(""),
    [busy, setBusy] = useState(false),
    enviando = useRef(false);
  async function salvar() {
    if (enviando.current) return;
    enviando.current = true;
    setBusy(true);
    setErro("");
    try {
      const dia = dataISO(data);
      if (movimento) {
        await api("/api/financeiro/movimentos/" + movimento.id + "/data", {
          method: "PUT",
          data: { data: dia },
        });
      } else {
        const quantia = centavos(valor);
        if (!quantia || !descricao.trim()) throw Error("Informe a descrição e um valor maior que zero.");
        await api("/api/financeiro/despesas", {
          method: "POST",
          data: {
            chave_criacao: chave,
            descricao: descricao.trim(),
            data: dia,
            categoria,
            valor_centavos: quantia,
          },
        });
      }
      aoSalvar(dia);
    } catch (e) {
      setErro(e.message);
    } finally {
      enviando.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={s.card}>
      <Text style={s.h2}>
        {movimento ? movimento.categoria + " · " + movimento.descricao : "Nova despesa"}
      </Text>
      {movimento && (
        <Text style={s.text}>
          Festa #{movimento.festa_id} · {reais(movimento.valor)}
        </Text>
      )}
      <Campo label="Data do lançamento" value={data} set={setData} placeholder="DD/MM/AAAA" />
      {!movimento && (
        <>
          <Campo label="Descrição da despesa" value={descricao} set={setDescricao} />
          <Campo label="Valor da despesa (R$)" value={valor} set={setValor} keyboardType="decimal-pad" />
          <Opcoes
            label="Categoria"
            lista={categorias.map((c) => [c, c])}
            value={categoria}
            set={setCategoria}
          />
        </>
      )}
      <Aviso text={erro} />
      <View style={s.row}>
        <Botao primary text="Salvar lançamento" disabled={busy} onPress={salvar} />
        <Botao text="Cancelar" disabled={busy} onPress={cancelar} />
      </View>
    </View>
  );
}

export default function Financeiro({ api, mesInicial, ciclo }) {
  const [mes, setMes] = useState(mesInicial),
    [filtro, setFiltro] = useState(null);
  const [form, setForm] = useState(null);
  const { dados, erro, recarregar } = useConsulta(api, "/api/financeiro?mes=" + mes, ciclo);
  function mudarMes(novo) {
    setMes(novo);
    setFiltro(null);
  }
  if (form)
    return (
      <Lancar
        api={api}
        movimento={form.movimento}
        cancelar={() => setForm(null)}
        aoSalvar={(dia) => {
          setForm(null);
          mudarMes(dia.slice(0, 7));
          setFiltro(dia);
          recarregar();
        }}
      />
    );
  const dias = dados ? agruparPorDia(mes, dados.extrato) : [];
  const periodo = dados?.historico.find((m) => m.mes === mes);
  return (
    <>
      <View style={s.between}>
        <Text style={s.title}>Financeiro</Text>
        <Botao text="+ Despesa" onPress={() => setForm({})} />
      </View>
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
          <GraficoDiario dias={dias} selecionado={filtro} selecionar={setFiltro} />
          <Extrato dias={dias} filtro={filtro} limpar={() => setFiltro(null)} />
          <Origens extrato={dados.extrato} />
          <Historico meses={dados.historico} selecionar={mudarMes} />
          <View style={s.card}>
            <Text style={s.h2}>Festas confirmadas do mês</Text>
            <Text style={s.text}>Contratado · {reais(dados.previsto.contratado)}</Text>
            <Text style={s.text}>A receber · {reais(dados.previsto.a_receber)}</Text>
            {!!dados.previsto.sem_preco && (
              <Text style={s.muted}>Festas com preço a combinar: {dados.previsto.sem_preco}</Text>
            )}
          </View>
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
                  onPress={() => setForm({ movimento: i })}
                />
              ))}
            </View>
          )}
        </>
      )}
    </>
  );
}
