// A pesquisa usa o texto visível de cada modelo, inclusive medidas e descrição.
const busca = document.getElementById("searchInput");
const produtos = [...document.querySelectorAll("#catalogoGrid .produto")];
const filtros = [...document.querySelectorAll(".filtros button")];
const verTodos = document.getElementById("ver-catalogo");
const resultado = document.getElementById("resultadoTexto");
const normalizar = (valor) => valor.toLocaleLowerCase("pt-BR").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[×x]/g, "x").replace(/\s*x\s*(?=\d)/g, "x").trim();
let categoria = "Todos";
let expandido = false;

function mostrarCatalogo() {
    const termo = normalizar(busca.value);
    const encontrados = produtos.filter((card) =>
        (categoria === "Todos" || card.dataset.grupo === categoria) &&
        normalizar([card.querySelector("h3").textContent, card.querySelector("p").textContent,
            card.dataset.grupo, card.dataset.modelo].join(" ")).includes(termo));
    const limite = termo || categoria !== "Todos" || expandido ? encontrados.length : 8;
    const visiveis = new Set(encontrados.slice(0, limite));
    for (const card of produtos) card.hidden = !visiveis.has(card);
    verTodos.hidden = Boolean(termo) || categoria !== "Todos" || encontrados.length <= 8;
    verTodos.textContent = expandido ? "Mostrar menos" : "Ver os " + produtos.length + " itens";
    verTodos.setAttribute("aria-expanded", String(expandido));
    resultado.textContent = !encontrados.length ? "Nenhum item encontrado. Tente outro nome ou categoria." :
        termo || categoria !== "Todos" ? encontrados.length + (encontrados.length === 1 ? " item" : " itens") : "";
}
for (const filtro of filtros) filtro.addEventListener("click", () => {
    categoria = filtro.textContent;
    for (const botao of filtros) botao.setAttribute("aria-pressed", String(botao === filtro));
    expandido = false;
    mostrarCatalogo();
});
busca.addEventListener("input", mostrarCatalogo);
verTodos.addEventListener("click", () => {
    expandido = !expandido;
    mostrarCatalogo();
    if (!expandido) busca.focus();
});
mostrarCatalogo();
