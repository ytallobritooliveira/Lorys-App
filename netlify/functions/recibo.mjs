import { createHmac, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";

// A imagem só existe no armazenamento privado. A função não recebe o JWT da dona.
export default async function recibo(req) {
  return servir(req, () => getStore("documentos-privados").get("recibo-v1", { type: "arrayBuffer" }));
}

export async function servir(req, ler) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const falha = status => new Response(null, { status, headers });
  if (req.method !== "POST") return falha(405);
  const chave = process.env.PEDIDOS_API_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(chave)) return falha(503);
  const instante = req.headers.get("X-Instante") || "";
  const prova = req.headers.get("X-Prova") || "";
  if (!/^\d{13}$/.test(instante) || Math.abs(Date.now() - Number(instante)) > 60000 ||
      !/^[a-f0-9]{64}$/.test(prova)) return falha(403);
  const esperado = createHmac("sha256", chave).update("recibo-v1:" + instante).digest();
  if (!timingSafeEqual(esperado, Buffer.from(prova, "hex"))) return falha(403);
  try {
    const bytes = await ler();
    if (!bytes) return falha(503);
    return new Response(bytes, { headers: { ...headers, "Content-Type": "image/jpeg" } });
  } catch {
    return falha(503);
  }
}
