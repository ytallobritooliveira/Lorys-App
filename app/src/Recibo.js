import React, { useEffect, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import { Aviso, Botao, Campo, Opcoes, s } from "./ui";
import { civil, dataBR, hoje, reais } from "./tempo";
import { emitir, lerEmitente, lerLocadora, salvarEmitente } from "./documentoContrato";
import { montarRecibo, opcoesDeRecibo } from "./modeloRecibo";

export default function Recibo({ festa, api }) {
  const [aberto, setAberto] = useState(false);
  const opcoes = opcoesDeRecibo(festa);
  if (festa.status !== "confirmado") return null;
  return (
    <View style={s.card}>
      <Botao text={aberto ? "Recolher recibo" : "Recibo em PDF"}
        expanded={aberto} onPress={() => setAberto(!aberto)} />
      {aberto && (opcoes.length
        ? <Emissao api={api} festa={festa} opcoes={opcoes} />
        : <Text style={s.muted}>Registre o sinal ou o pagamento em Editar festa para emitir o recibo.</Text>)}
    </View>
  );
}

function Emissao({ festa, opcoes, api }) {
  const [emitente, setEmitente] = useState(null);
  const [editar, setEditar] = useState(false);
  const [dados, setDados] = useState({
    id: opcoes[0].id,
    data: "",
    emissao: dataBR(hoje()),
    pagador: festa.cliente_nome,
    finalidade: "a locação de brinquedos para a festa",
  });
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const trava = useRef(false);
  useEffect(() => {
    let ativo = true;
    async function carregar() {
      const salvo = await lerEmitente();
      const contrato = JSON.parse(await lerLocadora() || "{}");
      if (!ativo) return;
      setEmitente(salvo ? JSON.parse(salvo) : {
        responsavel: contrato.nome || "",
        endereco: contrato.endereco || "",
        cidade: "Itapecerica da Serra",
        documento: contrato.documento || "",
      });
      setEditar(!salvo);
    }
    carregar().catch(() => {
      if (ativo) setErro("Falha ao ler os dados da locadora. Reabra o recibo para tentar novamente.");
    });
    return () => { ativo = false; };
  }, []);

  function mudar(campo, valor) {
    setDados(antes => ({ ...antes, [campo]: valor }));
    setErro("");
  }

  async function gerar(compartilhar) {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    setErro("");
    try {
      const { imagem } = await api("/api/agendamentos/" + festa.id + "/recibo?versao=" + festa.versao);
      const html = montarRecibo(festa, emitente, dados, imagem);
      await salvarEmitente(JSON.stringify(emitente));
      await emitir(html, compartilhar, "recibo");
      setEditar(false);
    } catch (e) {
      setErro(e.message || "Falha ao gerar o recibo.");
    } finally {
      setOcupado(false);
      trava.current = false;
    }
  }

  if (!emitente) return erro ? <Aviso text={erro} /> : <Text style={s.muted}>Lendo dados da locadora…</Text>;
  const parcela = opcoes.find(m => m.id === dados.id);
  const rotulo = m => m.tipo + " · " + reais(m.valor) + (m.data ? " · " + dataBR(m.data) : "");
  return <>
    <Text style={s.label}>Festa de {dataBR(civil(festa.inicio))}</Text>
    {opcoes.length > 1 ? (
      <Opcoes label="Qual recebimento vai no recibo?" value={dados.id} disabled={ocupado}
        lista={opcoes.map(m => [m.id, rotulo(m)])}
        set={id => { mudar("id", id); mudar("data", ""); }} />
    ) : <Text style={s.h2}>{rotulo(parcela)}</Text>}
    {!parcela.data && !parcela.parcelas && (
      <Campo label="Data do recebimento" placeholder="DD/MM/AAAA" value={dados.data}
        set={v => mudar("data", v)} editable={!ocupado} />
    )}
    <Campo label="Recebido de" value={dados.pagador} set={v => mudar("pagador", v)} editable={!ocupado} />
    <Campo label="Finalidade" value={dados.finalidade} set={v => mudar("finalidade", v)} editable={!ocupado} />
    <Campo label="Data de emissão" value={dados.emissao} set={v => mudar("emissao", v)} editable={!ocupado} />
    <Botao text={editar ? "Recolher dados do emitente" : "Editar emitente"}
      expanded={editar} onPress={() => setEditar(!editar)} disabled={ocupado} />
    {editar ? <>
      <Text style={s.muted}>Estes dados ficam salvos neste celular ao gerar o recibo.</Text>
      {[["responsavel", "Nome do responsável"], ["endereco", "Endereço da locadora"],
        ["cidade", "Cidade de emissão"], ["documento", "CPF ou CNPJ da locadora (opcional)"]].map(([campo, label]) => (
          <Campo key={campo} label={label} value={emitente[campo]} editable={!ocupado}
            set={v => setEmitente(antes => ({ ...antes, [campo]: v }))} />
      ))}
    </> : <Text style={s.muted}>{emitente.responsavel} · {emitente.cidade}</Text>}
    <Text style={s.muted}>{ocupado ? "Preparando recibo…" : "O PDF inclui automaticamente o carimbo e a assinatura da dona."}</Text>
    <Aviso text={erro} />
    {Platform.OS !== "web" && <Botao text="Compartilhar recibo" primary onPress={() => gerar(true)} disabled={ocupado} />}
    <Botao text="Imprimir ou salvar recibo" onPress={() => gerar(false)} disabled={ocupado} />
  </>;
}
