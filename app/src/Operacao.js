import React, { useEffect, useRef, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { Aviso, Botao, Campo, s } from "./ui";
import { civil, dataBR, reais } from "./tempo";

export function mensagem(festa, tipo) {
  const digitos = festa.cliente_telefone.replace(/\D/g, "");
  const numero = digitos.length <= 11 ? "55" + digitos : digitos;
  if (!/^55\d{10,11}$/.test(numero)) throw Error("Confira o WhatsApp com DDD no cadastro da festa.");
  const inicio = civil(festa.inicio), fim = civil(festa.fim);
  const termino = inicio.slice(0, 10) === fim.slice(0, 10) ? fim.slice(11) : dataBR(fim) + " às " + fim.slice(11);
  const periodo = dataBR(inicio) + ", das " + inicio.slice(11) + " até " + termino;
  const ola = "Oi, " + festa.cliente_nome + "! Aqui é a Lory’s Brinquedos. ";
  let texto;
  if (tipo === "cobranca") {
    const saldo = Number(festa.valor_total_centavos) - Number(festa.sinal_centavos || 0);
    if (festa.pago || festa.valor_total_centavos == null || saldo <= 0) throw Error("Esta festa está sem saldo a cobrar.");
    texto = ola + "Sobre a festa de " + dataBR(inicio) + ", o valor que falta acertar é " + reais(saldo) + ". Podemos combinar o pagamento?";
  } else if (tipo === "lembrete") {
    texto = ola + "Passando para lembrar da festa de " + periodo + ". O endereço de entrega é " + festa.endereco + ". Está tudo certo por aí?";
  } else {
    texto = ola + "Sua reserva está confirmada para " + periodo + ", em " + festa.endereco + ". Itens: " +
      festa.itens.map(i => i.quantidade + " × " + i.nome + " · " + i.descricao).join(", ") + ".";
  }
  return "https://wa.me/" + numero + "?text=" + encodeURIComponent(texto);
}
export const destinoMaps = endereco =>
  "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(endereco);

export function Mensagens({ festa }) {
  const [erro, setErro] = useState("");
  if (festa.status !== "confirmado") return null;
  const cobrar = !festa.pago && festa.valor_total_centavos != null && Number(festa.valor_total_centavos) > Number(festa.sinal_centavos || 0);
  async function abrir(tipo) {
    setErro("");
    try { await Linking.openURL(mensagem(festa, tipo)); }
    catch (e) { setErro(e.message || "Não foi possível abrir o WhatsApp."); }
  }
  return <View style={s.card}>
    <Text style={s.h2}>WhatsApp do cliente</Text>
    <Text style={s.muted}>Confira a mensagem no WhatsApp e toque em enviar.</Text>
    <View style={s.row}>
      <Botao text="Confirmação" onPress={() => abrir("confirmacao")} />
      <Botao text="Lembrete da véspera" onPress={() => abrir("lembrete")} />
      {cobrar && <Botao text="Cobrar restante" onPress={() => abrir("cobranca")} />}
    </View>
    <Aviso text={erro} />
  </View>;
}

export function useConsulta(api, caminho, ciclo) {
  const [resposta, salvar] = useState(null), [tentativa, repetir] = useState(0);
  useEffect(() => {
    let ativa = true;
    salvar(null);
    api(caminho).then(dados => { if (ativa) salvar({ caminho, dados }); })
      .catch(e => { if (ativa) salvar({ caminho, erro: e.message }); });
    return () => { ativa = false; };
  }, [caminho, tentativa, ciclo, api]);
  return {
    dados: resposta?.caminho === caminho ? resposta.dados : null,
    erro: resposta?.caminho === caminho ? resposta.erro : "",
    recarregar: () => repetir(n => n + 1),
  };
}
export function Checklist({ api, festaId }) {
  const base = "/api/agendamentos/" + festaId + "/checklist";
  const [nova, setNova] = useState(""), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
  const bloqueio = useRef(false);
  const { dados, erro: erroConsulta, recarregar } = useConsulta(api, base);
  async function gravar(caminho, method, data) {
    if (bloqueio.current) return;
    bloqueio.current = true;
    setOcupado(true);
    setErro("");
    try {
      await api(caminho, { method, data });
      if (method === "POST") setNova("");
      recarregar();
    } catch (e) { setErro(e.message); recarregar(); }
    finally { bloqueio.current = false; setOcupado(false); }
  }
  return <View style={s.card}>
    <Text style={s.h2}>Checklist da festa</Text>
    <Aviso text={erroConsulta || erro} />
    {erroConsulta && <Botao text="Recarregar checklist" onPress={recarregar} />}
    {!dados && !erroConsulta && <Text style={s.muted}>Carregando checklist…</Text>}
    {dados && <>
      <Text style={s.muted}>{dados.filter(t => t.feito).length} de {dados.length} prontos</Text>
      {dados.map(t => <Pressable key={t.chave} accessibilityRole="checkbox" accessibilityLabel={t.descricao}
        accessibilityState={{ checked: t.feito, disabled: ocupado }} disabled={ocupado}
        onPress={() => gravar(base + "/" + t.chave, "PUT", { feito: !t.feito })}
        style={{ flexDirection: "row", alignItems: "center", minHeight: 44, gap: 10 }}>
        <Text style={{ color: t.feito ? "#16724f" : "#45536b", fontSize: 24 }}>{t.feito ? "☑" : "☐"}</Text>
        <Text style={[s.text, { flex: 1 }]}>{t.descricao}</Text>
      </Pressable>)}
      <Campo label="Outra tarefa" value={nova} set={setNova} />
      <Botao text="Adicionar ao checklist" disabled={ocupado || !nova.trim()}
        onPress={() => gravar(base, "POST", { descricao: nova.trim() })} />
    </>}
  </View>;
}

export function Roteiro({ dia, setDia, api, ciclo, voltar, abrir }) {
  const { dados, erro, recarregar } = useConsulta(api, "/api/roteiro?dia=" + dia, ciclo);
  const [erroMapa, setErroMapa] = useState("");
  function mudar(delta) {
    const d = new Date(dia + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + delta);
    setDia(d.toISOString().slice(0, 10));
    setErroMapa("");
  }
  return <>
    <Text style={s.title}>Roteiro do dia</Text>
    <View style={s.between}><Botao text="Anterior" onPress={() => mudar(-1)} />
      <Text style={s.label}>{dataBR(dia)}</Text><Botao text="Próximo" onPress={() => mudar(1)} /></View>
    <Aviso text={erro || erroMapa} />
    {erro && <Botao text="Recarregar roteiro" onPress={recarregar} />}
    {!dados && !erro && <Text style={s.muted}>Carregando paradas…</Text>}
    {dados?.length === 0 && <Text style={s.muted}>Nenhuma entrega ou retirada confirmada neste dia.</Text>}
    {dados?.map(p => <View key={p.festa_id + p.tipo} style={s.card}>
      <Text style={s.label}>{civil(p.horario).slice(11)} · {p.tipo === "entrega" ? "Entrega" : "Retirada"}</Text>
      <Text style={s.h2}>{p.cliente_nome}</Text><Text style={s.text}>{p.endereco}</Text>
      <View style={s.row}><Botao text="Abrir no Maps" onPress={async () => {
        try { await Linking.openURL(destinoMaps(p.endereco)); setErroMapa(""); }
        catch { setErroMapa("Não foi possível abrir o mapa deste endereço."); }
      }} /><Botao text="Ver festa" onPress={() => abrir(p.festa_id)} /></View>
    </View>)}
    <Botao text="Voltar à agenda" onPress={voltar} />
  </>;
}
