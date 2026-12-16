import * as SecureStore from "expo-secure-store";

const chave = "lorys.locadora.contrato";
const a4 = { width: 595, height: 842 };

export const lerLocadora = () => SecureStore.getItemAsync(chave);
export const salvarLocadora = valor => SecureStore.setItemAsync(chave, valor);
export const lerEmitente = () => SecureStore.getItemAsync("lorys.emitente.recibo");
export const salvarEmitente = valor => SecureStore.setItemAsync("lorys.emitente.recibo", valor);

export async function emitir(html, compartilhar, documento = "contrato") {
  // Um cliente de desenvolvimento antigo ainda pode abrir a agenda e atualizar o app.
  let Print, Sharing;
  try {
    Print = require("expo-print");
    if (compartilhar) Sharing = require("expo-sharing");
  } catch {
    throw Error("Instale a versão do app com o gerador de PDF e tente novamente.");
  }
  if (!compartilhar) return Print.printAsync({ html, ...a4 });
  if (!await Sharing.isAvailableAsync()) {
    throw Error("Compartilhamento indisponível. Use Imprimir ou salvar PDF.");
  }
  const { uri } = await Print.printToFileAsync({ html, ...a4 });
  await Sharing.shareAsync(uri, {
    mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Compartilhar " + documento + " da festa",
  });
}
