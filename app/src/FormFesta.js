import React, { useState } from "react";
import { Pressable, View, Text } from "react-native";
import Horario from "./Horario";
import Endereco, { camposVazios, montarEndereco } from "./Endereco";
import { randomUUID } from "expo-crypto";
import { Campo, Botao, Opcoes, Aviso, cor, s } from "./ui";
import {
  civil, hoje, dataISO,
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
      dataSinal: dataBR(hoje()),
      dataPagamento: dataBR(hoje()),
    };
  });
  const [partes, setPartes] = useState(camposVazios);
  const [usarOriginal, setUsarOriginal] = useState(Boolean(festa?.endereco));
  const [mostrarItens, setMostrarItens] = useState(!festa);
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
  const anteriores = new Map((festa?.itens || []).map(i => [String(i.variacao_id), i]));
  const visiveis = estoque.filter(v =>
    (v.ativa && v.qtd_total > v.qtd_manutencao) || anteriores.has(String(v.id)),
  );
  const idsDoEstoque = new Set(visiveis.map(v => String(v.id)));
  for (const [id, item] of anteriores) {
    if (!idsDoEstoque.has(id)) visiveis.push({ ...item, id, ativa: false });
  }
  function alternarItem(v) {
    setItens(antigos => {
      const novos = { ...antigos };
      if (novos[v.id] !== undefined) delete novos[v.id];
      else if (!v.ativa || v.qtd_total <= v.qtd_manutencao) {
        novos[v.id] = String(anteriores.get(String(v.id)).quantidade);
      } else novos[v.id] = "1";
      return novos;
    });
  }
  const modelosSelecionados = Object.keys(itens).length;
  const sugestao = visiveis.reduce(
    (n, v) => n + (v.precisa_monitor ? Number(itens[v.id]) || 0 : 0),
    0,
  );
  const recebidoAntes = festa?.pago ? festa.valor_total_centavos : (festa?.sinal_centavos || 0);
  // A data acompanha só o valor que mudou. Alterações de endereço ou horário não lançam dinheiro.
  let diferenca = 0, novoSinal = 0;
  try {
    const sinal = centavos(dados.sinal) || 0;
    diferenca = (dados.pago ? centavos(dados.total) || 0 : sinal) - recebidoAntes;
    novoSinal = Math.max(0, Math.min(diferenca, sinal - recebidoAntes));
  } catch {
    // O formulário valida o valor completo ao salvar, inclusive enquanto o campo está sendo digitado.
  }
  async function enviar() {
    if (busy) return;
    setErro("");
    setBusy(true);
    try {
      const selecionados = [];
      for (const v of visiveis) {
        if (itens[v.id] === undefined) continue;
        const q = Number(itens[v.id]);
        if (!/^\d+$/.test(itens[v.id]) || !Number.isSafeInteger(q) || q < 1) {
          setMostrarItens(true);
          throw Error("Informe uma quantidade inteira maior que zero para " + v.nome + ".");
        }
        selecionados.push({
          variacao_id: v.id,
          quantidade: q,
          preco_unitario_centavos: anteriores.get(String(v.id))?.preco_unitario_centavos ?? v.preco_base_centavos,
        });
      }
      if (!selecionados.length) {
        setMostrarItens(true);
        throw Error("Selecione pelo menos um brinquedo.");
      }
      const p = {
        cliente_nome: dados.nome,
        cliente_telefone: dados.fone,
        cliente_cpf: dados.cpf,
        endereco: usarOriginal ? dados.endereco : montarEndereco(partes),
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
        data_sinal: novoSinal > 0 ? dataISO(dados.dataSinal) : undefined,
        data_pagamento: diferenca !== novoSinal ? dataISO(dados.dataPagamento) : undefined,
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
        <Endereco dados={partes} alterar={setPartes} original={dados.endereco} usarOriginal={usarOriginal}
          alternar={setUsarOriginal} editarOriginal={v => set("endereco", v)} />
      </View>
      <View style={s.card}>
        <Text style={s.h2}>Horário de São Paulo</Text>
        {campo("data", "Data de início", { placeholder: "DD/MM/AAAA" })}
        <Horario label="Início" value={dados.hora} set={v => set("hora", v)} />
        {campo("dataFim", "Data de término", { placeholder: "DD/MM/AAAA" })}
        <Horario label="Término" value={dados.horaFim} set={v => set("horaFim", v)} />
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
        <Botao
          text={"Brinquedos e quantidades · " + modelosSelecionados + (modelosSelecionados === 1 ? " modelo" : " modelos") + (mostrarItens ? " ▴" : " ▾")}
          expanded={mostrarItens}
          onPress={() => setMostrarItens(!mostrarItens)}
        />
        {mostrarItens && visiveis.length === 0 && (
          <Text style={s.muted}>Abra Estoque e informe quantas unidades estão em operação.</Text>
        )}
        {mostrarItens && visiveis.map(v => {
          const marcado = itens[v.id] !== undefined;
          const nome = v.nome + " · " + v.descricao;
          const emOperacao = v.ativa ? v.qtd_total - v.qtd_manutencao : 0;
          const observacao = !v.ativa ? " (fora do estoque ativo)" : emOperacao === 0 ? " (fora de operação)" : "";
          return (
            <View key={v.id} style={{ gap: 4 }}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={nome + observacao}
                accessibilityState={{ checked: marcado }}
                onPress={() => alternarItem(v)}
                style={[s.row, { minHeight: 44 }]}
              >
                <Text style={{ color: cor.blue, fontSize: 23 }}>{marcado ? "☑" : "☐"}</Text>
                <Text style={[s.text, { flex: 1 }]}>{nome}{observacao}</Text>
              </Pressable>
              {marcado && emOperacao > 1 && (
                <Campo label={"Quantidade de " + nome} keyboardType="number-pad" value={itens[v.id]}
                  set={q => setItens(antigos => ({ ...antigos, [v.id]: q }))} />
              )}
              {marcado && emOperacao <= 1 && Number(itens[v.id]) > 1 && (
                <Text style={s.muted}>Quantidade registrada na festa: {itens[v.id]}</Text>
              )}
            </View>
          );
        })}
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
        {novoSinal > 0 && campo("dataSinal", "Dia em que o sinal entrou", { placeholder: "DD/MM/AAAA" })}
        {diferenca !== novoSinal && campo("dataPagamento",
          diferenca < 0 ? "Dia da devolução ou correção" : "Dia em que o pagamento entrou", { placeholder: "DD/MM/AAAA" })}
        {diferenca < 0 && <Text style={s.muted}>A redução do valor recebido será lançada como saída no caixa.</Text>}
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
