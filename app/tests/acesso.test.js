import { abrirAcesso, guardarLogin } from "../src/acesso";
import { requisitar } from "../src/api";
import * as sessao from "../src/sessao";

jest.mock("../src/sessao", () => ({ ler: jest.fn(), guardar: jest.fn(), apagar: jest.fn() }));
jest.mock("../src/api", () => ({ requisitar: jest.fn() }));
jest.mock("expo-crypto", () => ({ getRandomBytesAsync: jest.fn(async () => new Uint8Array(32).fill(123)) }));

const expirada = Object.assign(new Error("Sessão expirada"), { status: 401 });
const login = { token: "antigo", renovacao: "a".repeat(64) };
let salvo;
beforeEach(() => {
  jest.clearAllMocks();
  salvo = null;
  sessao.guardar.mockImplementation(async valor => { salvo = valor; });
  sessao.ler.mockImplementation(async () => salvo);
  sessao.apagar.mockImplementation(async () => { salvo = null; });
});

test("reabre e renova uma vez quando duas consultas encontram o JWT vencido", async () => {
  await guardarLogin(login);
  const acesso = await abrirAcesso();
  requisitar.mockImplementation(async (rota, opcoes) => {
    if (rota === "/sessao/renovar") return { token: "novo" };
    if (opcoes.token === "antigo") throw expirada;
    return opcoes.token;
  });
  const consultas = await Promise.all([acesso.enviar("/api/estoque"), acesso.enviar("/api/pendentes")]);
  expect(consultas).toEqual(["novo", "novo"]);
  expect(requisitar.mock.calls.filter(([rota]) => rota === "/sessao/renovar")).toHaveLength(1);
  expect(JSON.parse(salvo).token).toEqual("novo");
  expect(await (await abrirAcesso()).enviar("/api/estoque")).toEqual("novo");
});

test("guarda o mesmo par para recuperar a troca se a conexão cair", async () => {
  const acesso = await guardarLogin(login);
  const par = JSON.parse(salvo);
  requisitar.mockRejectedValueOnce(expirada).mockRejectedValueOnce(Error("Sem conexão"));
  await expect(acesso.enviar("/api/estoque")).rejects.toThrow("Sem conexão");
  expect(JSON.parse(salvo)).toEqual(par);
  const reinicio = await abrirAcesso();
  requisitar.mockRejectedValueOnce(expirada).mockResolvedValueOnce({ token: "ok" }).mockResolvedValueOnce([]);
  await reinicio.enviar("/api/estoque");
  expect(requisitar.mock.calls[3]).toEqual(requisitar.mock.calls[1]);
  expect(JSON.parse(salvo).renovacao).toBe(par.proxima);
});

test("uma renovação que termina depois da saída não reabre o app", async () => {
  const acesso = await guardarLogin(login);
  let concluir;
  const espera = new Promise(ok => { concluir = ok; });
  requisitar.mockRejectedValueOnce(expirada).mockReturnValueOnce(espera).mockResolvedValueOnce(null);
  const consulta = acesso.enviar("/api/estoque");
  await Promise.resolve();
  await acesso.encerrar();
  concluir({ token: "atrasado" });
  await expect(consulta).rejects.toThrow("Sessão encerrada");
  expect(await abrirAcesso()).toBeNull();
  expect(acesso.ativo()).toBe(false);
});
