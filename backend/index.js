// Carrega o express e cria a aplicação
const express = require("express");
const app = express();

const { rateLimit } = require("express-rate-limit");
const { login } = require("./controllers/authController");

// Permite ao Express ler o JSON com e-mail e senha.
app.use(express.json({ limit: "16kb" }));

const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos, em milissegundos.
  limit: 10,
  skipSuccessfulRequests: true, // Login bem-sucedido sai da contagem.
  message: { erro: "Muitas tentativas. Tente novamente mais tarde." },
});

// Primeiro passa pelo limite de tentativas. Depois executa o controller.
app.post("/login", limiteLogin, login);

// Quando o navegador pedir o caminho "/" esta rota responde.
app.get("/", (req, res) => {
    res.send("Olá, mundo! A API da Lory´s está funcionando.");
});

// Usa a porta do ambiente ou, no seu computador, a 3000.
const porta = process.env.PORT || 3000;

app.listen(porta, () => {
    console.log(`API rodando na porta ${porta}`);
});