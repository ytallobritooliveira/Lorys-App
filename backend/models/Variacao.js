const { DataTypes } = require("sequelize");
const banco = require("../config/banco");
const Brinquedo = require("./Brinquedo");

const Variacao = banco.define("Variacao", {
  id: {
    type: DataTypes.BIGINT,
    primaryKey: true,
    autoIncrement: true,
  },
  brinquedo_id: {
    type: DataTypes.BIGINT,
    allowNull: false,
  },
  descricao: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: { notEmpty: true },
  },
  qtd_total: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { isInt: true, min: 0 },
  },
  qtd_manutencao: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    validate: { isInt: true, min: 0 },
  },
  precisa_monitor: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
  categoria: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: "outro",
    validate: {
      isIn: [["inflavel", "barraca", "outro"]],
    },
  },

  ativa: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
}, {
  tableName: "variacao",
  timestamps: false,

  // Cada brinquedo pode ter uma única variação com essa descrição.
  indexes: [
    { unique: true, fields: ["brinquedo_id", "descricao"] },
  ],

  // Esta regra compara dois campos da mesma variação.
  validate: {
    manutencaoDentroDoTotal() {
      if (this.qtd_manutencao > this.qtd_total) {
        throw new Error("A manutenção não pode ultrapassar a quantidade total.");
      }
    },
  },
});

// Um brinquedo tem várias variações. Cada variação pertence a um brinquedo.
Brinquedo.hasMany(Variacao, { foreignKey: "brinquedo_id", as: "variacoes" });
Variacao.belongsTo(Brinquedo, { foreignKey: "brinquedo_id", as: "brinquedo" });

module.exports = Variacao;