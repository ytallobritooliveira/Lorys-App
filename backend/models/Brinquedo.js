const { DataTypes } = require("sequelize");
const banco = require("../config/banco");

const Brinquedo = banco.define("Brinquedo", {
  id: {
    type: DataTypes.BIGINT,
    primaryKey: true,
    autoIncrement: true,
  },
  nome: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: { notEmpty: true },
  },
}, {
  tableName: "brinquedo",
  timestamps: false,
});

module.exports = Brinquedo;