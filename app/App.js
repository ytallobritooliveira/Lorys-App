import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  ActivityIndicator,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Roteiro } from "./src/Operacao";
import { Agenda, Detalhe } from "./src/Agenda";
import Financeiro from "./src/Financeiro";
import Lancamento from "./src/Lancamento";
import FormFesta from "./src/FormFesta";
import FormEstoque from "./src/FormEstoque";
import Pendentes from "./src/Pendentes";
import { Botao, Campo, Aviso, cor, s } from "./src/ui";
import { hoje, civil } from "./src/tempo";
import { requisitar } from "./src/api";
import { abrirAcesso, guardarLogin } from "./src/acesso";
import { observarAberturaDaNotificacao } from "./src/toqueNoAviso";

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
        data: { email, senha, lembrar: Platform.OS !== "web" },
      });
      entrar(await guardarLogin(r));
    } catch (e) {
      setErro(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={[s.body, { maxWidth: 440, paddingTop: 36 }]}>
      <Image
        source={require("./assets/logo-lorys.png")}
        accessibilityLabel="Lory’s Brinquedos"
        style={{ width: 156, height: 144, alignSelf: "center" }}
      />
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
  const [acesso, setAcesso] = useState(undefined),
    [dia, setDia] = useState(hoje),
    [rota, setRota] = useState({ nome: "agenda" });
  const [estoque, setEstoque] = useState([]),
    [festas, setFestas] = useState([]),
    [erro, setErro] = useState(""),
    [busy, setBusy] = useState(false);
  const [pendentes, setPendentes] = useState(null);
  const [falhaPendentes, setFalhaPendentes] = useState("");
  const [retornoPedido, setRetornoPedido] = useState("");
  const [busca, setBusca] = useState(""),
    [carga, setCarga] = useState(false),
    [ciclo, setCiclo] = useState(0);
  const scroll = useRef(null),
    bloqueio = useRef(false),
    geracao = useRef(0);
  const mes = dia.slice(0, 7);
  const emPendentes = rota.nome === "pendentes";
  const emFinanceiro = rota.nome === "financeiro";
  function ir(nome, registro) {
    setErro("");
    setRetornoPedido("");
    setRota({ nome, registro });
  }
  const atualizar = useCallback(() => setCiclo((n) => n + 1), []);
  const abrirPendentes = useCallback(() => {
    setErro("");
    setRetornoPedido("");
    setPendentes(null);
    setFalhaPendentes("");
    setRota({ nome: "pendentes" });
    setCiclo((n) => n + 1);
  }, []);
  useEffect(() => observarAberturaDaNotificacao(abrirPendentes, atualizar), [abrirPendentes, atualizar]);
  const sair = useCallback(async (sessaoVencida = false) => {
    if (!acesso.ativo()) return;
    geracao.current++;
    try {
      await acesso.encerrar();
    } catch {
      setErro("Não foi possível apagar a sessão deste aparelho. Tente sair novamente.");
      return;
    }
    setAcesso(null);
    setRota((atual) => sessaoVencida && atual.nome === "pendentes" ? atual : { nome: "agenda" });
    setEstoque([]);
    setFestas([]);
    setPendentes(null);
    setRetornoPedido("");
    setErro("");
    setBusca("");
  }, [acesso]);
  const api = useCallback(
    async (caminho, opcoes = {}) => {
      try {
        return await acesso.enviar(caminho, opcoes);
      } catch (e) {
        if (e.status === 401 && acesso.ativo()) await sair(true);
        throw e;
      }
    },
    [acesso, sair],
  );
  useEffect(() => {
    abrirAcesso().then(setAcesso).catch(() => setAcesso(null));
  }, []);
  useEffect(() => {
    if (!acesso || emFinanceiro) return;
    const seq = ++geracao.current;
    let temporizador;
    setCarga(true);
    setErro("");
    async function carregar() {
      if (emPendentes) {
        const pedidos = await api("/api/pendentes");
        if (seq === geracao.current) {
          setPendentes(pedidos);
          setFalhaPendentes("");
        }
        return;
      }
      const [e, f] = await Promise.all([api("/api/estoque"), api("/api/agendamentos?mes=" + mes)]);
      if (seq === geracao.current) {
        setEstoque(e);
        setFestas(f);
      }
    }
    // O push é um atalho. A lista também consulta a API enquanto estiver
    // visível, mesmo sem permissão de notificação ou se o aviso se perder.
    async function sincronizar(automatico = false) {
      try {
        if (automatico && (AppState.currentState !== "active" || bloqueio.current)) return;
        await carregar();
      } catch (e) {
        if (seq !== geracao.current) return;
        if (emPendentes) {
          setFalhaPendentes("Não foi possível atualizar os pedidos. Vamos tentar novamente em 30 segundos.");
        } else setErro(e.message);
      } finally {
        // Esperar a resposta evita que uma API lenta acumule consultas.
        if (seq === geracao.current) {
          if (!automatico) setCarga(false);
          if (emPendentes) temporizador = setTimeout(() => sincronizar(true), 30_000);
        }
      }
    }
    sincronizar();
    return () => {
      clearTimeout(temporizador);
      geracao.current++;
    };
  }, [acesso, mes, ciclo, api, emPendentes, emFinanceiro]);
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
      if (rota.nome === "agenda" || !acesso) return false;
      voltar();
      return true;
    });
    return () => sub.remove();
  }, [rota.nome, acesso]);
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
  if (acesso === undefined)
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "white", gap: 18 }}>
      <Image accessibilityLabel="Lory’s Brinquedos" style={{ width: 174, height: 174 }} source={require("./assets/logo-lorys.png")} />
      <ActivityIndicator accessibilityLabel="Abrindo sessão" color={cor.pink} />
    </View>;
  if (!acesso)
    return (
      <ScrollView keyboardShouldPersistTaps="handled">
        <Login entrar={setAcesso} />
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
            paddingVertical: 5,
            borderBottomWidth: 2, borderBottomColor: cor.rose,
          },
        ]}
      >
        <View style={s.row}>
          <Image
            source={require("./assets/logo-lorys.png")}
            style={{ width: 50, height: 50 }}
          />
          <Text style={{ fontSize: 20, fontWeight: "900", color: cor.pink }}>
            Lory’s <Text style={{ color: cor.blue }}>Gestão</Text>
          </Text>
        </View>
        <Botao text="Sair" onPress={() => sair()} />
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
        {carga && !edita && !emFinanceiro && (
          <Text style={s.muted} accessibilityLiveRegion="polite">
            {emPendentes ? "Carregando pedidos pendentes…" : "Atualizando agenda e estoque…"}
          </Text>
        )}
        {rota.nome === "agenda" && (
          <Agenda
            dia={dia}
            setDia={setDia}
            festas={festas}
            roteiro={() => ir("roteiro")}
            nova={() => ir("formFesta")}
            abrir={abrir}
          />
        )}
        {rota.nome === "agenda" && <Lancamento api={api} diaInicial={dia} aoSalvar={setDia} />}
        {emFinanceiro && <Financeiro api={api} diaInicial={dia} ciclo={ciclo} />}
        {rota.nome === "roteiro" && <Roteiro api={api} dia={dia} setDia={setDia} ciclo={ciclo} abrir={abrir} voltar={() => ir("agenda")} />}
        {emPendentes && (
          <Pendentes api={api} pedidos={pendentes} falha={falhaPendentes}
            ocupado={busy || carga} recarregar={atualizar}
            decidir={acao} retorno={retornoPedido} />
        )}
        {rota.nome === "estoque" && (
          <>
            <View style={s.between}>
              <Text style={s.title}>Estoque</Text>
              <Botao
                text="Novo item"
                primary
                onPress={() => ir("formEstoque")}
              />
            </View>
            <Campo label="Buscar no estoque" value={busca} set={setBusca} />
            {estoque.length === 0 && (
              <Text style={s.muted}>
                Cadastre o primeiro item para criar festas.
              </Text>
            )}
            {estoque
              .filter((v) =>
                (v.nome + " " + v.descricao)
                  .toLowerCase()
                  .includes(busca.toLowerCase()),
              )
              .map((v) => (
                <Pressable key={v.id} accessibilityRole="button"
                  accessibilityLabel={`Ajustar estoque de ${v.nome}, ${v.descricao}`}
                  onPress={() => ir("formEstoque", v)}
                  style={({ pressed }) => [s.itemEstoque, pressed && { opacity: 0.7 }]}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={s.h2}>{v.nome}</Text>
                    <Text style={s.muted}>{v.descricao} · {v.ativa ? "Ativa" : "Arquivada"}</Text>
                    <Text style={s.muted}>{v.qtd_total} no total · {v.qtd_manutencao} em manutenção</Text>
                  </View>
                  <View style={s.saldo}>
                    <Text style={s.numeroSaldo}>{v.qtd_total - v.qtd_manutencao}</Text>
                    <Text style={{ fontSize: 12, color: cor.blue }}>em operação</Text>
                  </View>
                </Pressable>
              ))}
          </>
        )}
        {rota.nome === "detalhe" && (
          <Detalhe
            key={rota.registro.id}
            a={rota.registro}
            api={api}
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
            excluir={async () => {
              const item = rota.registro;
              await api("/api/estoque/" + item.id, { method: "DELETE", data: { versao: item.versao } });
              setEstoque((itens) => itens.filter((v) => v.id !== item.id));
              ir("estoque");
              atualizar();
            }}
            voltar={voltar}
          />
        )}
      </ScrollView>
      {!edita && (
        <View style={s.nav}>
          <Botao
            text="Agenda"
            primary={rota.nome !== "estoque" && !emPendentes && !emFinanceiro}
            style={{ flex: 1, paddingHorizontal: 2 }}
            onPress={() => {
              ir("agenda");
              atualizar();
            }}
          />
          <Botao
            text="Pendentes"
            primary={emPendentes}
            style={{ flex: 1, paddingHorizontal: 2 }}
            onPress={abrirPendentes}
          />
          <Botao
            text="Estoque"
            primary={rota.nome === "estoque"}
            style={{ flex: 1, paddingHorizontal: 2 }}
            onPress={() => {
              ir("estoque");
              atualizar();
            }}
          />
          <Botao text="Financeiro" primary={emFinanceiro} style={{ flex: 1, paddingHorizontal: 2 }}
            onPress={() => ir("financeiro")} />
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
