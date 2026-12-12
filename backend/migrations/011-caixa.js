async function up({ context: banco }) {
  await banco.transaction(async (transaction) => {
    await banco.query(
      `
      LOCK TABLE agendamento IN SHARE ROW EXCLUSIVE MODE;
      ALTER TABLE despesas ADD COLUMN chave_criacao uuid UNIQUE;
      CREATE INDEX despesas_data ON despesas(data);
      -- Guardamos nome e referência como estavam no lançamento, inclusive se a festa for excluída.
      CREATE TABLE movimento_festa (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        festa_id bigint NOT NULL,
        cliente text NOT NULL,
        origem text NOT NULL,
        forma text NOT NULL,
        tipo text NOT NULL CHECK (tipo IN ('Sinal','Pagamento','Ajuste de recebimento')),
        valor integer NOT NULL CHECK (valor <> 0),
        data date
      );
      CREATE INDEX movimentos_data ON movimento_festa(data);

      -- O cadastro antigo dizia quanto foi recebido, mas não guardava o dia do pagamento.
      INSERT INTO movimento_festa (festa_id,cliente,origem,forma,tipo,valor)
      SELECT a.id,a.cliente_nome,a.origem,a.forma_pagamento,p.tipo,p.valor
        FROM agendamento a CROSS JOIN LATERAL (VALUES
          ('Sinal',a.sinal_centavos),
          ('Pagamento',CASE WHEN a.pago THEN a.valor_total_centavos-a.sinal_centavos ELSE 0 END)
        ) p(tipo,valor) WHERE p.valor > 0;

      CREATE FUNCTION registrar_caixa_festa() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        anterior integer := 0;
        diferenca integer;
        novo_sinal integer;
      BEGIN
        IF TG_OP = 'UPDATE' THEN
          anterior := CASE WHEN OLD.pago THEN OLD.valor_total_centavos ELSE OLD.sinal_centavos END;
        END IF;
        diferenca := (CASE WHEN NEW.pago THEN NEW.valor_total_centavos ELSE NEW.sinal_centavos END) - anterior;
        novo_sinal := greatest(0, least(diferenca, NEW.sinal_centavos - anterior));
        -- Uma edição comum ou uma repetição da gravação produz diferença zero.
        INSERT INTO movimento_festa(festa_id,cliente,origem,forma,tipo,valor,data)
        SELECT NEW.id,NEW.cliente_nome,NEW.origem,NEW.forma_pagamento,p.tipo,p.valor,
               nullif(current_setting(p.config, true), '')::date
          FROM (VALUES
            ('Sinal',novo_sinal,'lorys.data_sinal'),
            (CASE WHEN diferenca < 0 THEN 'Ajuste de recebimento' ELSE 'Pagamento' END,
             diferenca-novo_sinal,'lorys.data_pagamento')
          ) p(tipo,valor,config) WHERE p.valor <> 0;
        RETURN NEW;
      END $$;
      CREATE TRIGGER caixa_festa AFTER INSERT OR UPDATE OF valor_total_centavos,sinal_centavos,pago
        ON agendamento FOR EACH ROW EXECUTE FUNCTION registrar_caixa_festa();
    `,
      { transaction },
    );
  });
}
module.exports = { up };
