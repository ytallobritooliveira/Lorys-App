import React, { useRef, useState, useEffect } from "react";
import { Text, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { centavos, dataBR, dataISO, editarValor, reais } from "./tempo";
import { Botao, Campo, Opcoes, Aviso, s } from "./ui";

const categorias = ["Gasolina", "Sabão", "Manutenção", "Monitor", "Outros"];

export default function Lancamento({ api, diaInicial, movimento, despesa, aoSalvar, cancelar }) {
  const novaDespesa = !movimento && !despesa;
  const [aberto, setAberto] = useState(false);
  const [dataDigitada, setData] = useState(null);
  useEffect(() => setData(null), [diaInicial]);
  const data = dataDigitada ?? (movimento ? "" : dataBR(diaInicial));
  const [valor, setValor] = useState(() => despesa ? editarValor(-despesa.valor) : ""),
    [descricao, setDescricao] = useState(despesa?.descricao_despesa ?? "");
  const [categoria, setCategoria] = useState(despesa?.categoria ?? categorias[0]),
    [confirmacao, setConfirmacao] = useState("");
  const chave = useRef(null);
  const [erro, setErro] = useState(""),
    [busy, setBusy] = useState(false),
    enviando = useRef(false);
  async function salvar() {
    if (enviando.current) return;
    enviando.current = true;
    setBusy(true);
    setErro("");
    setConfirmacao("");
    try {
      const dia = dataISO(data);
      if (movimento) {
        await api("/api/financeiro/movimentos/" + movimento.id + "/data", {
          method: "PUT",
          data: { data: dia },
        });
      } else {
        const quantia = centavos(valor);
        if (!quantia) throw Error("Informe um valor maior que zero.");
        const campos = { descricao: descricao.trim(), data: dia, categoria, valor_centavos: quantia };
        if (despesa) {
          await api("/api/financeiro/despesas/" + despesa.despesa_id, {
            method: "PUT", data: { ...campos, versao: despesa.versao },
          });
        } else {
          if (!chave.current) chave.current = randomUUID();
          await api("/api/financeiro/despesas", {
            method: "POST", data: { ...campos, chave_criacao: chave.current },
          });
        }
        setConfirmacao("Despesa de " + reais(quantia) + " salva em " + dataBR(dia) + ".");
        chave.current = null;
        setDescricao("");
        setValor("");
        setData(null);
        if (novaDespesa) setAberto(false);
      }
      aoSalvar?.(dia);
    } catch (e) {
      setErro(e.message);
    } finally {
      enviando.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={s.card}>
      {novaDespesa ? (
        <Botao
          text={aberto ? "Recolher despesa" : "Adicionar despesa"}
          expanded={aberto}
          disabled={busy}
          onPress={() => {
            setConfirmacao("");
            setAberto(!aberto);
          }}
        />
      ) : (
        <Text style={s.h2}>{movimento ? movimento.categoria + " · " + movimento.descricao : "Editar despesa"}</Text>
      )}
      {(!novaDespesa || aberto) && (
        <>
          {movimento && (
            <Text style={s.text}>
              Festa #{movimento.festa_id} · {reais(movimento.valor)}
            </Text>
          )}
          <Campo
            label="Data do lançamento"
            value={data}
            set={setData}
            editable={!busy}
            placeholder="DD/MM/AAAA"
          />
          {!movimento && (
            <>
              <Campo label="Descrição da despesa (opcional)" value={descricao} set={setDescricao} editable={!busy} />
              <Campo
                label="Valor da despesa (R$)"
                value={valor}
                set={setValor}
                editable={!busy}
                keyboardType="decimal-pad"
              />
              <Opcoes
                label="Categoria"
                lista={[...new Set([...categorias, categoria])].map((c) => [c, c])}
                value={categoria}
                set={setCategoria}
                disabled={busy}
              />
            </>
          )}
          <Aviso text={erro} />
          <View style={s.row}>
            <Botao
              primary
              text={movimento ? "Salvar lançamento" : despesa ? "Salvar alterações" : "Salvar despesa"}
              disabled={busy}
              onPress={salvar}
            />
            {cancelar && <Botao text="Cancelar" disabled={busy} onPress={cancelar} />}
          </View>
        </>
      )}
      {!!confirmacao && (
        <Text style={s.label} accessibilityLiveRegion="polite">
          {confirmacao}
        </Text>
      )}
    </View>
  );
}
