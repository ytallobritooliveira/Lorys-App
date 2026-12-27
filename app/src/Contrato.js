import React, { useEffect, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import { Aviso, Botao, Campo, s } from "./ui";
import { camposPendentes, locadoraVazia, montarContrato } from "./modeloContrato";
import { emitir, lerLocadora, salvarLocadora } from "./documentoContrato";

export default function Contrato({ festa, api }) {
  const [aberto, setAberto] = useState(false);
  return (
    <View style={s.card}>
      <Botao text={aberto ? "Recolher contrato" : "Contrato em PDF"} expanded={aberto} onPress={() => setAberto(!aberto)} />
      {aberto && <Emissao festa={festa} api={api} />}
    </View>
  );
}

function Emissao({ festa, api }) {
  const [locadora, setLocadora] = useState(locadoraVazia);
  const [rascunho, setRascunho] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const trava = useRef(false);
  useEffect(() => {
    let ativo = true;
    lerLocadora().then(valor => {
      if (valor && ativo) setLocadora({ ...locadoraVazia, ...JSON.parse(valor) });
    }).catch(() => {
      if (ativo) setErro("Confira a identificação da locadora. Os dados salvos não puderam ser lidos.");
    }).finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, []);
  async function executar(acao) {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    setErro("");
    try { await acao(); }
    catch (e) { setErro(e.message || "Tente novamente."); }
    finally { trava.current = false; setOcupado(false); }
  }
  function gravar() {
    return executar(async () => {
      const dados = Object.fromEntries(Object.entries(rascunho).map(([k, v]) => [k, v.trim()]));
      if (Object.values(dados).some(v => !v)) throw Error("Preencha os três campos da locadora para salvar.");
      await salvarLocadora(JSON.stringify(dados));
      setLocadora(dados);
      setRascunho(null);
    });
  }
  if (carregando) return <Text style={s.muted}>Lendo dados da locadora…</Text>;
  const faltantes = camposPendentes(festa, locadora);
  const assinar = festa.status === "confirmado" && faltantes.length === 0;
  function gerar(compartilhar) {
    return executar(async () => {
      // A marca privada só é consultada na emissão do contrato definitivo.
      const marca = assinar
        ? await api("/api/agendamentos/" + festa.id + "/contrato?versao=" + festa.versao)
        : null;
      await emitir(montarContrato(festa, locadora, marca?.imagem), compartilhar);
    });
  }
  return <>
    {rascunho ? <>
      {[["nome", "Nome ou razão social"], ["documento", "CPF ou CNPJ da locadora"], ["endereco", "Endereço da locadora"]].map(([k, label]) => (
        <Campo key={k} label={label} value={rascunho[k]} editable={!ocupado}
          set={v => setRascunho(anterior => ({ ...anterior, [k]: v }))} />
      ))}
      <View style={s.row}>
        <Botao text="Salvar dados da locadora" primary onPress={gravar} disabled={ocupado} />
        <Botao text="Cancelar" onPress={() => { setRascunho(null); setErro(""); }} disabled={ocupado} />
      </View>
    </> : <>
      <Text style={s.text}>{locadora.nome || "Identificação da locadora a preencher"}</Text>
      <Botao text={locadora.nome ? "Editar dados da locadora" : "Cadastrar dados da locadora"}
        onPress={() => setRascunho({ ...locadora })} disabled={ocupado} />
      {faltantes.length > 0 && <Text style={s.muted}>O PDF sairá como minuta. Falta preencher: {faltantes.join(", ")}.</Text>}
      {festa.status !== "confirmado" && <Text style={s.muted}>A festa está {festa.status === "pendente" ? "pendente" : "cancelada"}. O documento será uma minuta.</Text>}
      <Text style={s.muted}>{assinar
        ? "O PDF inclui o carimbo e a assinatura da locadora. O cliente assina no espaço ao lado."
        : "A minuta sai sem carimbo e sem assinatura."}</Text>
      <View style={s.row}>
        {Platform.OS !== "web" && <Botao primary text="Compartilhar PDF"
          onPress={() => gerar(true)} disabled={ocupado} />}
        <Botao text="Imprimir ou salvar PDF"
          onPress={() => gerar(false)} disabled={ocupado} />
      </View>
    </>}
    <Aviso text={erro} />
  </>;
}
