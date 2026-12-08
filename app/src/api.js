const base = (
  process.env.EXPO_PUBLIC_API_URL ?? "https://lorys-app.onrender.com"
).replace(/\/$/, "");

export async function requisitar(
  caminho,
  { token, method = "GET", data } = {},
) {
  const controller = new AbortController();
  // O serviço gratuito pode precisar acordar no primeiro acesso do dia.
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const headers = { Accept: "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    if (data !== undefined) headers["Content-Type"] = "application/json";
    const r = await fetch(base + caminho, {
      method,
      headers,
      signal: controller.signal,
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    if (r.status === 204) return null;
    const body = await r
      .json()
      .catch(() => ({ erro: "A API não devolveu a resposta esperada." }));
    if (!r.ok) {
      const e = new Error(body.erro || "A operação falhou.");
      e.status = r.status;
      throw e;
    }
    return body;
  } catch (e) {
    if (e.name === "AbortError" || e instanceof TypeError)
      throw new Error(
        "Falha na conexão com a API. Confira a internet e tente novamente.",
      );
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
