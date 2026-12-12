const fmt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function civil(data = new Date()) {
  return fmt.format(new Date(data)).replace(" ", "T");
}
export const hoje = () => civil().slice(0, 10);
export function dataBR(d) {
  return d.slice(0, 10).split("-").reverse().join("/");
}
export function dataISO(valor) {
  const partes = /^(\d{2})\/(\d{2})\/([1-9]\d{3})$/.exec(valor);
  if (!partes) throw Error("Informe a data no formato DD/MM/AAAA.");
  const iso = partes[3] + "-" + partes[2] + "-" + partes[1];
  const dia = new Date(iso + "T12:00:00Z");
  if (!Number.isFinite(+dia) || dia.toISOString().slice(0, 10) !== iso) throw Error("Dia inválido.");
  return iso;
}
export function trocarMes(m, n) {
  const [ano, mes] = m.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1 + n, 1, 12)).toISOString().slice(0, 7);
}
export function diasMes(m) {
  const [ano, mes] = m.split("-").map(Number);
  return Array.from(
    { length: new Date(Date.UTC(ano, mes, 0)).getUTCDate() },
    (_, i) => m + "-" + String(i + 1).padStart(2, "0"),
  );
}
export function diasDaFesta(a, d) {
  // O fim é exclusivo: uma retirada à meia-noite não ocupa o dia seguinte.
  return (
    civil(a.inicio).slice(0, 10) <= d &&
    civil(new Date(a.fim).getTime() - 1).slice(0, 10) >= d
  );
}
export function instante(data, hora) {
  if (
    !/^\d\d\/\d\d\/\d{4}$/.test(data) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)
  )
    throw Error("Use DD/MM/AAAA e HH:mm.");
  const local = data.split("/").reverse().join("-") + "T" + hora;
  const alvo = Date.parse(local + "Z");
  if (!Number.isFinite(alvo)) throw Error("Data inválida.");
  // Converte o relógio de São Paulo em um instante, mesmo com celular em outro fuso.
  let candidato = alvo;
  for (let i = 0; i < 3; i++) {
    const visto = civil(candidato);
    if (visto === local) return new Date(candidato).toISOString();
    candidato += alvo - Date.parse(visto + "Z");
  }
  throw Error("Data ou horário inexistente em São Paulo.");
}
export const reais = (c) =>
  c == null
    ? "A combinar"
    : new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(c / 100);
export const editarValor = (c) =>
  c == null ? "" : (Number(c) / 100).toFixed(2).replace(".", ",");
export function centavos(s) {
  const v = s.trim().replace(",", ".");
  if (!v) return null;
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(v))
    throw Error("Informe o valor em reais, por exemplo 250,50.");
  return Math.round(Number(v) * 100);
}
export function inteiro(s, nome) {
  if (!/^\d+$/.test(String(s)))
    throw Error(nome + ": informe um número inteiro a partir de zero.");
  return Number(s);
}
