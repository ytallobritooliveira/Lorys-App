import { getRandomBytesAsync } from "expo-crypto";
import { requisitar } from "./api";
import * as sessao from "./sessao";

async function preparar(token, renovacao) {
  if (!renovacao) return { token };
  const bytes = await getRandomBytesAsync(32);
  const proxima = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return { token, renovacao, proxima };
}

export async function guardarLogin({ token, renovacao }) {
  const dados = await preparar(token, renovacao);
  await sessao.guardar(JSON.stringify(dados));
  return criarAcesso(dados);
}

export async function abrirAcesso() {
  const salvo = await sessao.ler();
  if (!salvo) return null;
  // Instalações anteriores guardavam apenas o JWT.
  const dados = salvo.startsWith("{") ? JSON.parse(salvo) : { token: salvo };
  return dados.token ? criarAcesso(dados) : null;
}

function criarAcesso(inicial) {
  let dados = inicial;
  let renovando;
  let gravando;
  let encerrado = false;

  async function renovar() {
    const { renovacao, proxima } = dados;
    const resposta = await requisitar("/sessao/renovar", {
      method: "POST", data: { renovacao, proxima },
    });
    const novos = await preparar(resposta.token, proxima);
    if (encerrado) return;
    // Em caso de queda da rede ou erro de gravação, o par salvo pode ser reenviado.
    gravando = sessao.guardar(JSON.stringify(novos));
    await gravando;
    dados = novos;
  }

  async function enviar(caminho, opcoes) {
    if (encerrado) throw Error("Sessão encerrada.");
    const usado = dados.token;
    try {
      return await requisitar(caminho, { ...opcoes, token: usado });
    } catch (erro) {
      if (erro.status !== 401 || !dados.renovacao || encerrado) throw erro;
      // Agenda e estoque abrem juntos. Os dois aguardam a mesma renovação.
      if (usado === dados.token) {
        if (!renovando) renovando = renovar().finally(() => { renovando = null; });
        await renovando;
      }
      if (encerrado) throw Error("Sessão encerrada.");
      return requisitar(caminho, { ...opcoes, token: dados.token });
    }
  }

  async function encerrar() {
    if (encerrado) return;
    encerrado = true;
    const { renovacao, proxima } = dados;
    if (gravando) await gravando.catch(() => {});
    try {
      await sessao.apagar();
    } catch (erro) {
      encerrado = false;
      throw erro;
    }
    if (renovacao) {
      // O logout local também precisa funcionar quando o celular está offline.
      requisitar("/sessao/sair", { method: "POST", data: { renovacao, proxima } }).catch(() => {});
    }
  }

  return { enviar, encerrar, ativo: () => !encerrado };
}
