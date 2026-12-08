// Execute na raiz: node .\backend\prever-site.js
// A prévia usa o mesmo banco do app. Cada envio aceito grava um pedido pendente.
const path = require("node:path");
const { once } = require("node:events");
const { randomBytes } = require("node:crypto");
const express = require("express");
require("dotenv").config({ path: path.join(__dirname, ".env") });
process.env.PEDIDOS_API_KEY = randomBytes(32).toString("hex");
const api = require("./index");
const banco = require("./config/banco");

const servidores = [];
async function iniciar(app) {
  const servidor = app.listen(0, "127.0.0.1");
  servidores.push(servidor);
  await once(servidor, "listening");
  return "http://127.0.0.1:" + servidor.address().port;
}

async function executar() {
  process.env.LORYS_API_URL = await iniciar(api);
  const { default: pedidos } = await import("../netlify/functions/pedidos.mjs");
  const site = express();

  // Este adaptador entrega à mesma função usada na Netlify um Request padrão.
  site.all("/.netlify/functions/pedidos", express.raw({ type: "*/*", limit: "32kb" }), async (req, res) => {
    const request = new Request(new URL(req.originalUrl, "http://" + req.get("host")), {
      method: req.method,
      headers: req.headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : req.body,
    });
    const resposta = await pedidos(request, { ip: "127.0.0.1" });
    res.status(resposta.status).set(Object.fromEntries(resposta.headers)).send(await resposta.text());
  });
  site.use(express.static(path.join(__dirname, "../site")));
  const endereco = await iniciar(site);
  console.log("Abra no navegador deste PC: " + endereco + "/#contato");
  console.log("Pedidos enviados aqui entram na agenda do banco configurado. Ctrl+C encerra a prévia.");
}

async function encerrar() {
  await Promise.all(servidores.map((s) => new Promise((ok) => s.close(ok))));
  await banco.close();
}
process.once("SIGINT", encerrar);
process.once("SIGTERM", encerrar);
executar().catch(async (erro) => {
  console.error("Falha ao abrir a prévia:", erro.message);
  process.exitCode = 1;
  await encerrar();
});
