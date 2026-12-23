// Só esta função e a API conhecem a chave. O site chama esta função no próprio domínio.
const resposta = (dados, status, extras = {}) => Response.json(dados, {
  status, headers: { "Cache-Control": "no-store", ...extras },
});

export default async function pedidos(req, contexto) {
  return encaminhar(req, contexto, false);
}
export async function encaminhar(req, contexto, calendario) {
  const post = req.method === "POST";
  if (calendario && req.method !== "GET") return resposta({ erro: "Use GET." }, 405, { Allow: "GET" });
  if (!post && req.method !== "GET") {
    return resposta({ erro: "Método indisponível." }, 405, { Allow: "GET, POST" });
  }
  const origem = req.headers.get("Origin");
  if (origem && origem !== new URL(req.url).origin) {
    return resposta({ erro: "Origem inválida." }, 403);
  }
  const chave = process.env.PEDIDOS_API_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(chave)) {
    return resposta({ erro: "Os pedidos estão temporariamente indisponíveis." }, 503);
  }
  const headers = calendario ? {} : { "X-API-Key": chave };
  let body;
  if (post) {
    if (req.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") {
      return resposta({ erro: "Envie os dados do formulário." }, 415);
    }
    const limite = 32 * 1024;
    if (Number(req.headers.get("Content-Length")) > limite) {
      return resposta({ erro: "O pedido é muito grande." }, 413);
    }
    const bytes = await req.arrayBuffer();
    if (bytes.byteLength > limite) return resposta({ erro: "O pedido é muito grande." }, 413);
    body = bytes;
    headers["Content-Type"] = "application/json";
    if (contexto.ip) headers["X-Pedidos-IP"] = contexto.ip;
  }
  const base = process.env.LORYS_API_URL || "https://lorys-app.onrender.com";
  try {
    const destino = new URL(calendario ? "/disponibilidade" : post ? "/pedidos" : "/pedidos/catalogo", base);
    if (calendario) destino.search = new URL(req.url).search;
    const r = await fetch(destino, {
      method: req.method, headers, body, redirect: "error", signal: AbortSignal.timeout(45_000),
    });
    if (r.status === 401 || r.status === 403 || r.status >= 500) {
      return resposta({ erro: "A agenda está indisponível. Tente novamente em instantes." }, 503);
    }
    const espera = r.headers.get("Retry-After");
    const dados = await r.json();
    // A proteção também vale para clientes que ainda tenham o JavaScript antigo.
    if (post && r.ok) {
      const pedido = JSON.parse(new TextDecoder().decode(body));
      const chave = pedido?.chave_criacao;
      const esperado = typeof chave === "string" && "LY-" + chave.replaceAll("-", "").slice(0, 12).toUpperCase();
      if (r.status !== 202 || !esperado || !/^LY-[0-9A-F]{12}$/.test(esperado) || dados?.protocolo !== esperado) {
        return resposta({ erro: "Não foi possível confirmar o pedido. Tente novamente." }, 503);
      }
    }
    return resposta(dados, r.status, espera ? { "Retry-After": espera } : {});
  } catch {
    // Uma resposta pode se perder depois da gravação. O site repete o mesmo identificador.
    return resposta({ erro: "A agenda demorou para responder. Tente novamente em instantes." }, 503);
  }
}
