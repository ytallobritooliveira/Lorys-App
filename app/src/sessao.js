import * as SecureStore from "expo-secure-store";
const key = "lorys.sessao";
export const ler = () => SecureStore.getItemAsync(key);
export const guardar = (token) => SecureStore.setItemAsync(key, token);
export const apagar = () => SecureStore.deleteItemAsync(key);
