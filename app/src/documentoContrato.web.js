const chave = "lorys.locadora.contrato";
export const lerLocadora = async () => sessionStorage.getItem(chave);
export const salvarLocadora = async valor => sessionStorage.setItem(chave, valor);
export const lerEmitente = async () => sessionStorage.getItem("lorys.emitente.recibo");
export const salvarEmitente = async valor => sessionStorage.setItem("lorys.emitente.recibo", valor);

export function emitir(html) {
  const janela = window.open("", "_blank");
  if (!janela) throw Error("Permita abrir a janela de impressão e tente novamente.");
  janela.opener = null;
  janela.document.open();
  janela.document.write(html);
  janela.document.close();
  janela.focus();
  janela.print();
}
