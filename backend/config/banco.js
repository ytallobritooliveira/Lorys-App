require("dotenv").config();
const { Sequelize } = require("sequelize");

const url = new URL(process.env.DATABASE_URL);
const testeLocal =
  process.env.NODE_ENV === "test" &&
  ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
const banco = new Sequelize(url.href, {
  dialect: "postgres",
  logging: false,
  dialectOptions: testeLocal
    ? {}
    : { ssl: { rejectUnauthorized: true }, enableChannelBinding: true },
});
module.exports = banco;
