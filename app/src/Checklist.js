import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Aviso, Botao, Campo, s } from "./ui";

// Ao reabrir uma festa, a leitura deve acontecer depois das gravações que já saíram deste aparelho.
// A chave da sessão impede que gravações de outro login interfiram na leitura.
const gravacoes = new WeakMap();
function acompanhar(api, base, trabalho) {
  if (!gravacoes.has(api)) gravacoes.set(api, new Set());
  const lista = gravacoes.get(api);
  const gravacao = { base, trabalho };
  lista.add(gravacao);
  const remover = () => lista.delete(gravacao);
  trabalho.then(remover, remover);
}

function Tarefas({ api, base }) {
  const [tarefas, setTarefas] = useState(null),
    [erroCarga, setErroCarga] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const [nova, setNova] = useState(""),
    [erroNova, setErroNova] = useState("");
  const [adicionando, setAdicionando] = useState(false);
  const adicao = useRef(false),
    emEnvio = useRef(new Map());

  useEffect(() => {
    let ativa = true;
    async function carregar() {
      setErroCarga("");
      const anteriores = [...(gravacoes.get(api) || [])].filter((g) => g.base === base);
      await Promise.allSettled(anteriores.map((g) => g.trabalho));
      if (!ativa) return;
      try {
        const lista = await api(base);
        if (ativa) setTarefas(lista);
      } catch (erro) {
        if (ativa) setErroCarga(erro.message);
      }
    }
    carregar();
    return () => {
      ativa = false;
    };
  }, [api, base, tentativa]);

  function mostrar(chave, alteracoes) {
    setTarefas((lista) => lista?.map((t) => (t.chave === chave ? { ...t, ...alteracoes } : t)));
  }
  async function enviar(tarefa, envio) {
    // Só os toques na mesma tarefa esperam uns pelos outros. O último toque prevalece.
    while (true) {
      const feito = envio.desejado;
      try {
        await api(base + "/" + tarefa.chave, { method: "PUT", data: { feito } });
        envio.confirmado = feito;
      } catch (erro) {
        if (envio.desejado !== feito) continue;
        mostrar(tarefa.chave, {
          feito: envio.confirmado,
          salvando: false,
          erro: erro.message || "Falha na conexão.",
          repetir: feito,
          conflito: erro.status === 409,
        });
        break;
      }
      if (envio.desejado === feito) {
        mostrar(tarefa.chave, { feito, salvando: false });
        break;
      }
    }
    emEnvio.current.delete(tarefa.chave);
  }
  function marcar(tarefa, repetir) {
    const atual = emEnvio.current.get(tarefa.chave);
    const desejado = repetir ?? !(atual?.desejado ?? tarefa.feito);
    mostrar(tarefa.chave, { feito: desejado, salvando: true, erro: "", conflito: false });
    if (atual) {
      atual.desejado = desejado;
      return;
    }
    const envio = { desejado, confirmado: tarefa.feito };
    emEnvio.current.set(tarefa.chave, envio);
    acompanhar(api, base, enviar(tarefa, envio));
  }

  async function adicionar(descricao) {
    setAdicionando(true);
    setErroNova("");
    try {
      const resposta = await api(base, { method: "POST", data: { descricao } });
      // O POST devolve a lista inteira. Misturar somente as novas linhas preserva os toques em andamento.
      setTarefas((lista) => {
        if (!lista) return lista;
        const existentes = new Set(lista.map((t) => t.chave));
        return [...lista, ...resposta.filter((t) => !existentes.has(t.chave))];
      });
      setNova((valor) => (valor.trim() === descricao ? "" : valor));
    } catch (erro) {
      setErroNova(erro.message);
    } finally {
      adicao.current = false;
      setAdicionando(false);
    }
  }
  function incluir() {
    if (adicao.current || !nova.trim()) return;
    adicao.current = true;
    acompanhar(api, base, adicionar(nova.trim()));
  }
  function recarregar() {
    setTarefas(null);
    setTentativa((n) => n + 1);
  }
  return (
    <View style={s.card}>
      <Text style={s.h2}>Checklist da festa</Text>
      <Aviso text={erroCarga} />
      {erroCarga ? (
        <Botao text="Recarregar checklist" onPress={recarregar} />
      ) : (
        !tarefas && <Text style={s.muted}>Carregando checklist…</Text>
      )}
      {tarefas && (
        <>
          <Text style={s.muted}>
            {tarefas.filter((t) => t.feito).length} de {tarefas.length} prontos
          </Text>
          {tarefas.map((t) => (
            <View key={t.chave}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={t.descricao}
                accessibilityState={{ checked: t.feito, busy: !!t.salvando }}
                onPress={() => marcar(t)}
                style={{ flexDirection: "row", alignItems: "center", minHeight: 44, gap: 10 }}
              >
                <Text style={{ color: t.feito ? "#16724f" : "#45536b", fontSize: 24 }}>
                  {t.feito ? "☑" : "☐"}
                </Text>
                <Text style={[s.text, { flex: 1 }]}>{t.descricao}</Text>
                {t.salvando && <Text style={s.muted}>Salvando…</Text>}
              </Pressable>
              {!!t.erro && (
                <>
                  <Aviso text={"Não foi possível confirmar. " + t.erro} />
                  {t.conflito ? (
                    <Botao text="Atualizar tarefas" onPress={recarregar} />
                  ) : (
                    <Botao
                      text="Tentar novamente"
                      accessibilityLabel={"Tentar salvar " + t.descricao}
                      onPress={() => marcar(t, t.repetir)}
                    />
                  )}
                </>
              )}
            </View>
          ))}
          <Campo label="Outra tarefa" value={nova} set={setNova} />
          <Aviso text={erroNova} />
          <Botao text="Adicionar ao checklist" disabled={adicionando || !nova.trim()} onPress={incluir} />
        </>
      )}
    </View>
  );
}

export function Checklist({ api, festaId }) {
  return <Tarefas key={festaId} api={api} base={"/api/agendamentos/" + festaId + "/checklist"} />;
}
