import React, { useState } from "react";
import { View, Text } from "react-native";
import { randomUUID } from "expo-crypto";
import { Campo, Botao, Opcoes, Aviso, s } from "./ui";
import {
  civil,
  dataBR,
  instante,
  inteiro,
  editarValor,
  centavos,
} from "./tempo";

export default function FormFesta({ festa, dia, estoque, salvar, voltar }) {
  const [chave] = useState(() => randomUUID());
  const [dados, setDados] = useState(() => {
    const ini = festa ? civil(festa.inicio) : dia + "T10:00";
    const fim = festa ? civil(festa.fim) : dia + "T14:00";
    return {
      nome: festa?.cliente_nome || "",
      fone: festa?.cliente_telefone || "",
      cpf: festa?.cliente_cpf || "",
      endereco: festa?.endereco || "",
      data: dataBR(ini),
      hora: ini.slice(11),
      dataFim: dataBR(fim),
      horaFim: fim.slice(11),
      status: festa?.status || "confirmado",
      monitores: festa ? String(festa.monitores) : "",
      obs: festa?.observacoes || "",
      total: editarValor(festa?.valor_total_centavos),
      sinal: editarValor(festa?.sinal_centavos),
      pago: festa?.pago || false,
      forma: festa?.forma_pagamento || "",
    };
  });
  const [itens, setItens] = useState(() =>
    Object.fromEntries(
      (festa?.itens || []).map((i) => [i.variacao_id, String(i.quantidade)]),
    ),
  );
  const [erro, setErro] = useState(""),
    [busy, setBusy] = useState(false);
  function set(k, v) {
    setDados((old) => ({ ...old, [k]: v }));
  }
  function campo(k, label, props = {}) {
    return (
      <Campo label={label} value={dados[k]} set={(v) => set(k, v)} {...props} />
    );
  }
  const visiveis = estoque.filter(
    (v) => v.ativa || festa?.itens.some((i) => i.variacao_id === v.id),
  );
  const sugestao = visiveis.reduce(
    (n, v) => n + (v.precisa_monitor ? Number(itens[v.id]) || 0 : 0),
    0,
  );
  async function enviar() {
    if (busy) return;
    setErro("");
    setBusy(true);
    try {
      const selecionados = [];
      for (const v of visiveis) {
        const q = inteiro(itens[v.id] || "0", "Quantidade de " + v.nome);
        if (q)
          selecionados.push({
            variacao_id: v.id,
            quantidade: q,
            preco_unitario_centavos:
              festa?.itens.find((i) => i.variacao_id === v.id)
                ?.preco_unitario_centavos ?? v.preco_base_centavos,
          });
      }
      if (!selecionados.length) throw Error("Escolha pelo menos uma unidade.");
      const p = {
        cliente_nome: dados.nome,
        cliente_telefone: dados.fone,
        cliente_cpf: dados.cpf,
        endereco: dados.endereco,
        inicio: instante(dados.data, dados.hora),
        fim: instante(dados.dataFim, dados.horaFim),
        status: dados.status,
        monitores:
          dados.monitores === "" ? null : inteiro(dados.monitores, "Monitores"),
        itens: selecionados,
        observacoes: dados.obs,
        valor_total_centavos: centavos(dados.total),
        sinal_centavos: centavos(dados.sinal) || 0,
        pago: dados.pago,
        forma_pagamento: dados.forma,
        versao: festa?.versao,
        chave_criacao: chave,
      };
      await salvar(p);
    } catch (e) {
      setErro(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Text style={s.title}>{festa ? "Editar festa" : "Nova festa"}</Text>
      <View style={s.card}>
        <Text style={s.h2}>Cliente e local</Text>
        {campo("nome", "Nome do cliente")}
        {campo("fone", "Telefone com DDD", { keyboardType: "phone-pad" })}
        {campo("cpf", "CPF (opcional)", { keyboardType: "numeric" })}
        {campo("endereco", "Endereço da festa")}
      </View>
      <View style={s.card}>
        <Text style={s.h2}>Horário de São Paulo</Text>
        {campo("data", "Data de início", { placeholder: "DD/MM/AAAA" })}
        {campo("hora", "Início", { placeholder: "HH:mm" })}
        {campo("dataFim", "Data de término", { placeholder: "DD/MM/AAAA" })}
        {campo("horaFim", "Término", { placeholder: "HH:mm" })}
        <Opcoes
          label="Situação"
          value={dados.status}
          set={(v) => set("status", v)}
          lista={[
            ["pendente", "Pendente"],
            ["confirmado", "Confirmada"],
            ["cancelado", "Cancelada"],
          ]}
        />
      </View>
      <View style={s.card}>
        <Text style={s.h2}>Brinquedos e quantidades</Text>
        {visiveis.length === 0 && (
          <Text style={s.muted}>
            Cadastre primeiro uma variação em Estoque.
          </Text>
        )}
        {visiveis.map((v) => (
          <Campo
            key={v.id}
            label={
              v.nome + " · " + v.descricao + (v.ativa ? "" : " (arquivada)")
            }
            keyboardType="number-pad"
            value={itens[v.id] ?? ""}
            placeholder="0"
            set={(q) => setItens((old) => ({ ...old, [v.id]: q }))}
          />
        ))}
        <Text style={s.muted}>
          Sugestão de monitores: {sugestao}. Deixe o campo vazio para usar a
          sugestão.
        </Text>
        {campo("monitores", "Monitores escalados", {
          keyboardType: "number-pad",
          placeholder: String(sugestao),
        })}
      </View>
      <View style={s.card}>
        <Text style={s.h2}>Valores combinados</Text>
        {campo("total", "Valor total (R$)", {
          keyboardType: "decimal-pad",
          placeholder: "A combinar",
        })}
        {campo("sinal", "Sinal recebido (R$)", { keyboardType: "decimal-pad" })}
        {campo("forma", "Forma de pagamento")}
        <Opcoes
          label="Pagamento integral"
          value={dados.pago}
          set={(v) => set("pago", v)}
          lista={[
            [false, "Em aberto"],
            [true, "Pago"],
          ]}
        />
        {campo("obs", "Observações", { multiline: true })}
      </View>
      <Aviso text={erro} />
      <Botao
        text={busy ? "Salvando…" : "Salvar festa"}
        primary
        onPress={enviar}
        disabled={busy}
      />
      <Botao text="Voltar" onPress={voltar} disabled={busy} />
    </>
  );
}
