(() => {
  const form = document.getElementById("pedido-festa");
  const { inicio, fim } = form.elements;
  const dois = n => String(n).padStart(2, "0");
  const emMinutos = valor => Number(valor.slice(0, 2)) * 60 + Number(valor.slice(3, 5));
  const relogio = minutos => dois(Math.floor(minutos / 60)) + ":" + dois(minutos % 60);

  function ajustarTermino() {
    fim.disabled = !inicio.value || inicio.value > inicio.max;
    fim.min = fim.disabled ? "" : relogio(emMinutos(inicio.value) + 1);
    if (fim.value && fim.value < fim.min) fim.value = "";
  }
  inicio.addEventListener("change", ajustarTermino);
  form.addEventListener("reset", () => queueMicrotask(ajustarTermino));
  ajustarTermino();

  // No navegador sem dialog, os próprios campos de hora respeitam min e max.
  if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) return;
  const modal = document.createElement("dialog");
  modal.className = "hora-modal";
  modal.setAttribute("aria-labelledby", "titulo-hora");
  modal.innerHTML = '<h2 id="titulo-hora"></h2><div class="rodas"></div><div class="acoes-hora"><button type="button" class="botao secundario">Cancelar</button><button type="button" class="botao primario">Usar horário</button></div>';
  document.body.append(modal);
  const altura = 44;
  function criarRoda(nome, aoRolar) {
    const roda = document.createElement("div");
    roda.className = "roda";
    roda.tabIndex = 0;
    roda.setAttribute("role", "spinbutton");
    roda.setAttribute("aria-label", nome);
    modal.querySelector(".rodas").append(roda);
    let minimo, maximo;
    const limitar = n => Math.min(maximo, Math.max(minimo, n));
    const valor = () => minimo == null ? 0 : limitar(minimo + Math.round(roda.scrollTop / altura));
    function atualizar() {
      roda.setAttribute("aria-valuenow", valor());
      aoRolar?.();
    }
    function escolher(n) {
      roda.scrollTop = (limitar(n) - minimo) * altura;
      atualizar();
    }
    function faixa(de, ate, selecionado) {
      if (minimo !== de || maximo !== ate) {
        minimo = de;
        maximo = ate;
        roda.setAttribute("aria-valuemin", de);
        roda.setAttribute("aria-valuemax", ate);
        roda.replaceChildren();
        for (let n = de; n <= ate; n++) {
          const opcao = document.createElement("span");
          opcao.textContent = dois(n);
          opcao.setAttribute("aria-hidden", "true");
          opcao.onclick = () => escolher(n);
          roda.append(opcao);
        }
      }
      escolher(selecionado);
    }
    roda.addEventListener("scroll", () => { if (modal.open) atualizar(); }, { passive: true });
    roda.addEventListener("keydown", e => {
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
        e.preventDefault();
        if (e.key === "Home") escolher(minimo);
        else if (e.key === "End") escolher(maximo);
        else escolher(valor() + (e.key === "ArrowDown" ? 1 : -1));
      }
    });
    return { faixa, valor };
  }
  let destino, minimo, maximo;
  let horaAnterior;
  function ajustarMinutos(preferido) {
    const h = hora.valor();
    if (preferido == null && h === horaAnterior) return;
    horaAnterior = h;
    const de = Math.max(0, minimo - h * 60);
    const ate = Math.min(59, maximo - h * 60);
    minuto.faixa(de, ate, preferido ?? minuto.valor());
  }
  const hora = criarRoda("Hora", ajustarMinutos);
  const minuto = criarRoda("Minuto");
  for (const campo of [inicio, fim]) {
    const nome = campo === inicio ? "Início" : "Término";
    const botao = document.createElement("button");
    botao.className = "escolha-hora";
    botao.type = "button";
    botao.setAttribute("aria-haspopup", "dialog");
    campo.hidden = true;
    campo.after(botao);
    const mostrar = () => {
      botao.textContent = campo.value || "Escolher horário";
      botao.setAttribute("aria-label", nome + ", " + botao.textContent);
      botao.disabled = campo.disabled;
    };
    mostrar();
    form.addEventListener("reset", () => queueMicrotask(mostrar));
    form.addEventListener("change", mostrar);
    botao.addEventListener("click", () => {
      destino = campo;
      minimo = campo.min ? emMinutos(campo.min) : 0;
      maximo = campo.max ? emMinutos(campo.max) : 23 * 60 + 59;
      const inicial = campo.value ? emMinutos(campo.value) : minimo;
      modal.querySelector("h2").textContent = nome + " da festa";
      modal.showModal();
      hora.faixa(Math.floor(minimo / 60), Math.floor(maximo / 60), Math.floor(inicial / 60));
      ajustarMinutos(inicial % 60);
      modal.querySelector(".roda").focus();
    });
  }
  modal.querySelector(".secundario").onclick = () => modal.close();
  modal.querySelector(".primario").onclick = () => {
    ajustarMinutos();
    destino.value = relogio(hora.valor() * 60 + minuto.valor());
    destino.dispatchEvent(new Event("change", { bubbles: true }));
    modal.close();
  };
})();
