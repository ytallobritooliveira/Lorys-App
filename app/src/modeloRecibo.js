import { civil, dataISO, reais } from "./tempo";
import { texto } from "./modeloContrato";
import logo from "./logoRecibo";

const formato = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});

function porExtenso(iso) {
  return formato.format(new Date(iso + "T12:00:00Z"));
}

export function opcoesDeRecibo(festa) {
  const total = Number(festa.pago ? festa.valor_total_centavos : festa.sinal_centavos);
  if (!Number.isSafeInteger(total) || total <= 0) return [];
  const movimentos = festa.recebimentos || [];
  const parcelas = movimentos.filter(m => m.valor > 0);
  // Um estorno pode invalidar uma parcela. Nesse caso só oferecemos o saldo efetivo.
  if (parcelas.reduce((soma, m) => soma + m.valor, 0) !== total) {
    return [{ id: "saldo", tipo: "Valor recebido", valor: total, data: null }];
  }
  const opcoes = parcelas.slice().reverse();
  if (parcelas.length > 1 && parcelas.every(m => m.data)) {
    opcoes.push({ id: "total", tipo: "Total recebido", valor: total, parcelas });
  }
  return opcoes;
}

export function montarRecibo(festa, emitente, dados, imagem) {
  const parcela = opcoesDeRecibo(festa).find(m => m.id === dados.id);
  if (!parcela) throw Error("Confira os pagamentos registrados na festa.");
  if (!emitente.responsavel.trim() || !emitente.endereco.trim() || !emitente.cidade.trim()) {
    throw Error("Informe o responsável, o endereço da locadora e a cidade.");
  }
  if (!dados.pagador.trim() || !dados.finalidade.trim()) throw Error("Informe o pagador e a finalidade.");
  const emissao = dataISO(dados.emissao);
  const diaFesta = civil(festa.inicio).slice(0, 10);
  const pagamentos = parcela.parcelas || [{ ...parcela, data: parcela.data || dataISO(dados.data) }];
  if (pagamentos.some(m => m.data > emissao)) {
    throw Error("A data de emissão precisa ser igual ou posterior ao recebimento.");
  }
  const datas = pagamentos.length === 1
    ? "em " + porExtenso(pagamentos[0].data)
    : "em parcelas de " + pagamentos.map(m => reais(m.valor) + " em " + porExtenso(m.data)).join(", ");
  if (typeof imagem !== "string" || !/^\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(imagem)) {
    throw Error("Carimbo e assinatura indisponíveis. Tente novamente.");
  }
  const identificacao = emitente.documento?.trim()
    ? "<br>CPF/CNPJ " + texto(emitente.documento.trim()) : "";
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Recibo da festa ${texto(festa.id)}</title>
<style>
@page { size: A4; margin: 25mm 18mm 22mm 28mm; }
body { margin: 0; color: black; font: 14pt/1.26 Cambria, "Times New Roman", serif; overflow-wrap: anywhere; }
main { max-width: 126mm; }
main img { float: right; width: 34mm; height: auto; margin: 2mm 0 3mm 4mm; }
h1 { font-size: 19pt; font-weight: normal; margin: 0 0 5mm; }
.empresa { font: 13pt Arial, sans-serif; margin: 0 0 6mm; }
p { margin: 0; }
footer { clear: both; padding-top: 22mm; break-inside: avoid; }
.assinatura { width: 74mm; margin: 5mm 0 0 auto; text-align: center; padding-top: 2mm; font-size: 11pt; }
.assinatura img { display: block; width: 68mm; height: auto; margin: 0 auto; }
</style></head><body>
<main>
<img src="${logo}" alt="Lory’s Brinquedos">
<h1>RECIBO</h1>
<p class="empresa">Lory’s Brinquedos</p>
<p>Eu, <strong>${texto(emitente.responsavel.trim())}</strong>, responsável pela empresa <strong>Lory’s Brinquedos</strong>, localizada em <strong>${texto(emitente.endereco.trim())}</strong>, declaro ter recebido o valor de <strong>${reais(parcela.valor)}</strong> de <strong>${texto(dados.pagador.trim())}</strong>, ${texto(datas)}, ${parcela.tipo === "Sinal" ? "como sinal " : ""}para ${texto(dados.finalidade.trim())} em ${porExtenso(diaFesta)}.</p>
</main>
<footer><p>${texto(emitente.cidade.trim())}, ${porExtenso(emissao)}.</p>
<div class="assinatura"><img src="data:image/jpeg;base64,${imagem}" alt="Carimbo e assinatura da responsável">${texto(emitente.responsavel.trim())}${identificacao}</div></footer>
</body></html>`;
}
