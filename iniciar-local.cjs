// Inicializador local. Os dois filhos compartilham o mesmo terminal no Windows.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn, spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { createInterface } = require("node:readline/promises");
const net = require("node:net");
const raiz = __dirname;
const win = process.platform === "win32";
const filhos = new Set();
function preparar(pasta) {
  const cwd = path.join(raiz, pasta),
    lock = fs.readFileSync(path.join(cwd, "package-lock.json"));
  const assinatura = createHash("sha256")
    .update(lock)
    .update(process.versions.node)
    .digest("hex");
  const marca = path.join(cwd, "node_modules", ".lorys-deps");
  if (fs.existsSync(marca) && fs.readFileSync(marca, "utf8") === assinatura)
    return;
  console.log("Instalando dependências de " + pasta + "…");
  const r = win
    ? spawnSync("cmd.exe", ["/d", "/c", "npm.cmd ci --include=dev"], {
        cwd,
        stdio: "inherit",
      })
    : spawnSync("npm", ["ci", "--include=dev"], { cwd, stdio: "inherit" });
  if (r.status !== 0) throw Error("Falha no npm ci de " + pasta + ".");
  fs.writeFileSync(marca, assinatura);
}
async function endereco() {
  const enderecos = Object.entries(os.networkInterfaces()).flatMap(
    ([nome, lista]) =>
      lista
        .filter((i) => i.family === "IPv4" && !i.internal)
        .map((i) => ({ nome, ip: i.address })),
  );
  if (!enderecos.length)
    throw Error("Conecte o computador e o celular à mesma rede Wi-Fi.");
  if (enderecos.length === 1) return enderecos[0].ip;
  enderecos.forEach((v, i) =>
    console.log(i + 1 + ". " + v.nome + " · " + v.ip),
  );
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const n = Number(
      await rl.question("Número da rede que alcança o celular: "),
    );
    if (!Number.isInteger(n) || !enderecos[n - 1])
      throw Error("Rede inválida.");
    return enderecos[n - 1].ip;
  } finally {
    rl.close();
  }
}
async function portaLivre() {
  const s = net.createServer();
  await new Promise((ok, no) =>
    s
      .once("error", () =>
        no(Error("Porta 3000 ocupada. Feche o servidor anterior com Ctrl+C.")),
      )
      .listen(3000, "0.0.0.0", ok),
  );
  await new Promise((ok) => s.close(ok));
}
function rodar(arquivo, args, cwd, env) {
  const filho = spawn(process.execPath, [arquivo, ...args], {
    cwd,
    env,
    stdio: "inherit",
  });
  filhos.add(filho);
  return new Promise((ok, no) => {
    filho.once("error", no);
    filho.once("exit", (code) => {
      filhos.delete(filho);
      ok(code ?? 0);
    });
  });
}
function parar() {
  for (const f of filhos) f.kill();
}
async function main() {
  const [n, m] = process.versions.node.split(".").map(Number);
  if (!((n === 22 && m >= 13) || (n === 24 && m >= 3) || n >= 26))
    throw Error("Use Node 22.13+ da linha 22 ou Node 24.3+ da linha 24.");
  const back = path.join(raiz, "backend"),
    app = path.join(raiz, "app");
  if (!fs.existsSync(path.join(back, ".env")))
    throw Error(
      "Coloque o pacote na raiz do Lorys-App que já tem backend/.env.",
    );
  await portaLivre();
  const ip = await endereco();
  preparar("backend");
  preparar("app");
  // O migrador da mentoria usa o histórico existente no Neon.
  if (
    spawnSync(process.execPath, ["migrar.js"], { cwd: back, stdio: "inherit" })
      .status !== 0
  )
    throw Error("A migração falhou.");
  const cli = path.join(app, "node_modules", "expo", "bin", "cli");
  console.log(
    "API do computador: http://" +
      ip +
      ":3000 · Abra o Expo Go no Android e leia o QR.",
  );
  const servindo = rodar("prever-site.js", ["--com-app"], back, {
    ...process.env,
    PORT: "3000",
  });
  const expo = rodar(cli, ["start", "--go", "--lan"], app, {
    ...process.env,
    EXPO_PUBLIC_API_URL: "http://" + ip + ":3000",
    REACT_NATIVE_PACKAGER_HOSTNAME: ip,
  });
  const code = await Promise.race([servindo, expo]);
  parar();
  if (code)
    throw Error("Um dos serviços terminou com erro. Veja a mensagem acima.");
}
process.once("SIGINT", () => {
  parar();
  process.exitCode = 0;
});
main().catch((e) => {
  parar();
  console.error(e.message);
  process.exitCode = 1;
});
