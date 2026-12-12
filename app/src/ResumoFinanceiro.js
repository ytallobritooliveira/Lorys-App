import React from "react";
import { Text, View } from "react-native";
import { civil, reais } from "./tempo";
import { Botao, s } from "./ui";

function ValoresDoMes({ festas, mes, carregando, falha }) {
  if (falha) return <Text style={s.text}>Recarregue a agenda para consultar os valores.</Text>;
  if (carregando) return <Text style={s.muted}>Carregando valores do mês…</Text>;

  let contratadas = 0, semPreco = 0, total = 0, recebido = 0;
  for (const festa of festas) {
    // A agenda inclui festas que atravessam a virada do mês. Cada valor entra só no mês de início.
    if (festa.status !== "confirmado" || civil(festa.inicio).slice(0, 7) !== mes) continue;
    contratadas++;
    if (festa.valor_total_centavos == null) {
      semPreco++;
      continue;
    }
    total += festa.valor_total_centavos;
    recebido += festa.pago ? festa.valor_total_centavos : festa.sinal_centavos;
  }

  return (
    <>
      <Text style={s.muted}>Festas confirmadas com início neste mês: {contratadas}</Text>
      <View style={s.between}><Text style={s.text}>Valor contratado</Text><Text style={s.h2}>{reais(total)}</Text></View>
      <View style={s.between}><Text style={s.text}>Já recebido</Text><Text style={s.label}>{reais(recebido)}</Text></View>
      <View style={s.between}><Text style={s.text}>A receber</Text><Text style={s.label}>{reais(total - recebido)}</Text></View>
      {semPreco > 0 && <Text style={s.text}>Festas com preço a combinar: {semPreco}</Text>}
      <Text style={s.muted}>O recebido soma os sinais das festas em aberto e o valor total das festas pagas.</Text>
    </>
  );
}

export default function ResumoFinanceiro({ festas, mes, mesTexto, carregando, falha }) {
  const [aberto, setAberto] = React.useState(false);
  if (!aberto) {
    return <Botao text="Resumo financeiro do mês" onPress={() => setAberto(true)} />;
  }
  return (
    <View style={s.card}>
      <Text style={s.h2}>Financeiro · {mesTexto}</Text>
      <ValoresDoMes festas={festas} mes={mes} carregando={carregando} falha={falha} />
      <Botao text="Fechar resumo financeiro" onPress={() => setAberto(false)} />
    </View>
  );
}
