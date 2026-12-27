import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { servir } from "../netlify/functions/recibo.mjs";

const chave = randomBytes(32).toString("hex");
process.env.PEDIDOS_API_KEY = chave;
function pedido(tempo, segredo = chave) {
  const instante = String(tempo);
  const prova = createHmac("sha256", segredo).update("recibo-v1:" + instante).digest("hex");
  return new Request("https://exemplo.invalid", {
    method: "POST", headers: { "X-Instante": instante, "X-Prova": prova },
  });
}
test("nega acesso público, prova adulterada e expirada sem consultar a imagem", async () => {
  let leituras = 0;
  const ler = () => ++leituras;
  for (const req of [new Request("https://exemplo.invalid"), pedido(Date.now(), "outra"), pedido(Date.now() - 70000)]) {
    assert.ok([403, 405].includes((await servir(req, ler)).status));
  }
  assert.equal(leituras, 0);
});
test("resposta privada sem cache e indisponibilidade explícita", async () => {
  const r = await servir(pedido(Date.now()), () => Uint8Array.of(1, 2));
  assert.match(r.headers.get("Cache-Control"), /no-store/);
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [1, 2]);
  assert.equal((await servir(pedido(Date.now()), () => null)).status, 503);
});
