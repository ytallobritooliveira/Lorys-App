const { createHmac, createHash } = require("node:crypto");
const { exigir } = require("./dados");

// Confere a imagem original para não imprimir uma página de erro ou outro documento.
const original = "17fc3caeb86877db0b1cda9a772c9c4982c249b8cd643ccd9579e14aa77a6b7a";
async function carregarMarca() {
  const chave = process.env.PEDIDOS_API_KEY || "";
  const aviso = "Não foi possível carregar o carimbo e a assinatura. Tente novamente.";
  exigir(/^[a-f0-9]{64}$/i.test(chave), aviso, 503);
  const instante = String(Date.now());
  const prova = createHmac("sha256", chave).update("recibo-v1:" + instante).digest("hex");
  try {
    const r = await fetch("https://lorysbrinquedos.com.br/.netlify/functions/recibo", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { "X-Instante": instante, "X-Prova": prova },
    });
    if (r.ok && r.headers.get("Content-Type") === "image/jpeg") {
      const bytes = Buffer.from(await r.arrayBuffer());
      if (createHash("sha256").update(bytes).digest("hex") === original) {
        return bytes.toString("base64");
      }
    }
  } catch { /* A falha transitória não deve produzir um recibo sem assinatura. */ }
  exigir(false, aviso, 503);
}
module.exports = { carregarMarca };
