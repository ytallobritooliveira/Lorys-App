import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
  ActivityIndicator,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Agenda, Detalhe } from "./src/Agenda";
import FormFesta from "./src/FormFesta";
import FormEstoque from "./src/FormEstoque";
import Pendentes from "./src/Pendentes";
import { Botao, Campo, Aviso, cor, s } from "./src/ui";
import { hoje, civil } from "./src/tempo";
import { requisitar } from "./src/api";
import * as sessao from "./src/sessao";

function Login({ entrar }) {
  const [email, setEmail] = useState(""),
    [senha, setSenha] = useState(""),
    [erro, setErro] = useState(""),
    [busy, setBusy] = useState(false);
  async function enviar() {
    if (busy) return;
    setBusy(true);
    setErro("");
    try {
      const r = await requisitar("/login", {
        method: "POST",
        data: { email, senha },
      });
      await entrar(r.token);
    } catch (e) {
      setErro(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={[s.body, { maxWidth: 440, paddingTop: 52 }]}>
      <Image
        source={require("./assets/castelo.png")}
        style={{ width: 80, height: 80 }}
      />
      <Text style={{ fontWeight: "900", fontSize: 22, color: cor.pink }}>
        Lory’s Brinquedos
      </Text>
      <Text style={s.title}>Entrar na agenda</Text>
      <View style={s.card}>
        <Campo
          label="E-mail"
          value={email}
          set={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Campo
          label="Senha"
          value={senha}
          set={setSenha}
          secureTextEntry
          autoCapitalize="none"
        />
        <Aviso text={erro} />
        <Botao
          text={busy ? "Entrando…" : "Entrar"}
          primary
          onPress={enviar}
          disabled={busy}
        />
      </View>
    </View>
  );
}
function Gestao() {
  const [token, setToken] = useState(undefined),
    [dia, setDia] = useState(hoje),
    [rota, setRota] = useState({ nome: "agenda" });
  const [estoque, setEstoque] = useState([]),
    [festas, setFestas] = useState([]),
    [erro, setErro] = useState(""),
    [busy, setBusy] = useState(false);
  const [pendentes, setPendentes] = useState(null);
  const [retornoPedido, setRetornoPedido] = useState("");
  const [busca, setBusca] = useState(""),
    [carga, setCarga] = useState(false),
    [ciclo, setCiclo] = useState(0);
  const scroll = useRef(null),
    bloqueio = useRef(false),
    geracao = useRef(0);
  const mes = dia.slice(0, 7);
  const emPendentes = rota.nome === "pendentes";
  function ir(nome, registro) {
    setErro("");
    setRetornoPedido("");
    setRota({ nome, registro });
  }
  function atualizar() {
    setCiclo((n) => n + 1);
  }
  const sair = useCallback(async () => {
    geracao.current++;
    setToken(null);
    setRota({ nome: "agenda" });
    setEstoque([]);
    setFestas([]);
    setPendentes(null);
    setRetornoPedido("");
    setErro("");
    setBusca("");
    await sessao.apagar();
  }, []);
  const api = useCallback(
    async (caminho, opcoes = {}) => {
      try {
        return await requisitar(caminho, { ...opcoes, token });
      } catch (e) {
        if (e.status === 401) await sair();
        throw e;
      }
    },
    [token, sair],
  );
  useEffect(() => {
    sessao
      .ler()
      .then((t) => setToken(t || null))
      .catch(() => setToken(null));
  }, []);
  useEffect(() => {
    if (!token) return;
    const seq = ++geracao.current;
    setCarga(true);
    setErro("");
    async function carregar() {
      if (emPendentes) {
        const pedidos = await api("/api/pendentes");
        if (seq === geracao.current) setPendentes(pedidos);
        return;
      }
      const [e, f] = await Promise.all([api("/api/estoque"), api("/api/agendamentos?mes=" + mes)]);
      if (seq === geracao.current) {
        setEstoque(e);
        setFestas(f);
      }
    }
    carregar()
      .catch((e) => {
        if (seq === geracao.current) setErro(e.message);
      })
      .finally(() => {
        if (seq === geracao.current) setCarga(false);
      });
    return () => {
      geracao.current++;
    };
  }, [token, mes, ciclo, api, emPendentes]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") atualizar();
    });
    return () => sub.remove();
  }, []);
  function voltar() {
    if (rota.nome === "formEstoque") ir("estoque");
    else if (rota.nome === "formFesta" && rota.registro)
      ir("detalhe", rota.registro);
    else ir("agenda");
  }
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (rota.nome === "agenda" || !token) return false;
      voltar();
      return true;
    });
    return () => sub.remove();
  }, [rota.nome, token]);
  async function salvarFesta(p) {
    const a = rota.registro;
    const nova = await api("/api/agendamentos" + (a ? "/" + a.id : ""), {
      method: a ? "PUT" : "POST",
      data: p,
    });
    setDia(civil(nova.inicio).slice(0, 10));
    ir("detalhe", nova);
    atualizar();
  }
  async function salvarItem(p) {
    const v = rota.registro;
    const item = await api("/api/estoque" + (v ? "/" + v.id : ""), {
      method: v ? "PUT" : "POST",
      data: p,
    });
    setEstoque((old) => [...old.filter((e) => e.id !== item.id), item]);
    ir("estoque");
    atualizar();
  }
  async function acao(status, a = rota.registro) {
    if (bloqueio.current) return;
    bloqueio.current = true;
    setBusy(true);
    setErro("");
    setRetornoPedido("");
    try {
      const path = "/api/agendamentos/" + a.id;
      if (status) {
        const nova = await api(path + "/status", {
          method: "PATCH",
          data: { status, versao: a.versao },
        });
        if (emPendentes) {
          // Só retiramos a festa depois que o servidor confirmou a decisão.
          geracao.current++;
          setPendentes((atuais) => atuais?.filter((p) => p.id !== a.id) ?? null);
          const decisao = nova.status === "confirmado" ? "aceito" : "recusado";
          setRetornoPedido("Pedido de " + a.cliente_nome + " " + decisao + ".");
        } else {
          ir("detalhe", nova);
        }
      } else {
        await api(path, { method: "DELETE", data: { versao: a.versao } });
        ir("agenda");
      }
      atualizar();
    } catch (e) {
      setErro(e.message);
    } finally {
      setBusy(false);
      bloqueio.current = false;
    }
  }
  async function abrir(id) {
    try {
      const a = await api("/api/agendamentos/" + id);
      ir("detalhe", a);
    } catch (e) {
      setErro(e.message);
    }
  }
  if (token === undefined)
    return <ActivityIndicator accessibilityLabel="Abrindo sessão" />;
  if (!token)
    return (
      <ScrollView keyboardShouldPersistTaps="handled">
        <Login
          entrar={async (t) => {
            await sessao.guardar(t);
            setToken(t);
          }}
        />
      </ScrollView>
    );
  const edita = rota.nome.startsWith("form");
  return (
    <>
      <View
        style={[
          s.between,
          {
            backgroundColor: "#fff",
            paddingHorizontal: 16,
            paddingVertical: 8,
          },
        ]}
      >
        <View style={s.row}>
          <Image
            source={require("./assets/castelo.png")}
            style={{ width: 34, height: 34 }}
          />
          <Text style={{ fontSize: 20, fontWeight: "900", color: cor.pink }}>
            Lory’s <Text style={{ color: cor.blue }}>Gestão</Text>
          </Text>
        </View>
        <Botao text="Sair" onPress={sair} />
      </View>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.body}
      >
        <Aviso text={erro} />
        {!!erro && !edita && !emPendentes && (
          <Botao
            text="Recarregar"
            onPress={() => {
              if (rota.nome === "detalhe") abrir(rota.registro.id);
              atualizar();
            }}
          />
        )}
        {carga && !edita && (
          <Text style={s.muted} accessibilityLiveRegion="polite">
            {emPendentes ? "Carregando pedidos pendentes…" : "Atualizando agenda e estoque…"}
          </Text>
        )}
        {rota.nome === "agenda" && (
          <Agenda
            dia={dia}
            setDia={setDia}
            festas={festas}
            nova={() => ir("formFesta")}
            abrir={abrir}
          />
        )}
        {emPendentes && (
          <Pendentes api={api} pedidos={pendentes} ocupado={busy || carga} recarregar={atualizar}
            decidir={acao} retorno={retornoPedido} />
        )}
        {rota.nome === "estoque" && (
          <>
            <View style={s.between}>
              <Text style={s.title}>Estoque</Text>
              <Botao
                text="+ Variação"
                primary
                onPress={() => ir("formEstoque")}
              />
            </View>
            <Campo label="Buscar no estoque" value={busca} set={setBusca} />
            {estoque.length === 0 && (
              <Text style={s.muted}>
                Cadastre a primeira variação para criar festas.
              </Text>
            )}
            {estoque
              .filter((v) =>
                (v.nome + " " + v.descricao)
                  .toLowerCase()
                  .includes(busca.toLowerCase()),
              )
              .map((v) => (
                <View key={v.id} style={s.card}>
                  <Text style={s.h2}>
                    {v.nome} · {v.descricao}
                  </Text>
                  <Text style={s.muted}>
                    {v.ativa ? "Ativa" : "Arquivada"} ·{" "}
                    {
                      {
                        inflavel: "Inflável",
                        barraca: "Barraca",
                        outro: "Outro",
                      }[v.categoria]
                    }
                  </Text>
                  <Text style={s.text}>
                    {v.qtd_total} no total · {v.qtd_manutencao} em manutenção
                  </Text>
                  <Text style={s.muted}>
                    {v.qtd_total - v.qtd_manutencao} em operação ·{" "}
                    {v.precisa_monitor
                      ? "Precisa de monitor"
                      : "Monitor opcional"}
                  </Text>
                  <Botao
                    text="Ajustar estoque"
                    onPress={() => ir("formEstoque", v)}
                  />
                </View>
              ))}
          </>
        )}
        {rota.nome === "detalhe" && (
          <Detalhe
            key={rota.registro.id}
            a={rota.registro}
            editar={() => ir("formFesta", rota.registro)}
            situacao={acao}
            excluir={() => acao(null)}
            voltar={() => ir("agenda")}
            busy={busy}
          />
        )}
        {rota.nome === "formFesta" && (
          <FormFesta
            festa={rota.registro}
            dia={dia}
            estoque={estoque}
            salvar={salvarFesta}
            voltar={voltar}
          />
        )}
        {rota.nome === "formEstoque" && (
          <FormEstoque
            item={rota.registro}
            salvar={salvarItem}
            voltar={voltar}
          />
        )}
      </ScrollView>
      {!edita && (
        <View style={s.nav}>
          <Botao
            text="Agenda"
            primary={rota.nome !== "estoque" && !emPendentes}
            style={{ flex: 1 }}
            onPress={() => {
              ir("agenda");
              atualizar();
            }}
          />
          <Botao
            text="Pendentes"
            primary={emPendentes}
            style={{ flex: 1 }}
            onPress={() => {
              setPendentes(null);
              ir("pendentes");
              atualizar();
            }}
          />
          <Botao
            text="Estoque"
            primary={rota.nome === "estoque"}
            style={{ flex: 1 }}
            onPress={() => {
              ir("estoque");
              atualizar();
            }}
          />
        </View>
      )}
    </>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.page}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Gestao />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
