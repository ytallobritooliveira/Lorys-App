import React, { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Botao, Campo, s } from "./ui";

const rotulos = {
  logradouro: "Rua ou estrada", numero: "Número ou S/N", complemento: "Complemento",
  bairro: "Bairro", localidade: "Cidade", uf: "UF",
};
export const camposVazios = { cep: "", logradouro: "", numero: "", complemento: "", bairro: "", localidade: "", uf: "" };
export function montarEndereco(dados) {
  if (![dados.logradouro, dados.numero, dados.localidade, dados.uf].every(v => v.trim())) {
    throw Error("Informe rua, número, cidade e UF da festa.");
  }
  return [...Object.keys(rotulos), "cep"].map(k => dados[k].trim()).filter(Boolean).join(", ");
}
export default function Endereco({ dados, alterar, original, usarOriginal, alternar, editarOriginal }) {
  const [aviso, setAviso] = useState("");
  const atual = useRef(null);
  const automaticos = useRef(new Set());
  useEffect(() => () => { atual.current?.abort(); atual.current = null; }, []);
  function editar(k, v) {
    automaticos.current.delete(k);
    alterar(old => ({ ...old, [k]: v }));
  }
  async function buscar(texto) {
    atual.current?.abort();
    atual.current = null;
    setAviso("");
    const digitos = texto.replace(/\D/g, "").slice(0, 8);
    const cep = digitos.replace(/^(\d{5})(\d+)/, "$1-$2");
    const antigos = [...automaticos.current];
    automaticos.current.clear();
    alterar(old => ({ ...old, ...Object.fromEntries(antigos.map(k => [k, ""])), cep }));
    if (digitos.length !== 8) return;
    const controller = new AbortController();
    atual.current = controller;
    const limite = setTimeout(() => controller.abort(), 6000);
    setAviso("Buscando o endereço…");
    try {
      const r = await fetch("https://viacep.com.br/ws/" + digitos + "/json/", { signal: controller.signal });
      if (!r.ok) throw Error();
      const info = await r.json();
      if (atual.current !== controller) return;
      if (info.erro) throw Error();
      alterar(old => {
        if (old.cep !== cep) return old;
        const novo = { ...old };
        for (const k of ["logradouro", "bairro", "localidade", "uf"]) {
          if (!old[k] && info[k]) {
            novo[k] = info[k];
            automaticos.current.add(k);
          }
        }
        return novo;
      });
      setAviso("Confira o endereço e informe o número.");
    } catch {
      if (atual.current === controller) setAviso("CEP sem resposta. Preencha o endereço manualmente.");
    } finally { clearTimeout(limite); }
  }
  if (usarOriginal) return <>
    <Campo label="Endereço da festa" value={original} set={editarOriginal} />
    <Botao text="Preencher outro endereço por CEP" onPress={() => alternar(false)} />
  </>;
  return <View style={{ gap: 10 }}>
    <Campo label="CEP (opcional)" value={dados.cep} set={texto => { buscar(texto); }} keyboardType="number-pad" placeholder="00000-000" />
    {!!aviso && <Text style={s.muted} accessibilityLiveRegion="polite">{aviso}</Text>}
    {Object.entries(rotulos).map(([k, label]) => (
      <Campo key={k} label={label} value={dados[k]} set={v => editar(k, v)} />
    ))}
    {original ? <Botao text="Usar endereço já cadastrado" onPress={() => alternar(true)} /> : null}
  </View>;
}
