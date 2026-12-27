// Execução contra PostgreSQL local descartável com as migrações já aplicadas.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const url = new URL(process.env.DATABASE_URL || "http://invalido/");
if (
  process.env.NODE_ENV !== "test" ||
  !["127.0.0.1", "localhost"].includes(url.hostname) ||
  !url.pathname.endsWith("_test")
) {
  throw new Error(
    "Use NODE_ENV=test e um banco local descartável com nome terminado em _test.",
  );
}
const app = require("../index");
const banco = require("../config/banco");
const bcrypt = require("bcryptjs");
const { linhas } = require("../services/dados");
test("API de gestão com PostgreSQL", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((ok) => server.once("listening", ok));
  const base = "http://127.0.0.1:" + server.address().port;
  t.after(async () => {
    await new Promise((ok) => server.close(ok));
    await banco.close();
  });
  const senha = randomUUID(),
    email = "teste@lorys.invalid";
  assert.equal(
    (await linhas("SELECT id FROM usuario")).length,
    0,
    "Use um banco de testes novo.",
  );
  await linhas(
    "INSERT INTO usuario(email,senha_hash) VALUES($1,$2) RETURNING id",
    [email, await bcrypt.hash(senha, 4)],
  );
  let token;
  async function req(method, path, p, auth = token) {
    const headers = {};
    if (auth) headers.Authorization = "Bearer " + auth;
    if (p !== undefined) headers["Content-Type"] = "application/json";
    const r = await fetch(base + path, {
      method,
      headers,
      body: p === undefined ? undefined : JSON.stringify(p),
    });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  }
  async function ok(method, path, p) {
    const r = await req(method, path, p);
    assert.ok(r.status < 300, JSON.stringify(r));
    return r.body;
  }
  const estoque = "/api/estoque",
    agenda = "/api/agendamentos";
  const modelo = {
    nome: "Barraca de teste",
    descricao: "Pipoca",
    categoria: "barraca",
    ativa: true,
    qtd_total: 1,
    qtd_manutencao: 0,
    precisa_monitor: true,
  };
  let v, outro, original, vencedora;
  const festa = (
    vid,
    ini = "2190-05-10T10:00:00-03:00",
    fim = "2190-05-10T14:00:00-03:00",
  ) => ({
    chave_criacao: randomUUID(),
    cliente_nome: "Teste de festa",
    cliente_telefone: "11900000000",
    endereco: "Rua fictícia, 20",
    inicio: ini,
    fim,
    status: "confirmado",
    itens: [{ variacao_id: vid, quantidade: 1 }],
  });
  await t.test(
    "login, token adulterado, respostas privadas e credenciais erradas",
    async () => {
      assert.equal((await req("GET", estoque)).status, 401);
      assert.equal(
        (await req("GET", agenda + "?mes=2190-05", undefined, "nao-e-token"))
          .status,
        401,
      );
      assert.equal(
        (await req("POST", "/login", { email, senha: "errada" })).status,
        401,
      );
      token = (await ok("POST", "/login", { email, senha })).token;
      assert.ok(token);
    },
  );
  await t.test("cadastro e validação das variações", async () => {
    const catalogo = await ok("GET", estoque);
    assert.equal(catalogo.length, 32);
    assert.ok(catalogo.every(item => item.qtd_total === 0));
    const fliperamas = catalogo.filter(item => item.nome === "Fliperama");
    assert.deepEqual(fliperamas.map(item => item.descricao).sort(), ["32 polegadas", "Padrão"]);
    const grande = fliperamas.find(item => item.descricao === "32 polegadas");
    await ok("PUT", estoque + "/" + grande.id, { ...grande, qtd_total: 1 });
    await require("../migrations/014-fliperama-32").up({ context: banco });
    const futebol = catalogo.find(item => item.descricao === "8 × 4 m");
    await ok("PUT", estoque + "/" + futebol.id, { ...futebol, descricao: "8 x 4 metros", qtd_total: 3, qtd_manutencao: 1 });
    await require("../migrations/008-importar-catalogo").up({ context: banco });
    const reaplicado = await ok("GET", estoque);
    assert.equal(reaplicado.length, catalogo.length);
    assert.equal(reaplicado.find(item => item.id === grande.id).qtd_total, 1);
    assert.equal(reaplicado.find(v => v.id === futebol.id).qtd_manutencao, 1);
    assert.equal(reaplicado.find(v => v.id === futebol.id).qtd_total, 3);
    v = await ok("POST", estoque, modelo);
    outro = await ok("POST", estoque, {
      ...modelo,
      nome: "Kit",
      descricao: "Mesa",
      categoria: "outro",
      qtd_total: 2,
      precisa_monitor: false,
    });
    assert.equal((await req("POST", estoque, modelo)).status, 409);
    assert.equal(
      (await req("PUT", estoque + "/" + v.id, { ...v, qtd_manutencao: 2 }))
        .status,
      400,
    );
    assert.equal((await ok("GET", estoque)).length, catalogo.length + 2);
  });
  await t.test("lista privada de pendentes atravessa meses e acompanha as decisões", async () => {
    const rota = "/api/pendentes";
    assert.equal((await req("GET", rota, undefined, null)).status, 401);
    assert.deepEqual(await ok("GET", rota), []);
    const maio = await ok("POST", agenda, {
      ...festa(v.id, "2180-05-01T10:00:00-03:00", "2180-05-01T14:00:00-03:00"),
      status: "pendente",
    });
    const abril = await ok("POST", agenda, {
      ...festa(v.id, "2180-04-29T10:00:00-03:00", "2180-04-29T14:00:00-03:00"),
      status: "pendente",
    });
    const lista = () => ok("GET", rota);
    assert.deepEqual((await lista()).map((p) => p.id), [abril.id, maio.id]);
    await ok("PATCH", agenda + "/" + abril.id + "/status", { status: "confirmado", versao: abril.versao });
    assert.deepEqual((await lista()).map((p) => p.id), [maio.id]);
    await ok("PATCH", agenda + "/" + maio.id + "/status", { status: "cancelado", versao: maio.versao });
    assert.deepEqual(await lista(), []);
  });
  await t.test(
    "criar, sugerir monitores, repetir envio e editar sem se bloquear",
    async () => {
      const p = festa(v.id);
      original = await ok("POST", agenda, p);
      assert.equal(original.monitores, 1);
      const recibo = agenda + "/" + original.id + "/recibo?versao=" + original.versao;
      assert.equal((await req("GET", recibo, undefined, null)).status, 401);
      assert.equal((await req("GET", recibo)).status, 409);
      const contrato = recibo.replace("/recibo?", "/contrato?");
      assert.equal((await req("GET", contrato, undefined, null)).status, 401);
      assert.equal((await req("GET", contrato)).status, 409);
      assert.equal((await ok("POST", agenda, p)).id, original.id);
      const antiga = original;
      original = await ok("PUT", agenda + "/" + original.id, {
        ...original,
        monitores: 3,
        observacoes: "Levar lona",
      });
      assert.equal(original.monitores, 3);
      assert.equal(
        (await req("PUT", agenda + "/" + original.id, antiga)).status,
        409,
      );
      assert.equal((await ok("GET", agenda + "?mes=2190-05")).length, 1);
      assert.equal(
        (await ok("GET", agenda + "/" + original.id)).observacoes,
        "Levar lona",
      );
    },
  );
  await t.test(
    "manutenção, arquivamento e redução que afetariam festa confirmada",
    async () => {
      for (const patch of [
        { qtd_manutencao: 1 },
        { ativa: false },
        { qtd_total: 0 },
      ]) {
        assert.equal(
          (await req("PUT", estoque + "/" + v.id, { ...v, ...patch })).status,
          409,
        );
      }
    },
  );
  await t.test(
    "1h59 bloqueia; 2h libera; terceira festa é permitida",
    async () => {
      const novo = (h, f) =>
        festa(
          v.id,
          "2190-05-10T" + h + ":00-03:00",
          "2190-05-10T" + f + ":00-03:00",
        );
      const r = await req("POST", agenda, novo("15:59", "18:00"));
      assert.equal(r.status, 409);
      assert.match(r.body.erro, /Pipoca/);
      await ok("POST", agenda, novo("16:00", "18:00"));
      await ok("POST", agenda, novo("20:00", "22:00"));
    },
  );
  await t.test(
    "itens de uso diário, sobra de unidades e edição atômica",
    async () => {
      const primeiro = await ok("POST", agenda, festa(outro.id));
      const noite = festa(
        outro.id,
        "2190-05-10T20:00:00-03:00",
        "2190-05-10T21:00:00-03:00",
      );
      await ok("POST", agenda, noite);
      assert.equal(
        (await req("POST", agenda, { ...noite, chave_criacao: randomUUID() }))
          .status,
        409,
      );
      assert.equal(
        (
          await req("PUT", agenda + "/" + primeiro.id, {
            ...primeiro,
            itens: [...primeiro.itens, { variacao_id: v.id, quantidade: 1 }],
          })
        ).status,
        409,
      );
      assert.equal(
        (await ok("GET", agenda + "/" + primeiro.id)).itens.length,
        1,
      );
    },
  );
  await t.test(
    "dois pendentes disputam a mesma unidade; repetição e cancelamento",
    async () => {
      const p = {
        ...festa(
          v.id,
          "2190-05-11T10:00:00-03:00",
          "2190-05-11T14:00:00-03:00",
        ),
        status: "pendente",
      };
      const a = await ok("POST", agenda, p),
        b = await ok("POST", agenda, { ...p, chave_criacao: randomUUID() });
      const resultados = await Promise.all(
        [a, b].map((x) =>
          req("PATCH", agenda + "/" + x.id + "/status", {
            status: "confirmado",
            versao: x.versao,
          }),
        ),
      );
      assert.deepEqual(resultados.map((r) => r.status).sort(), [200, 409]);
      vencedora = resultados.find((r) => r.status === 200).body;
      assert.equal(
        (
          await ok("PATCH", agenda + "/" + vencedora.id + "/status", {
            status: "confirmado",
            versao: 1,
          })
        ).versao,
        vencedora.versao,
      );
      const perdedora = a.id === vencedora.id ? b : a;
      assert.equal(
        (await ok("GET", agenda + "/" + perdedora.id)).status,
        "pendente",
      );
      await ok("PATCH", agenda + "/" + vencedora.id + "/status", {
        status: "cancelado",
        versao: vencedora.versao,
      });
      assert.equal(
        (
          await ok("PATCH", agenda + "/" + perdedora.id + "/status", {
            status: "confirmado",
            versao: perdedora.versao,
          })
        ).status,
        "confirmado",
      );
    },
  );
  await t.test(
    "consulta mensal inclui virada do mês e exclusão com versão",
    async () => {
      const a = await ok(
        "POST",
        agenda,
        festa(v.id, "2190-05-31T22:00:00-03:00", "2190-06-01T01:00:00-03:00"),
      );
      assert.ok(
        (await ok("GET", agenda + "?mes=2190-06")).some((x) => x.id === a.id),
      );
      assert.equal(
        (await req("DELETE", agenda + "/" + a.id, { versao: 99 })).status,
        409,
      );
      await ok("DELETE", agenda + "/" + a.id, { versao: a.versao });
      assert.equal((await req("GET", agenda + "/" + a.id)).status, 404);
    },
  );
  await t.test(
    "manutenção e arquivamento de variação livre e preservação do histórico",
    async () => {
      let livre = await ok("POST", estoque, { ...modelo, descricao: "Crepe" });
      livre = await ok("PUT", estoque + "/" + livre.id, {
        ...livre,
        qtd_manutencao: 1,
      });
      assert.equal((await req("POST", agenda, festa(livre.id))).status, 409);
      livre = await ok("PUT", estoque + "/" + livre.id, {
        ...livre,
        qtd_manutencao: 0,
      });
      const a = await ok(
        "POST",
        agenda,
        festa(
          livre.id,
          "2020-02-01T10:00:00-03:00",
          "2020-02-01T14:00:00-03:00",
        ),
      );
      livre = await ok("PUT", estoque + "/" + livre.id, { ...livre, ativa: false });
      assert.equal(
        (await ok("GET", agenda + "/" + a.id)).itens[0].descricao,
        "Crepe",
      );
      assert.equal((await req("POST", agenda, festa(livre.id))).status, 409);
      assert.equal((await req("DELETE", estoque + "/" + v.id, { versao: v.versao })).status, 409);
      assert.equal((await req("DELETE", estoque + "/" + livre.id, { versao: livre.versao + 99 })).status, 409);
      await ok("DELETE", estoque + "/" + livre.id, { versao: livre.versao });
      assert.ok(!(await ok("GET", estoque)).some(i => i.id === livre.id));
      assert.equal((await ok("GET", agenda + "/" + a.id)).itens[0].variacao_id, livre.id);
      const historico = await ok("PUT", agenda + "/" + a.id, { ...a, observacoes: "Contato corrigido" });
      assert.equal(historico.itens[0].variacao_id, livre.id);
      assert.equal((await req("PUT", agenda + "/" + a.id, {
        ...historico, inicio: "2190-07-01T12:00:00-03:00", fim: "2190-07-01T14:00:00-03:00",
      })).status, 409);
      const nova = await ok("POST", estoque, { ...modelo, descricao: "Crepe", qtd_total: 0 });
      assert.notEqual(nova.id, livre.id);
    },
  );
  await t.test("pedidos do site entram na agenda e disputam estoque só na confirmação", async (t) => {
    const expoPushToken = "ExpoPushToken[teste-do-site]";
    await ok("PUT", "/api/notificacoes/aparelho", { expoPushToken });
    const encaminhar = globalThis.fetch;
    const avisos = [];
    const { despacharAvisos } = require("../services/notificacoes");
    let liberarExpo, sinalizarExpo;
    const expoPendente = new Promise(resolve => { liberarExpo = resolve; });
    const entrouNoExpo = new Promise(resolve => { sinalizarExpo = resolve; });
    t.mock.method(globalThis, "fetch", async (url, opcoes) => {
      if (String(url) !== "https://exp.host/--/api/v2/push/send") return encaminhar(url, opcoes);
      const [aviso] = JSON.parse(opcoes.body);
      // Outra conexão só consegue ver o pedido e seus itens depois do commit.
      const itensGravados = await linhas(
        "SELECT variacao_id FROM item_agendamento WHERE agendamento_id=$1", [aviso.data.pedidoId],
      );
      avisos.push({ aviso, itensGravados });
      if (avisos.length === 1) {
        sinalizarExpo();
        await expoPendente;
      }
      if (avisos.length === 2) return new Response(null, { status: 503 });
      return Response.json({ data: [{ status: "ok", id: "ticket-de-teste" }] });
    });
    const chave = require("node:crypto").randomBytes(32).toString("hex");
    const origem = "https://lorysbrinquedos.com.br";
    const rota = base + "/pedidos";
    const enviar = (p, segredo = chave, site = origem) => fetch(rota, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": segredo, Origin: site },
      body: JSON.stringify(p),
    });
    const p = {
      // Em São Paulo o fim é 23h59 do dia 15, mesmo já sendo dia 16 em UTC.
      ...festa(v.id, "2190-06-15T14:00:00-03:00", "2190-06-16T02:59:00Z"),
      status: "confirmado", origem: "manual", pago: true, valor_total_centavos: 9000,
      cliente_email: "contato@example.invalid", observacoes: "Interfone 2",
      itens: [{ variacao_id: v.id, quantidade: 1, preco_unitario_centavos: 5000 }],
    };
    delete process.env.PEDIDOS_API_KEY;
    assert.equal((await enviar(p)).status, 503);
    process.env.PEDIDOS_API_KEY = chave;
    process.env.LORYS_API_URL = base;
    const { default: pelaNetlify } = await import("../../netlify/functions/pedidos.mjs");
    const urlFormulario = origem + "/.netlify/functions/pedidos";
    const ponte = (metodo, corpo, ip = "192.0.2.10") => pelaNetlify(new Request(urlFormulario, {
      method: metodo, headers: { Origin: origem, "Content-Type": "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    }), { ip });
    const ultimaUnidade = await ok("POST", estoque, { ...modelo, descricao: "Uma em operação", qtd_total: 3, qtd_manutencao: 2 });
    const catalogo = await (await ponte("GET")).json();
    assert.deepEqual(catalogo.filter(i => i.nome === "Fliperama").map(i => i.descricao), ["32 polegadas"]);
    assert.equal(catalogo.find(i => i.id === ultimaUnidade.id).permite_quantidade, false);
    assert.equal(catalogo.find(i => i.descricao === "8 x 4 metros").permite_quantidade, true);
    assert.ok(catalogo.some((i) => i.id === String(v.id)));
    assert.ok(catalogo.every((i) => Object.keys(i).sort().join() === "descricao,id,nome,permite_quantidade"));
    assert.ok(!catalogo.some((i) => i.descricao === "Crepe")); // arquivada no teste anterior
    assert.equal((await ponte("PUT")).status, 405);
    assert.equal((await pelaNetlify(new Request(urlFormulario, {
      headers: { Origin: "https://outro.example" },
    }), {})).status, 403);
    assert.equal((await ponte("POST", { ...p, cliente_email: "inválido" })).status, 400);
    assert.equal((await enviar(p, "")).status, 401);
    assert.equal((await enviar(p, chave, "https://invalido.example")).status, 403);
    const preflight = await fetch(rota, { method: "OPTIONS", headers: { Origin: origem } });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), origem);
    const spam = await enviar({ ...p, website: "preenchido" });
    assert.equal(spam.status, 422);
    assert.deepEqual(Object.keys(await spam.json()).sort(), ["codigo", "erro"]);
    const automatico = await ponte("POST", { ...p, website: "https://exemplo.invalid" });
    assert.equal(automatico.status, 422);
    assert.equal((await automatico.json()).codigo, "REVER_FORMULARIO");
    const invalido = await enviar({ ...p, itens: [{ variacao_id: v.id, quantidade: 0 }] });
    assert.equal(invalido.status, 400);
    assert.equal((await enviar({ ...p, inicio: "2020-01-01T10:00Z" })).status, 400);
    for (const fim of ["2190-06-16T00:00:00-03:00", "2190-06-16T01:00:00-03:00", "2190-06-16T03:01:00Z"]) {
      const r = await ponte("POST", { ...p, inicio: "2190-06-16T01:00:00Z", fim });
      assert.equal(r.status, 400);
      assert.match((await r.json()).erro, /mesmo dia/);
    }
    const doDia = async () => (await ok("GET", agenda + "?mes=2190-06"))
      .filter((a) => a.inicio.startsWith("2190-06-15"));
    assert.equal((await doDia()).length, 0);
    assert.equal(avisos.length, 0);

    // Reenvio concorrente da mesma chave de criação após uma falha de rede.
    const respostas = Promise.all([ponte("POST", p), ponte("POST", p)]);
    // Um push parado no Expo não pode segurar a confirmação HTTP ao cliente.
    const limite = setTimeout(liberarExpo, 3000);
    let prazoVencido = false;
    const vigia = setTimeout(() => { prazoVencido = true; }, 2900);
    let repetidos;
    try {
      [repetidos] = await Promise.all([respostas, entrouNoExpo]);
      assert.equal(prazoVencido, false, "O HTTP esperou o Expo");
    } finally {
      clearTimeout(limite);
      clearTimeout(vigia);
      liberarExpo();
    }
    await despacharAvisos();
    const protocolo = "LY-" + p.chave_criacao.replaceAll("-", "").slice(0, 12).toUpperCase();
    for (const r of repetidos) {
      assert.equal(r.status, 202);
      assert.deepEqual(await r.json(), { mensagem: "Pedido recebido para análise.", protocolo });
    }
    const [primeiro] = await doDia();
    const visivel = (await ok("GET", "/api/pendentes")).filter(a => a.protocolo === protocolo);
    assert.deepEqual(visivel.map(a => a.id), [primeiro.id]);
    const outroPayload = await enviar({ ...p, endereco: "Outro endereço" });
    assert.equal(outroPayload.status, 409);
    assert.equal((await outroPayload.json()).codigo, "PEDIDO_PROCESSADO");
    assert.equal(avisos.length, 1, "Dois envios do mesmo pedido geram um aviso.");
    assert.equal(avisos[0].itensGravados.length, 1);
    assert.equal(avisos[0].aviso.data.pedidoId, String(primeiro.id));
    assert.equal(avisos[0].aviso.to, expoPushToken);
    assert.equal(avisos[0].aviso.channelId, "pedidos");
    assert.equal((await doDia()).length, 1);
    assert.equal(primeiro.origem, "site");
    assert.ok((await ok("GET", "/api/pendentes")).some((a) => a.id === primeiro.id && a.origem === "site"));
    assert.equal(primeiro.status, "pendente");
    assert.equal(primeiro.observacoes, "E-mail: contato@example.invalid\nInterfone 2");
    assert.equal(primeiro.pago, false);
    assert.equal(primeiro.valor_total_centavos, null);
    assert.equal(primeiro.itens[0].preco_unitario_centavos, null);

    assert.equal((await enviar({ ...p, chave_criacao: randomUUID() })).status, 202);
    await despacharAvisos();
    const [retentar] = await linhas("SELECT * FROM aviso_pedido");
    assert.equal(retentar.tentativas, 1);
    const pendentes = await doDia();
    assert.equal(avisos.length, 2, "O segundo pedido foi salvo apesar do HTTP 503 do Expo.");
    assert.equal(pendentes.length, 2);
    await linhas("UPDATE aviso_pedido SET proxima_tentativa=now() RETURNING pedido_id");
    await despacharAvisos();
    assert.equal(avisos.length, 3);
    assert.equal((await linhas("SELECT * FROM aviso_pedido")).length, 0);
    const resultados = await Promise.all(pendentes.map((a) =>
      req("PATCH", agenda + "/" + a.id + "/status", { status: "confirmado", versao: a.versao })
    ));
    assert.deepEqual(resultados.map((r) => r.status).sort(), [200, 409]);
    const lotado = await enviar({ ...p, chave_criacao: randomUUID() });
    assert.equal(lotado.status, 409);
    assert.deepEqual(await lotado.json(), { erro: "Um dos itens está indisponível nesse horário." });
    const restante = (await doDia()).find((a) => a.status === "pendente");
    const recusado = await ok("PATCH", agenda + "/" + restante.id + "/status", {
      status: "cancelado", versao: restante.versao,
    });
    assert.equal(recusado.status, "cancelado");
    // Um reenvio depois de aceitar ou recusar não pode fingir que criou uma nova pendência.
    const decidido = await enviar(p);
    assert.equal(decidido.status, 409);
    assert.equal((await decidido.json()).codigo, "PEDIDO_PROCESSADO");
    assert.equal((await doDia()).length, 2);
    assert.equal(avisos.length, 3, "Pedidos bloqueados e decisões da dona não geram aviso de criação.");

    for (let i = 0; i < 10; i++) {
      assert.equal((await ponte("POST", { website: "robô" }, "192.0.2.11")).status, 422);
    }
    assert.equal((await ponte("POST", { website: "robô" }, "192.0.2.11")).status, 429);
    assert.equal((await ponte("POST", { website: "robô" }, "192.0.2.12")).status, 422);
    // Com o limite global atingido, a rota rejeita novos envios até a janela expirar.
    let resposta;
    for (let i = 0; i <= 60; i++) {
      resposta = await enviar({ website: "robô" });
      if (resposta.status === 429) break;
    }
    assert.equal(resposta.status, 429);
    assert.equal((await doDia()).length, 2);
  });
  await t.test("calendário público considera a cesta, quantidade, manutenção, virada e folga de duas horas", async () => {
    const modeloA = await ok("POST", estoque, { ...modelo, descricao: "Calendário", qtd_total: 3, qtd_manutencao: 1 });
    const a = await ok("POST", agenda, festa(modeloA.id, "2172-02-28T23:00:00-03:00", "2172-02-29T01:00:00-03:00"));
    await ok("POST", agenda, { ...festa(modeloA.id, "2172-02-29T03:00:00-03:00", "2172-02-29T05:00:00-03:00"), status: "pendente" });
    const consulta = async (alteracoes = {}) => {
      const p = new URLSearchParams({
        mes: "2172-02", dia: "2172-02-29", inicio: "02:59", fim: "04:59",
        itens: modeloA.id + ":2", ...alteracoes,
      });
      return req("GET", "/disponibilidade?" + p, undefined, null);
    };
    const r = await consulta();
    assert.equal(r.status, 200);
    assert.equal(r.body.dias.length, 29);
    assert.deepEqual(r.body.dias[28], { dia: "2172-02-29", livre: false });
    assert.deepEqual(Object.keys(r.body.horarios[0]).sort(), ["diaFim", "fim", "inicio", "livre"]);
    assert.equal(r.body.horarios.length, 22);
    assert.equal(r.body.horarios.at(-1).fim, "23:59");
    assert.ok(r.body.horarios.every(h => h.diaFim === "2172-02-29" && h.fim > h.inicio));
    assert.ok(!JSON.stringify(r.body).includes(a.cliente_nome));
    assert.equal((await consulta({ itens: modeloA.id + ":1" })).body.dias[28].livre, true);
    assert.equal((await consulta({ inicio: "03:00" })).body.dias[28].livre, true);
    assert.equal((await consulta({ inicio: "23:00", fim: "01:00", dias: "1" })).status, 400);
    assert.equal((await consulta({ dias: "1" })).status, 400);
    const diaCheio = await consulta({ inicio: "00:00", fim: "23:59", dias: "0" });
    assert.deepEqual(diaCheio.body.horarios.map(h => h.inicio), ["00:00"]);
    assert.ok(!(await consulta({ inicio: "10:00", fim: "14:00" })).body.horarios.some(h => h.inicio === "20:00"));
    assert.equal((await consulta({ itens: modeloA.id + ":1," + outro.id + ":3" })).body.dias[28].livre, false);
    await ok("POST", agenda, festa(outro.id, "2172-02-29T08:00:00-03:00", "2172-02-29T09:00:00-03:00"));
    assert.equal((await consulta({ itens: outro.id + ":2", inicio: "18:00", fim: "19:00" })).body.dias[28].livre, false);
    assert.equal((await consulta({ itens: "999999999:1" })).body.dias[0].livre, false);
    assert.equal((await consulta({ dia: "2172-02-30" })).status, 400);
    assert.equal((await consulta({ itens: modeloA.id + ":0" })).status, 400);
    assert.equal((await consulta({ inicio: "11:00", fim: "10:00" })).status, 400);
    assert.ok((await consulta({ dia: "2020-02-29", mes: "2020-02" })).body.dias.every(d => !d.livre));
    const { default: pelaNetlify } = await import("../../netlify/functions/disponibilidade.mjs");
    const url = "https://lorysbrinquedos.com.br/.netlify/functions/disponibilidade?mes=2172-02&inicio=03:00&fim=04:00&itens=" + modeloA.id + ":2";
    assert.equal((await (await pelaNetlify(new Request(url), {})).json()).dias[28].livre, true);
    assert.equal((await pelaNetlify(new Request(url, { method: "POST" }), {})).status, 405);
  });
  await t.test("roteiro confirmado por dia de São Paulo e checklist particular por festa", async () => {
    const item = await ok("POST", estoque, { ...modelo, nome: "Futebol de sabão", descricao: "Operação", categoria: "inflavel" });
    const primeira = await ok("POST", agenda, festa(item.id, "2172-03-31T20:00:00-03:00", "2172-04-01T00:00:00-03:00"));
    const segunda = await ok("POST", agenda, festa(item.id, "2172-04-01T09:00:00-03:00", "2172-04-01T11:00:00-03:00"));
    await ok("POST", agenda, { ...festa(item.id, "2172-04-01T12:00:00-03:00", "2172-04-01T12:30:00-03:00"), status: "cancelado" });
    await ok("POST", agenda, { ...festa(item.id, "2172-04-01T15:00:00-03:00", "2172-04-01T16:00:00-03:00"), status: "pendente" });
    const roteiro = "/api/roteiro?dia=2172-04-01";
    assert.equal((await req("GET", roteiro, undefined, null)).status, 401);
    assert.deepEqual((await ok("GET", roteiro)).map(p => [p.tipo, p.festa_id]), [
      ["retirada", primeira.id], ["entrega", segunda.id], ["retirada", segunda.id],
    ]);
    assert.equal((await req("GET", "/api/roteiro?dia=2172-02-30")).status, 400);
    const check = agenda + "/" + primeira.id + "/checklist";
    assert.equal((await req("GET", check, undefined, null)).status, 401);
    const tarefas = await ok("GET", check);
    for (const chave of ["motor","extensao","lona","sabao","monitores-1"]) assert.ok(tarefas.some(t => t.chave === chave && !t.feito));
    await Promise.all(["motor","sabao"].map(chave => ok("PUT", check + "/" + chave, { feito: true })));
    await ok("PUT", check + "/motor", { feito: true });
    assert.equal((await ok("GET", check)).filter(t => t.feito).length, 2);
    assert.ok((await ok("GET", agenda + "/" + segunda.id + "/checklist")).every(t => !t.feito));
    await ok("PUT", check + "/motor", { feito: false });
    for (let i=0;i<2;i++) await ok("POST", check, { descricao: "Fita para a lona" });
    assert.equal((await ok("GET", check)).filter(t => t.extra).length, 1);
    assert.equal((await req("PUT", check + "/desconhecida", { feito: true })).status, 409);
    assert.equal((await req("PUT", check + "/lona", { feito: "true" })).status, 400);
  });
  await t.test("caixa por data real, despesas idempotentes, saldos e remoção dos lançamentos ao excluir a festa", async () => {
    const painel = mes => ok("GET", "/api/financeiro?mes=" + mes);
    const rotaDespesa = "/api/financeiro/despesas";
    assert.equal((await req("GET", "/api/financeiro?mes=2040-02", undefined, null)).status, 401);
    assert.equal((await req("POST", rotaDespesa, {}, null)).status, 401);
    assert.equal((await req("GET", "/api/financeiro?mes=2040-00")).status, 400);
    const payload = { ...festa(outro.id, "2140-03-01T15:00:00-03:00", "2140-03-01T18:00:00-03:00"),
      cliente_nome: "Lia", cliente_cpf: "00000000000", valor_total_centavos: 30000, sinal_centavos: 7000, data_sinal: "2139-12-31", forma_pagamento: "Pix" };
    let a = await ok("POST", agenda, payload);
    await ok("POST", agenda, payload);
    const urlMarca = agenda + "/" + a.id + "/recibo?versao=";
    assert.equal((await req("GET", urlMarca + "0")).status, 409);
    const servico = require("../services/recibo");
    const anterior = servico.carregarMarca;
    try {
      servico.carregarMarca = async () => "teste";
      const contrato = urlMarca.replace("/recibo?", "/contrato?");
      assert.equal((await req("GET", contrato + "0")).status, 409);
      assert.deepEqual(await ok("GET", contrato + a.versao), { imagem: "teste" });
      assert.deepEqual(await ok("GET", urlMarca + a.versao), { imagem: "teste" });
    } finally { servico.carregarMarca = anterior; }
    let dez = await painel("2139-12");
    assert.equal(dez.extrato.length, 1);
    assert.equal(dez.extrato[0].data_festa, "2140-03-01");
    assert.equal(dez.extrato[0].cliente_festa, "Lia");
    assert.deepEqual([dez.extrato[0].categoria, dez.extrato[0].descricao, dez.extrato[0].valor, dez.extrato[0].data],
      ["Sinal", "Lia", 7000, "2139-12-31"]);
    assert.equal((await painel("2140-03")).previsto.a_receber, 23000);
    a = await ok("PUT", agenda + "/" + a.id, { ...a, sinal_centavos: 10000, pago: true,
      data_sinal: "2140-01-02", data_pagamento: "2140-02-19" });
    a = await ok("PUT", agenda + "/" + a.id, { ...a, observacoes: "Correção de endereço" });
    const detalhe = await ok("GET", agenda + "/" + a.id);
    assert.deepEqual(detalhe.recebimentos.map(m => [m.tipo, m.valor, m.data]), [
      ["Sinal", 7000, "2139-12-31"], ["Sinal", 3000, "2140-01-02"], ["Pagamento", 20000, "2140-02-19"],
    ]);
    const gasto = { data: "2140-02-19", categoria: "Gasolina", descricao: "Entrega", valor_centavos: 4100, chave_criacao: randomUUID() };
    assert.equal((await req("POST", rotaDespesa, { ...gasto, data: "2140-02-30" })).status, 400);
    const duplicados = await Promise.all([ok("POST", rotaDespesa, gasto), ok("POST", rotaDespesa, gasto)]);
    assert.equal(duplicados[0].id, duplicados[1].id);
    assert.equal((await req("POST", rotaDespesa, { ...gasto, valor_centavos: 10 })).status, 409);
    const fev = await painel("2140-02");
    assert.equal(fev.historico.length, 6);
    assert.deepEqual(fev.historico.slice(-3), [
      { mes: "2139-12", entradas: 7000, saidas: 0 }, { mes: "2140-01", entradas: 3000, saidas: 0 },
      { mes: "2140-02", entradas: 20000, saidas: 4100 },
    ]);
    assert.deepEqual(fev.extrato.map(i => i.valor).sort((a,b)=>a-b), [-4100,20000]);
    assert.deepEqual(fev.extrato.filter(i=>i.valor>0).map(i=>[i.forma,i.origem,i.festa_id]), [["Pix","manual",a.id]]);
    assert.equal((await painel("2140-03")).previsto.a_receber, 0);
    a = await ok("PUT", agenda + "/" + a.id, { ...a, pago: false, data_pagamento: "2140-04-02" });
    await ok("DELETE", agenda + "/" + a.id, { versao: a.versao });
    assert.deepEqual((await painel("2140-04")).extrato, []);
    assert.deepEqual((await painel("2139-12")).extrato, []);
    const depois = await painel("2140-02");
    assert.deepEqual(depois.extrato.map(i => i.valor), [-4100]);
    assert.deepEqual(depois.historico.at(-1), { mes: "2140-02", entradas: 0, saidas: 4100 });
    assert.equal((await painel("2140-03")).previsto.festas_confirmadas, 0);

    const antiga = await ok("POST", agenda, { ...payload, chave_criacao: randomUUID(), data_sinal: undefined });
    const pendente = (await painel("2140-03")).sem_data.find(i => i.festa_id === antiga.id);
    assert.ok(pendente);
    const rotaData = "/api/financeiro/movimentos/" + pendente.id + "/data";
    assert.equal((await req("PUT", rotaData, { data: "2140-02-29" }, null)).status, 401);
    await ok("PUT", rotaData, { data: "2140-02-29" });
    await ok("PUT", rotaData, { data: "2140-02-29" });
    assert.equal((await req("PUT", rotaData, { data: "2140-03-01" })).status, 409);
    assert.equal((await painel("2140-02")).historico.at(-1).entradas, 7000);
    const outra = await ok("POST", agenda, { ...payload, status: "pendente", chave_criacao: randomUUID(), data_sinal: undefined });
    const marco = await painel("2140-03");
    assert.equal(marco.previsto.festas_no_mes, 2);
    assert.equal(marco.previsto.festas_confirmadas, 1);
    assert.equal(marco.previsto.pedidos_pendentes, 1);
    assert.equal(marco.previsto.contratado, 30000);
    assert.ok(marco.sem_data.some(i => i.festa_id === outra.id));
    await ok("DELETE", agenda + "/" + outra.id, { versao: outra.versao });
    assert.ok(!(await painel("2140-03")).sem_data.some(i => i.festa_id === outra.id));
    const opcional = { ...gasto, descricao: undefined, chave_criacao: randomUUID() };
    const salvo = await ok("POST", rotaDespesa, opcional);
    assert.equal((await ok("POST", rotaDespesa, { ...opcional, descricao: "   " })).id, salvo.id);
    assert.ok((await painel("2140-02")).extrato.some(i => i.descricao === "Gasolina" && i.valor === -4100));
    const padrao = await ok("POST", estoque, { ...modelo, nome: "Modelo único", descricao: undefined });
    assert.equal(padrao.descricao, "Padrão");
    const grande = await ok("PUT", estoque + "/" + padrao.id, { ...padrao, descricao: "Grande" });
    assert.equal(grande.descricao, "Grande");
    assert.equal((await ok("PUT", estoque + "/" + padrao.id, { ...grande, descricao: undefined })).descricao, "Grande");
  });
  await t.test("editar e excluir despesas atualiza o caixa e protege contra versões antigas e reenvios", async () => {
    const base = "/api/financeiro/despesas";
    const p = { data: "2130-12-31", categoria: "Gasolina", valor_centavos: 7350, chave_criacao: randomUUID() };
    const { id } = await ok("POST", base, p);
    const path = base + "/" + id;
    const painel = mes => ok("GET", "/api/financeiro?mes=" + mes);
    const dez = await painel("2130-12");
    assert.equal(dez.extrato[0].despesa_id, id);
    assert.equal(dez.extrato[0].descricao_despesa, null);
    const edicao = { versao: dez.extrato[0].versao, data: "2131-01-01", descricao: "Lona", categoria: "Manutenção", valor_centavos: 8900 };
    assert.equal((await req("PUT", path, edicao, null)).status, 401);
    assert.equal((await req("DELETE", path, edicao, null)).status, 401);
    assert.equal((await req("PUT", path, { ...edicao, valor_centavos: 0 })).status, 400);
    const salva = await ok("PUT", path, edicao);
    assert.equal((await req("PUT", path, edicao)).status, 409);
    assert.equal((await req("DELETE", path, { versao: edicao.versao })).status, 409);
    const jan = await painel("2131-01");
    assert.deepEqual(jan.historico.slice(-2), [
      { mes: "2130-12", entradas: 0, saidas: 0 }, { mes: "2131-01", entradas: 0, saidas: 8900 },
    ]);
    assert.equal(jan.extrato[0].descricao_despesa, "Lona");
    assert.equal(jan.extrato[0].categoria, "Manutenção");
    assert.deepEqual((await painel("2130-12")).extrato, []);
    await ok("DELETE", path, { versao: salva.versao });
    await ok("DELETE", path, { versao: salva.versao });
    assert.equal((await req("POST", base, p)).status, 409);
    assert.equal((await req("PUT", path, { ...edicao, versao: salva.versao })).status, 404);
    const final = await painel("2131-01");
    assert.deepEqual(final.extrato, []);
    assert.equal(final.historico.at(-1).saidas, 0);
  });
  await t.test("sessões independentes, rotação, repetição e saída por celular", async () => {
    const celular = () => ok("POST", "/login", { email, senha, lembrar: true });
    const a = await celular();
    const b = await celular();
    const chave = () => require("node:crypto").randomBytes(32).toString("hex");
    const troca = { renovacao: a.renovacao, proxima: chave() };
    assert.notEqual(a.renovacao, b.renovacao);
    assert.equal((await req("GET", estoque, undefined, a.renovacao)).status, 401);
    const renovada = await ok("POST", "/sessao/renovar", troca);
    await ok("POST", "/sessao/renovar", troca);
    assert.equal((await req("POST", "/sessao/renovar", { ...troca, proxima: chave() })).status, 401);
    assert.equal((await req("GET", estoque, undefined, renovada.token)).status, 200);
    await ok("POST", "/sessao/sair", troca);
    assert.equal((await req("GET", estoque, undefined, renovada.token)).status, 401);
    assert.equal((await req("POST", "/sessao/renovar", troca)).status, 401);
    assert.equal((await req("GET", estoque, undefined, b.token)).status, 200);
    await ok("POST", "/sessao/renovar", { renovacao: b.renovacao, proxima: chave() });
  });
  await t.test("mudança da versão de login invalida o token e a renovação", async () => {
    const celular = await ok("POST", "/login", { email, senha, lembrar: true });
    await linhas("UPDATE usuario SET versao_login=versao_login+1 RETURNING id");
    assert.equal((await req("GET", estoque)).status, 401);
    assert.equal((await req("GET", estoque, undefined, celular.token)).status, 401);
    assert.equal((await req("POST", "/sessao/renovar", { renovacao: celular.renovacao, proxima: "a".repeat(64) })).status, 401);
  });
});

