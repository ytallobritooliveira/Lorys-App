import { encaminhar } from "./pedidos.mjs";

export default function disponibilidade(req, contexto) {
  return encaminhar(req, contexto, true);
}
