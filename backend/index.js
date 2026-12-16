require("dotenv").config();
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { login, autenticar, renovar, sair } = require("./controllers/authController");
const rotas = require("./routes/gestao");
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "128kb" }));
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Content-Type-Options", "nosniff");
  if (
    ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
    (!req.body || typeof req.body !== "object" || Array.isArray(req.body))
  ) {
    return res.status(400).json({ erro: "Envie um objeto JSON." });
  }
  next();
});
app.get("/", (req, res) =>
  res.send("Olá, mundo! A API da Lory´s está funcionando."),
);
app.post(
  "/login",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    // Esta API possui uma só conta. A proteção funciona também atrás do proxy do Render.
    keyGenerator: () => "administradora",
    message: { erro: "Muitas tentativas. Aguarde 15 minutos." },
  }),
  login,
);
app.post("/sessao/renovar", renovar);
app.post("/sessao/sair", sair);
app.get("/disponibilidade", rateLimit({
  windowMs: 60_000, limit: 240, keyGenerator: () => "calendario-publico",
  message: { erro: "Muitas consultas. Tente novamente em um minuto." },
}), async (req, res) => res.json(await require("./services/calendarioPublico").consultar(req.query)));
app.use("/pedidos", require("./routes/pedidos"));
app.use("/api", autenticar, rotas);
app.use((req, res) => res.status(404).json({ erro: "Rota não encontrada." }));
app.use((err, req, res, next) => {
  if (err.original?.code === "23505")
    return res.status(409).json({ erro: "Esse cadastro já existe." });
  const status = Number.isInteger(err.status) ? err.status : 500;
  if (status >= 500)
    console.error("Falha na API:", err.name, err.original?.code || "");
  const mensagem =
    err.type === "entity.parse.failed"
      ? "JSON inválido."
      : status >= 500
        ? "Falha interna ao processar a solicitação."
        : err.message;
  res.status(status).json({ erro: mensagem, codigo: err.code });
});
if (require.main === module)
  app.listen(process.env.PORT || 3000, () => {
    require("./services/notificacoes").despacharAvisos();
    console.log("API da Lory’s iniciada.");
  });
module.exports = app;
