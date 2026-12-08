// Na prévia web, a sessão dura apenas enquanto a aba estiver aberta.
const key = "lorys.sessao";
export const ler = async () => sessionStorage.getItem(key);
export const guardar = async (token) => sessionStorage.setItem(key, token);
export const apagar = async () => sessionStorage.removeItem(key);
