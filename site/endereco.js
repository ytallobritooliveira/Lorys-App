// O ViaCEP recebe somente os oito dígitos. Número e complemento são da festa.
(() => {
  const form = document.getElementById("pedido-festa");
  const campos = form.elements;
  const status = document.getElementById("estado-cep");
  const automaticos = ["logradouro", "bairro", "localidade", "uf"];
  const preenchidos = new Map();
  let consulta;
  function cancelar() {
    consulta?.abort();
    consulta = null;
    status.textContent = "";
  }
  form.addEventListener("reset", () => { cancelar(); preenchidos.clear(); });
  for (const nome of automaticos) {
    campos[nome].addEventListener("input", () => preenchidos.delete(nome));
  }
  campos.cep.addEventListener("input", async () => {
    cancelar();
    for (const nome of preenchidos.keys()) campos[nome].value = "";
    preenchidos.clear();
    const cep = campos.cep.value.replace(/\D/g, "").slice(0, 8);
    campos.cep.value = cep.replace(/^(\d{5})(\d+)/, "$1-$2");
    if (cep.length !== 8) return;
    const atual = new AbortController();
    consulta = atual;
    const limite = setTimeout(() => atual.abort(), 6000);
    status.textContent = "Buscando o endereço…";
    try {
      const r = await fetch("https://viacep.com.br/ws/" + cep + "/json/", { signal: atual.signal });
      if (!r.ok) throw Error();
      const dados = await r.json();
      if (consulta !== atual) return;
      if (dados.erro) throw Error();
      for (const nome of automaticos) {
        if (!campos[nome].value && dados[nome]) {
          campos[nome].value = dados[nome];
          preenchidos.set(nome, true);
        }
      }
      status.textContent = "Confira o endereço e informe o número.";
    } catch {
      if (consulta === atual) status.textContent = "CEP sem resposta. Você pode preencher o endereço abaixo.";
    } finally { clearTimeout(limite); }
  });
})();
