// Rode a partir da raiz: node .\backend\testar-pedido-site.js
// Só gravamos o pedido depois que você digita ENVIAR no terminal.
const path = require("node:path");
const { randomBytes, randomUUID } = require("node:crypto");
const { createInterface } = require("node:readline/promises");
require("dotenv").config({ path: path.join(__dirname, ".env") });

// Esta cópia da API escuta só neste PC. A chave de teste existe só neste processo.
process.env.PEDIDOS_API_KEY = randomBytes(32).toString("hex");
const app = require("./index");
const banco = require("./config/banco");
const estoque = require("./services/estoque");
const { consultarDisponibilidade } = require("./repositories/estoqueRepository");

async function simular() {
  const dia = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const inicio = new Date(dia + "T14:00:00-03:00");
  const fim = new Date(dia + "T16:00:00-03:00");
  const variacoes = await estoque.listar();
  let escolha;
  for (const v of variacoes) {
    if (!v.ativa || v.qtd_total <= v.qtd_manutencao) continue;
    const saldo = await consultarDisponibilidade(v.id, { inicio, fim });
    if (saldo.disponiveis > 0) {
      escolha = v;
      break;
    }
  }
  if (!escolha) throw new Error("Nenhum item disponível amanhã das 14h às 16h.");
  const dataBR = dia.split("-").reverse().join("/");
  console.log(`A agenda receberá "Teste do site" em ${dataBR}, das 14h às 16h.`);
  console.log(`Item: 1 × ${escolha.nome} · ${escolha.descricao}. Situação: pendente.`);
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  let resposta;
  try {
    resposta = await terminal.question("Para criar essa festa de teste, digite ENVIAR: ");
  } finally {
    terminal.close();
  }
  if (resposta.trim().toUpperCase() !== "ENVIAR") {
    console.log("Teste cancelado.");
    return;
  }
  // Usa o mesmo banco configurado no backend e passa pela rota HTTP do site.
  const servidor = app.listen(0, "127.0.0.1");
  try {
    await require("node:events").once(servidor, "listening");
    const r = await fetch("http://127.0.0.1:" + servidor.address().port + "/pedidos", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": process.env.PEDIDOS_API_KEY },
      body: JSON.stringify({
        chave_criacao: randomUUID(),
        cliente_nome: "Teste do site",
        cliente_telefone: "11900000000",
        endereco: "Endereço fictício de teste",
        inicio, fim,
        itens: [{ variacao_id: escolha.id, quantidade: 1 }],
      }),
    });
    const resultado = await r.json();
    if (!r.ok) throw new Error(resultado.erro || "Falha ao enviar o pedido.");
    console.log(`Pedido recebido. Toque em Recarregar no app e selecione ${dataBR}.`);
  } finally {
    await new Promise((resolve) => servidor.close(resolve));
  }
}

simular().catch((erro) => {
  console.error("Teste interrompido:", erro.message);
  process.exitCode = 1;
}).finally(() => banco.close());
