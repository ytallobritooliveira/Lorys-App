// Os campos nativos continuam funcionando em navegadores sem suporte a dialog.
(() => {
  if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) return;
  const modal = document.createElement("dialog");
  modal.className = "hora-modal";
  modal.setAttribute("aria-labelledby", "titulo-hora");
  modal.innerHTML = '<h2 id="titulo-hora"></h2><div class="rodas"></div><div class="acoes-hora"><button type="button" class="botao secundario">Cancelar</button><button type="button" class="botao primario">Usar horário</button></div>';
  document.body.append(modal);
  const altura = 44;
  const dois = n => String(n).padStart(2, "0");
  const rodas = ["Hora", "Minuto"].map((nome, coluna) => {
    const limite = coluna ? 60 : 24;
    const roda = document.createElement("div");
    roda.className = "roda";
    roda.tabIndex = 0;
    roda.setAttribute("role", "spinbutton");
    roda.setAttribute("aria-label", nome);
    roda.setAttribute("aria-valuemin", "0");
    roda.setAttribute("aria-valuemax", limite - 1);
    modal.querySelector(".rodas").append(roda);
    const indice = () => Math.min(limite - 1, Math.max(0, Math.round(roda.scrollTop / altura)));
    const escolher = n => {
      roda.scrollTop = Math.min(limite - 1, Math.max(0, n)) * altura;
      roda.setAttribute("aria-valuenow", indice());
    };
    for (let n = 0; n < limite; n++) {
      const opcao = document.createElement("span");
      opcao.textContent = dois(n);
      opcao.setAttribute("aria-hidden", "true");
      opcao.addEventListener("click", () => escolher(n));
      roda.append(opcao);
    }
    roda.addEventListener("scroll", () => roda.setAttribute("aria-valuenow", indice()), { passive: true });
    roda.addEventListener("keydown", e => {
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
        e.preventDefault();
        escolher(e.key === "Home" ? 0 : e.key === "End" ? limite - 1 : indice() + (e.key === "ArrowDown" ? 1 : -1));
      }
    });
    return { escolher, indice };
  });
  let destino;
  for (const campo of document.querySelectorAll('#pedido-festa input[type="time"]')) {
    const nome = campo.name === "inicio" ? "Início" : "Término";
    const botao = document.createElement("button");
    botao.className = "escolha-hora";
    botao.type = "button";
    botao.setAttribute("aria-haspopup", "dialog");
    campo.value = campo.defaultValue = campo.name === "inicio" ? "10:00" : "14:00";
    campo.hidden = true;
    campo.after(botao);
    const mostrar = () => {
      botao.textContent = campo.value;
      botao.setAttribute("aria-label", nome + ", " + campo.value);
    };
    mostrar();
    campo.form.addEventListener("reset", () => queueMicrotask(mostrar));
    campo.addEventListener("change", mostrar);
    botao.addEventListener("click", () => {
      destino = campo;
      modal.querySelector("h2").textContent = nome + " da festa";
      modal.showModal();
      campo.value.split(":").forEach((v, i) => rodas[i].escolher(Number(v)));
      modal.querySelector(".roda").focus();
    });
  }
  modal.querySelector(".secundario").onclick = () => modal.close();
  modal.querySelector(".primario").onclick = () => {
    destino.value = rodas.map(r => dois(r.indice())).join(":");
    destino.dispatchEvent(new Event("change", { bubbles: true }));
    modal.close();
  };
})();
