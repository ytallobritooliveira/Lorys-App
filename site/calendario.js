// Compara todas as quantidades da cesta no mesmo intervalo, no horário de São Paulo.
function prepararCalendario(form) {
  const c = form.elements;
  const porId = id => document.getElementById(id);
  const grade = porId("cal-dias"), resumo = porId("resumo-cal"), alternativas = porId("cal-horarios");
  const hoje = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const formatoMes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  let mes = hoje().slice(0, 7);
  let chave, consulta, espera, resultado;
  function intervaloEmDias() {
    if (!c.outro_dia.checked) return 0;
    if (!c.dia.value || !c.dia_fim.value) return 1;
    return (Date.parse(c.dia_fim.value) - Date.parse(c.dia.value)) / 86400000;
  }
  function parametros() {
    const itens = [];
    for (const linha of porId("linhas-pedido").children) {
      const id = linha.querySelector("select").value;
      const quantidade = linha.querySelector("input").valueAsNumber;
      if (!id || !Number.isInteger(quantidade) || quantidade < 1 || quantidade > 2147483647) return null;
      itens.push(id + ":" + quantidade);
    }
    const dias = intervaloEmDias();
    if (!itens.length || !c.inicio.value || !c.fim.value || dias < 0 || (!dias && c.fim.value <= c.inicio.value)) return null;
    const p = new URLSearchParams({ itens: itens.join(","), mes, inicio: c.inicio.value, fim: c.fim.value, dias });
    if (c.dia.value.startsWith(mes)) p.set("dia", c.dia.value);
    return p.toString();
  }
  function podeEnviar() {
    return Boolean(resultado && chave === parametros() && resultado.dias.some(d => d.dia === c.dia.value && d.livre));
  }
  function definirDia(dia) {
    const dias = intervaloEmDias();
    c.dia.value = dia;
    if (c.outro_dia.checked) c.dia_fim.value = new Date(Date.parse(dia) + Math.max(1, dias) * 86400000).toISOString().slice(0, 10);
    c.dia.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function pintar() {
    grade.replaceChildren();
    const inicioMes = new Date(mes + "-01T12:00:00Z");
    porId("cal-mes").textContent = formatoMes.format(inicioMes);
    porId("cal-anterior").disabled = mes <= hoje().slice(0, 7);
    porId("cal-proximo").disabled = mes >= "9999-12";
    for (let i = 0; i < inicioMes.getUTCDay(); i++) grade.append(document.createElement("span"));
    for (const data of resultado?.dias || []) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = String(Number(data.dia.slice(-2)));
      b.disabled = data.dia < hoje();
      b.className = data.livre ? "livre" : "ocupado";
      b.setAttribute("aria-pressed", String(data.dia === c.dia.value));
      b.setAttribute("aria-label", data.dia.split("-").reverse().join("/") + (data.livre ? ", disponível" : ", ocupado"));
      b.onclick = () => definirDia(data.dia);
      grade.append(b);
    }
    alternativas.replaceChildren(new Option("Consultar outro horário", ""));
    for (const h of resultado?.horarios || []) {
      const final = h.diaFim === c.dia.value ? h.fim : h.fim + " de " + h.diaFim.split("-").reverse().join("/");
      const opcao = new Option(h.inicio + " – " + final + (h.livre ? " · disponível" : " · ocupado"), h.inicio);
      opcao.disabled = !h.livre;
      alternativas.add(opcao);
    }
    porId("rotulo-horarios").hidden = !resultado?.horarios.length;
    porId("enviar-pedido").disabled = !podeEnviar();
  }
  function atualizar(seguirDia = false, forcar = false) {
    if (seguirDia && c.dia.value) mes = c.dia.value.slice(0, 7);
    const nova = parametros();
    if (chave === nova && !forcar) return;
    clearTimeout(espera);
    consulta?.abort();
    chave = nova;
    resultado = null;
    porId("cal-repetir").hidden = true;
    pintar();
    if (!nova) {
      resumo.textContent = "Escolha os brinquedos, as quantidades e um intervalo válido.";
      return;
    }
    resumo.textContent = "Conferindo a agenda…";
    const atual = new AbortController();
    consulta = atual;
    espera = setTimeout(async () => {
      const limite = setTimeout(() => atual.abort(), 55000);
      try {
        const r = await fetch("/.netlify/functions/disponibilidade?" + nova, { signal: atual.signal });
        if (!r.ok) throw Error();
        const json = await r.json();
        if (consulta !== atual || chave !== nova) return;
        resultado = json;
        const dia = json.dias.find(d => d.dia === c.dia.value);
        if (dia && !dia.livre) resumo.textContent = "Ocupado nesse intervalo. Escolha outro horário ou dia.";
        else if (dia) resumo.textContent = "Disponível para todos os itens no horário escolhido.";
        else resumo.textContent = "Escolha um dia. As cores consideram todos os itens e a duração da festa.";
        pintar();
      } catch {
        if (consulta !== atual || chave !== nova) return;
        resultado = null;
        pintar();
        resumo.textContent = "Não conseguimos consultar a agenda. Tente novamente para liberar o envio.";
        porId("cal-repetir").hidden = false;
      } finally { clearTimeout(limite); }
    }, 180);
  }
  function mudarMes(delta) {
    const data = new Date(mes + "-15T12:00Z");
    data.setUTCMonth(data.getUTCMonth() + delta);
    mes = data.toISOString().slice(0, 7);
    atualizar(false, true);
  }
  alternativas.onchange = () => {
    const h = resultado?.horarios.find(x => x.inicio === alternativas.value && x.livre);
    if (!h) return;
    c.inicio.value = h.inicio;
    c.fim.value = h.fim;
    c.outro_dia.checked = h.diaFim !== c.dia.value;
    c.dia_fim.value = h.diaFim;
    for (const campo of [c.outro_dia, c.inicio, c.fim]) campo.dispatchEvent(new Event("change", { bubbles: true }));
  };
  porId("cal-anterior").onclick = () => mudarMes(-1);
  porId("cal-proximo").onclick = () => mudarMes(1);
  porId("cal-repetir").onclick = () => atualizar(false, true);
  form.addEventListener("reset", () => queueMicrotask(() => { mes = hoje().slice(0, 7); atualizar(false, true); }));
  pintar();
  return { atualizar, podeEnviar };
}