test("a função da Netlify exige o protocolo específico do POST, inclusive para o site antigo", async (t) => {
  const { default: ponte } = await import("../../netlify/functions/pedidos.mjs");
  const site = "https://lorysbrinquedos.com.br";
  const chave_criacao = randomUUID();
  const protocolo = "LY-" + chave_criacao.replaceAll("-", "").slice(0, 12).toUpperCase();
  const enviar = () => ponte(new Request(site + "/.netlify/functions/pedidos", {
    method: "POST",
    headers: { Origin: site, "Content-Type": "application/json" },
    body: JSON.stringify({ chave_criacao }),
  }), { ip: "192.0.2.1" });
  const original = process.env.PEDIDOS_API_KEY;
  process.env.PEDIDOS_API_KEY = "a".repeat(64);
  t.after(() => {
    if (original === undefined) delete process.env.PEDIDOS_API_KEY;
    else process.env.PEDIDOS_API_KEY = original;
  });
  let dados = { mensagem: "Pedido recebido para análise." };
  t.mock.method(globalThis, "fetch", async () => Response.json(dados, { status: 202 }));
  assert.equal((await enviar()).status, 503);
  dados = { protocolo: "LY-" + (protocolo[3] === "0" ? "1" : "0") + protocolo.slice(4) };
  assert.equal((await enviar()).status, 503);
  dados = { protocolo };
  const ok = await enviar();
  assert.equal(ok.status, 202);
  assert.deepEqual(await ok.json(), { protocolo });
});
