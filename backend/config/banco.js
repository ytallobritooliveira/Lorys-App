require("dotenv").config();
const { Sequelize } = require("sequelize");

const banco = new Sequelize(process.env.DATABASE_URL, {
  dialect: "postgres",
  logging: false,
  dialectOptions: {
    ssl: { rejectUnauthorized: true },
    enableChannelBinding: true,
  },
});

// Permite que outros arquivos usem esta mesma instância do Sequelize.
module.exports = banco;