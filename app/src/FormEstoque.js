import React, { useState } from "react";
import { View, Text } from "react-native";
import { Campo, Botao, Opcoes, Aviso, s } from "./ui";
import { inteiro, centavos, editarValor } from "./tempo";

export default function FormEstoque({ item, salvar, excluir, voltar }) {
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [p, setP] = useState(() => ({
    nome: item?.nome || "",
    descricao: item?.descricao || "Padrão",
    qtd_total: String(item?.qtd_total ?? 1),
    qtd_manutencao: String(item?.qtd_manutencao ?? 0),
    categoria: item?.categoria || "outro",
    ativa: item?.ativa ?? true,
    precisa_monitor: item?.precisa_monitor || false,
    base: editarValor(item?.preco_base_centavos),
  }));
  const [erro, setErro] = useState(""),
    [busy, setBusy] = useState(false);
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const campo = (k, label, keyboardType) => (
    <Campo
      label={label}
      value={p[k]}
      keyboardType={keyboardType}
      set={(v) => set(k, v)}
    />
  );
  async function enviar() {
    if (busy) return;
    setBusy(true);
    setErro("");
    try {
      await salvar({
        ...p,
        descricao: p.descricao.trim() || "Padrão",
        qtd_total: inteiro(p.qtd_total, "Total"),
        qtd_manutencao: inteiro(p.qtd_manutencao, "Manutenção"),
        preco_base_centavos: centavos(p.base),
        versao: item?.versao,
      });
    } catch (e) {
      setErro(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Text style={s.title}>{item ? "Editar estoque" : "Novo item"}</Text>
      <View style={s.card}>
        {campo("nome", "Brinquedo")}
        {campo("descricao", "Tamanho ou modelo")}
        <Opcoes
          label="Categoria"
          value={p.categoria}
          set={(v) => set("categoria", v)}
          lista={[
            ["inflavel", "Inflável"],
            ["barraca", "Barraca"],
            ["outro", "Outro"],
          ]}
        />
        <Text style={s.muted}>
          {p.categoria === "outro"
            ? "Uma festa por unidade em cada dia."
            : "A mesma unidade pode voltar a trabalhar após 2 horas de folga."}
        </Text>
        {campo("qtd_total", "Unidades totais", "number-pad")}
        {campo("qtd_manutencao", "Em manutenção", "number-pad")}
        <Text style={s.muted}>
          Para retirar uma unidade em definitivo, reduza o total. Para
          consertá-la, aumente a quantidade em manutenção.
        </Text>
        {campo("base", "Preço base em R$ (opcional)", "decimal-pad")}
        <Opcoes
          label="Precisa de monitor?"
          value={p.precisa_monitor}
          set={(v) => set("precisa_monitor", v)}
          lista={[
            [true, "Sim"],
            [false, "Não"],
          ]}
        />
        <Opcoes
          label="Catálogo"
          value={p.ativa}
          set={(v) => set("ativa", v)}
          lista={[
            [true, "Ativa"],
            [false, "Arquivada"],
          ]}
        />
      </View>
      <Aviso text={erro} />
      <Botao
        text={busy ? "Salvando…" : "Salvar item"}
        primary
        disabled={busy}
        onPress={enviar}
      />
      {item && !confirmarExclusao && (
        <Botao text="Excluir do estoque" danger disabled={busy} onPress={() => setConfirmarExclusao(true)} />
      )}
      {confirmarExclusao && (
        <View style={s.card}>
          <Text style={s.label}>Excluir {item.nome} · {item.descricao} do estoque?</Text>
          <Text style={s.text}>Esta variação sai das novas locações. As festas anteriores mantêm o histórico.</Text>
          <Botao text="Manter item" disabled={busy} onPress={() => setConfirmarExclusao(false)} />
          <Botao text="Sim, excluir item" danger disabled={busy} onPress={async () => {
            if (busy) return;
            setBusy(true);
            setErro("");
            try {
              await excluir();
            } catch (e) {
              setErro(e.message);
              setConfirmarExclusao(false);
            } finally {
              setBusy(false);
            }
          }} />
        </View>
      )}
      <Botao text="Voltar" onPress={voltar} disabled={busy} />
    </>
  );
}
