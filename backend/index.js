// Carrega o express e cria a aplicação
const express = require("express");
const app = express();

// Quando o navegador pedir o caminho "/" esta rota responde.
app.get("/", (req, res) => {
    res.send("Olá, mundo! A API da Lory´s está funcionando.");
});

// Usa a porta do ambiente ou, no seu computador, a 3000.
const porta = process.env.PORT || 3000;

app.listen(porta, () => {
    console.log(`API rodando na porta ${porta}`);
});