import { civil, dataBR, reais } from "./tempo";

export const locadoraVazia = { nome: "", documento: "", endereco: "" };

export function camposPendentes(festa, locadora) {
  const faltantes = [];
  if (!locadora.nome.trim()) faltantes.push("nome da locadora");
  if (!locadora.documento.trim()) faltantes.push("CPF ou CNPJ da locadora");
  if (!locadora.endereco.trim()) faltantes.push("endereço da locadora");
  if (!festa.cliente_cpf) faltantes.push("CPF do cliente");
  if (festa.valor_total_centavos == null) faltantes.push("valor da locação");
  return faltantes;
}

// Todos os valores vindos do cadastro entram como texto, inclusive nomes de brinquedos.
export function texto(valor) {
  const caracteres = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(valor ?? "").replace(/[&<>"']/g, c => caracteres[c]);
}

function horario(valor) {
  const local = civil(valor);
  return dataBR(local) + " às " + local.slice(11);
}

export function montarContrato(festa, locadora, imagem) {
  const pendentes = camposPendentes(festa, locadora);
  const minuta = pendentes.length > 0 || festa.status !== "confirmado";
  if (!minuta && (typeof imagem !== "string" || !/^\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(imagem))) {
    throw Error("Carimbo e assinatura indisponíveis. Tente novamente.");
  }
  const situacao = { confirmado: "Confirmada", pendente: "Pendente", cancelado: "Cancelada" }[festa.status];
  const total = festa.valor_total_centavos;
  const sinal = festa.sinal_centavos ?? 0;
  const saldo = total == null ? null : festa.pago ? 0 : Math.max(0, Number(total) - Number(sinal));
  const cpf = (festa.cliente_cpf || "").replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  const linhas = festa.itens.map(i => `<tr><td>${texto(i.nome)}</td><td>${texto(i.descricao)}</td><td class="qtd">${texto(i.quantidade)}</td></tr>`).join("");
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Contrato Lory’s - festa ${texto(festa.id)}</title>
<style>
@page { size: A4; margin: 14mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 10pt/1.4 Arial, sans-serif; color: #182b49; overflow-wrap: anywhere; }
header { border-bottom: 2px solid #234c87; padding-bottom: 8px; margin-bottom: 12px; }
.marca { color: #9b215c; font-weight: bold; }
h1 { margin: 4px 0; font-size: 21pt; line-height: 1.12; }
h2 { margin: 12px 0 4px; color: #234c87; font-size: 12pt; break-after: avoid; }
p { margin: 3px 0; }
.aviso { color: #82400b; font-weight: bold; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
th, td { text-align: left; vertical-align: top; padding: 4px 6px; border-bottom: 1px solid #ced6e2; }
th { color: #234c87; } .qtd { width: 13%; text-align: right; }
thead { display: table-header-group; } tr, li, .assinaturas { break-inside: avoid; }
ol { padding-left: 1.4em; margin: 3px 0; } li { padding-left: 2px; margin-bottom: 3px; }
.assinaturas { margin-top: 12px; page-break-inside: avoid; }
.linha { display: inline-block; vertical-align: bottom; width: 46%; margin: 4px 3% 0 0; text-align: center; }
.linha img { display: block; width: 56mm; height: auto; margin: 0 auto; }
.linha span { display: block; border-top: 1px solid #40516a; padding-top: 4px; }
.minuta { padding-top: 24px; }
</style></head><body>
<header><p class="marca">Lory’s Brinquedos</p><h1>${minuta ? "Minuta de contrato" : "Contrato"} de locação de brinquedos</h1>
<p>Festa nº ${texto(festa.id)} · ${texto(situacao)}</p></header>
${pendentes.length ? `<p class="aviso">A preencher antes da assinatura: ${texto(pendentes.join(", "))}.</p>` : ""}
<h2>Partes</h2>
<p><b>Locadora</b> · ${texto(locadora.nome || "A preencher")} · CPF/CNPJ ${texto(locadora.documento || "a preencher")}<br>${texto(locadora.endereco || "Endereço a preencher")}</p>
<p><b>Contratante</b> · ${texto(festa.cliente_nome)} · CPF ${texto(cpf || "a preencher")} · Telefone ${texto(festa.cliente_telefone)}</p>
<h2>Local e período da festa</h2>
<p>${texto(festa.endereco)}</p>
<p>De ${texto(horario(festa.inicio))} até ${texto(horario(festa.fim))} (horário de São Paulo).</p>
<h2>Itens contratados</h2>
<table><thead><tr><th>Brinquedo ou item</th><th>Modelo ou tamanho</th><th class="qtd">Qtd.</th></tr></thead><tbody>${linhas}</tbody></table>
<p>Monitores escalados: ${texto(festa.monitores ?? 0)}</p>
<h2>Pagamento</h2>
<p><b>Valor total</b> · ${reais(total)} &nbsp; <b>Sinal recebido</b> · ${reais(sinal)} &nbsp; <b>Saldo a pagar</b> · ${reais(saldo)}</p>
<p>Forma de pagamento: ${texto(festa.forma_pagamento || "A combinar")}.</p>
<h2>Condições da locação</h2>
<ol>
<li><b>Energia elétrica.</b> Para equipamentos que exigem alimentação em 220 V, o contratante disponibilizará um ponto de 220 V no local indicado. A locadora verificará a compatibilidade antes da montagem.</li>
<li><b>Espaço e piso.</b> O contratante disponibilizará a área combinada, com piso adequado e espaço livre. A locadora verificará as condições do local antes da instalação.</li>
<li><b>Chuva e cancelamento.</b> Havendo chuva, vento ou condições que comprometam a segurança, a atividade será suspensa. Em caso de impedimento ou cancelamento, as partes comunicarão a ocorrência e registrarão por escrito a solução para remarcação ou restituição dos valores, observados os direitos aplicáveis.</li>
<li><b>Danos.</b> As partes registrarão as condições dos itens na entrega e na retirada. Eventuais danos serão documentados e avaliados conforme a causa, distinguindo avarias de desgaste normal.</li>
<li><b>Supervisão das crianças.</b> O contratante indicará um adulto responsável por acompanhar as crianças. A locadora orientará sobre limites e regras de uso e prestará a monitoria contratada.</li>
</ol>
<div class="assinaturas"><p>Local e data da assinatura: __________________________________________</p>
<div class="linha${minuta ? " minuta" : ""}">${minuta ? "" : `<img src="data:image/jpeg;base64,${imagem}" alt="Carimbo e assinatura da locadora">`}<span>Locadora</span></div><div class="linha"><span>Contratante</span></div></div>
</body></html>`;
}
