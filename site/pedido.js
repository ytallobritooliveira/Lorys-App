// O navegador fala só com o próprio site. A função da Netlify chama a agenda.
(() => {
    const form = document.getElementById("pedido-festa");
    const campos = form.elements;
    const linhas = document.getElementById("linhas-pedido");
    const estadoCatalogo = document.getElementById("estado-catalogo");
    const tentar = document.getElementById("tentar-catalogo");
    const adicionar = document.getElementById("mais-item");
    const enviar = document.getElementById("enviar-pedido");
    const estado = document.getElementById("estado-pedido");
    const mensagemPedido = document.getElementById("mensagem-pedido");
    const dados = document.getElementById("dados-pedido");
    let opcoes = [];
    let carregando = false;
    let enviando = false;
    let anterior;
    let modeloDoCatalogo = null;
    const calendario = prepararCalendario(form);

    function atualizarEscolhas() {
        const seletores = Array.from(linhas.querySelectorAll("select"));
        const escolhidos = new Set(seletores.map((s) => s.value).filter(Boolean));
        for (const seletor of seletores) {
            const linha = seletor.closest(".pedido-linha");
            const quantidade = linha.querySelector("input");
            const permiteQuantidade = seletor.selectedOptions[0]?.dataset.multiplas === "sim";
            if (!permiteQuantidade || linha.dataset.modelo !== seletor.value) quantidade.value = "1";
            linha.dataset.modelo = seletor.value;
            quantidade.disabled = !permiteQuantidade;
            quantidade.closest(".form-group").hidden = !permiteQuantidade;
            linha.classList.toggle("sem-quantidade", !permiteQuantidade);
            for (const opcao of seletor.options) {
                opcao.disabled = !!opcao.value && opcao.value !== seletor.value && escolhidos.has(opcao.value);
            }
        }
        for (const botao of linhas.querySelectorAll("button")) botao.hidden = seletores.length === 1;
        adicionar.disabled = seletores.length >= Math.min(opcoes.length, 200);
        calendario.atualizar();
    }

    function adicionarLinha(focar = false) {
        const linha = document.createElement("div");
        linha.className = "pedido-linha";
        // Só a estrutura fixa usa HTML. Os nomes do estoque entram como texto.
        linha.innerHTML = '<div class="form-group"><label>Brinquedo ou variação<select required></select></label></div>' +
            '<div class="form-group"><label>Quantidade<input type="number" inputmode="numeric" min="1" max="2147483647" step="1" value="1" required></label></div>' +
            '<button type="button" class="pedido-secundario">Remover item</button>';
        const seletor = linha.querySelector("select");
        seletor.add(new Option("Escolha um item", ""));
        for (const v of opcoes) {
            const opcao = new Option(v.nome + " · " + v.descricao, v.id);
            if (v.permite_quantidade) opcao.dataset.multiplas = "sim";
            seletor.add(opcao);
        }
        seletor.addEventListener("change", atualizarEscolhas);
        linha.querySelector("button").addEventListener("click", () => {
            linha.remove();
            atualizarEscolhas();
            adicionar.focus();
        });
        linhas.append(linha);
        atualizarEscolhas();
        if (focar) seletor.focus();
        return seletor;
    }

    // O catálogo de fotos usa títulos comerciais. No estoque, família e tamanho são campos separados.
    function chaveModelo(nome) {
        return normalizar(nome).replace(/\b(de|padrao)\b/g, "").replace(/metros?\b/g, "m")
            .replace(/[^a-z0-9]/g, "").replace(/(\d)m$/, "$1")
            .replace(/^mesapebolim/, "pebolim").replace(/^pingpong/, "pinguepongue")
            .replace(/^fliperama(?:grande)?32(?:pol(?:egadas?)?)?$/, "fliperama32");
    }
    function escolherDoCatalogo() {
        if (!modeloDoCatalogo) return;
        const { titulo, modelo } = modeloDoCatalogo;
        modeloDoCatalogo = null;
        const alvo = chaveModelo(modelo || titulo);
        // Um cartão com modelo explícito nunca deve selecionar outro tamanho da família.
        const modelos = opcoes.filter(v => chaveModelo(v.nome + " " + v.descricao) === alvo ||
            (!modelo && chaveModelo(v.nome) === alvo));
        if (modelos.length !== 1) {
            estadoCatalogo.textContent = modelos.length ? "Escolha a variação de " + titulo + "." :
                titulo + " está fora da seleção de locação no momento. Confira os modelos disponíveis abaixo.";
            return;
        }
        const seletores = [...linhas.querySelectorAll("select")];
        const id = String(modelos[0].id);
        const seletor = seletores.find(s => s.value === id) || seletores.find(s => !s.value) || adicionarLinha();
        seletor.value = id;
        atualizarEscolhas();
        estadoCatalogo.textContent = "";
    }
    for (const card of document.querySelectorAll("#catalogoGrid .produto")) {
        const titulo = card.querySelector("h3").textContent;
        const link = document.createElement("a");
        link.href = "#pedido-itens";
        link.textContent = "Consultar datas";
        link.className = "datas-produto";
        link.setAttribute("aria-label", "Consultar datas de " + titulo);
        link.onclick = () => {
            modeloDoCatalogo = { titulo, modelo: card.dataset.modelo };
            if (opcoes.length) escolherDoCatalogo();
            else carregarCatalogo();
        };
        card.querySelector("div").append(link);
    }

    async function carregarCatalogo() {
        if (carregando || opcoes.length) return;
        carregando = true;
        tentar.hidden = true;
        estadoCatalogo.textContent = "Buscando os brinquedos da locadora. Pode levar alguns instantes…";
        try {
            const r = await fetch(form.action, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(55_000) });
            if (!r.ok) throw new Error();
            opcoes = await r.json();
            if (!Array.isArray(opcoes)) throw new Error();
            linhas.replaceChildren();
            if (opcoes.length) {
                estadoCatalogo.textContent = "";
                adicionarLinha();
                escolherDoCatalogo();
            } else {
                estadoCatalogo.textContent = "Nenhum item disponível para solicitar no momento.";
                tentar.hidden = false;
            }
        } catch {
            estadoCatalogo.textContent = "Não conseguimos carregar os brinquedos. Tente novamente.";
            tentar.hidden = false;
        } finally {
            carregando = false;
        }
    }
    adicionar.addEventListener("click", () => adicionarLinha(true));
    tentar.addEventListener("click", carregarCatalogo);
    for (const link of document.querySelectorAll('a[href="#contato"]')) {
        link.addEventListener("click", carregarCatalogo, { once: true });
    }
    // Visitas à página inicial só acionam a API quando o cliente chega ao formulário.
    if ("IntersectionObserver" in window) {
        const observador = new IntersectionObserver((entradas) => {
            if (entradas.some((e) => e.isIntersecting)) {
                observador.disconnect();
                carregarCatalogo();
            }
        }, { rootMargin: "200px" });
        observador.observe(form);
    } else {
        carregarCatalogo();
    }

    function conversaDoPedido(pedido, protocolo) {
        const dia = pedido.inicio.slice(0, 10).split("-").reverse().join("/");
        const itens = pedido.itens.map(item => {
            const modelo = opcoes.find(v => String(v.id) === item.variacao_id);
            return item.quantidade + " × " + modelo.nome + " · " + modelo.descricao;
        });
        const mensagem = [
            "Oi! Sou " + pedido.cliente_nome + " e gostaria de um orçamento sem compromisso.",
            "Protocolo do pedido: " + protocolo,
            "Minha festa será no dia " + dia + ", das " + pedido.inicio.slice(11, 16) + " às " + pedido.fim.slice(11, 16) + ".",
            "Gostaria de alugar:",
            ...itens,
            "Local da festa: " + pedido.endereco,
        ].join("\n");
        const conversa = new URL(document.getElementById("whatsapp-atendimento").href);
        conversa.searchParams.set("text", mensagem);
        return conversa.href;
    }

    // A mesma tentativa conserva a chave se a resposta se perder ou a página recarregar.
    // O armazenamento desta aba guarda apenas a assinatura do pedido e a chave aleatória.
    async function chaveDoPedido(pedido) {
        const bytes = new TextEncoder().encode(JSON.stringify(pedido));
        const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
        const assinatura = Array.from(hash, (n) => n.toString(16).padStart(2, "0")).join("");
        try { anterior ??= JSON.parse(sessionStorage.getItem("lorys.pedido")); } catch {}
        if (anterior?.assinatura === assinatura) return anterior.chave;
        anterior = { assinatura, chave: crypto.randomUUID() };
        try { sessionStorage.setItem("lorys.pedido", JSON.stringify(anterior)); } catch {}
        return anterior.chave;
    }

    // Se o banco já tiver gravado mas a resposta se perder, a mesma chave
    // recupera o mesmo protocolo. Erros de validação precisam de ação do cliente.
    async function registrar(pedido) {
        const esperado = "LY-" + pedido.chave_criacao.replaceAll("-", "").slice(0, 12).toUpperCase();
        const corpo = JSON.stringify(pedido);
        for (let tentativa = 0; tentativa < 2; tentativa++) {
            if (tentativa) {
                estado.textContent = "Conferindo se a agenda recebeu o pedido…";
                await new Promise(ok => setTimeout(ok, 900));
            }
            try {
                const r = await fetch(form.action, {
                    method: "POST", headers: { "Content-Type": "application/json" },
                    body: corpo, signal: AbortSignal.timeout(55_000), keepalive: true,
                });
                const resposta = await r.json().catch(() => null);
                if (r.status === 202 && resposta?.protocolo === esperado) return { protocolo: esperado };
                if (r.status >= 400 && r.status < 500 && r.status !== 408) {
                    return { status: r.status, erro: resposta?.erro, codigo: resposta?.codigo };
                }
            } catch {
                // Sem resposta, não sabemos se a gravação foi feita.
            }
        }
        throw new Error("Sem protocolo de recebimento.");
    }

    const formatoDia = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    });
    function atualizarDiaMinimo() {
        campos.dia.min = formatoDia.format(new Date());
    }
    campos.dia.addEventListener("click", () => {
        atualizarDiaMinimo();
        try { campos.dia.showPicker?.(); } catch {}
    });
    form.addEventListener("input", (e) => {
        if (e.target.closest("#linhas-pedido") || ["dia", "inicio", "fim"].includes(e.target.name)) {
            calendario.atualizar(e.target.name === "dia");
        }
    });
    form.addEventListener("change", (e) => {
        if (["dia", "inicio", "fim"].includes(e.target.name)) calendario.atualizar(e.target.name === "dia");
    });
    atualizarDiaMinimo();

    form.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        if (enviando || !opcoes.length || !calendario.podeEnviar()) return;
        const dia = campos.dia.value;
        const inicio = dia + "T" + campos.inicio.value + ":00-03:00";
        const fim = dia + "T" + campos.fim.value + ":00-03:00";
        mensagemPedido.hidden = true;
        mensagemPedido.removeAttribute("href");
        estado.dataset.erro = "sim";
        if (new Date(inicio) <= new Date()) {
            estado.textContent = "Escolha uma data e um horário de início futuros.";
            campos.dia.focus();
            return;
        }
        if (new Date(fim) <= new Date(inicio)) {
            estado.textContent = "Escolha um término posterior ao início, no mesmo dia.";
            campos.fim.focus();
            return;
        }
        const telefone = campos.cliente_telefone.value.replace(/\D/g, "");
        if (!/^(55)?\d{10,11}$/.test(telefone)) {
            estado.textContent = "Informe um telefone com DDD.";
            campos.cliente_telefone.focus();
            return;
        }
        const pedido = {
            cliente_nome: campos.cliente_nome.value.trim(),
            cliente_telefone: telefone,
            cliente_email: campos.cliente_email.value.trim(),
            endereco: [campos.logradouro, campos.numero, campos.complemento, campos.bairro, campos.localidade, campos.uf, campos.cep]
                .map((campo) => campo.value.trim()).filter(Boolean).join(", "),
            inicio, fim,
            itens: Array.from(linhas.children, (linha) => ({
                variacao_id: linha.querySelector("select").value,
                quantidade: linha.querySelector("input").valueAsNumber,
            })),
            observacoes: campos.observacoes.value.trim(),
            website: campos.website.value,
        };
        enviando = true;
        dados.disabled = true;
        estado.dataset.erro = "nao";
        const textoDoBotao = enviar.textContent;
        enviar.textContent = "Enviando…";
        estado.textContent = "Enviando seu pedido à locadora. Aguarde alguns instantes.";
        try {
            pedido.chave_criacao = await chaveDoPedido(pedido);
            const retorno = await registrar(pedido);
            if (!retorno.protocolo) {
                estado.dataset.erro = "sim";
                if (retorno.status === 409) calendario.atualizar(false, true);
                if (retorno.codigo === "REVER_FORMULARIO") {
                    // Alguns gerenciadores de preenchimento completam até campos ocultos.
                    campos.website.value = "";
                    estado.textContent = "Pedido não registrado. Confira os dados e toque em enviar novamente.";
                } else {
                    estado.textContent = retorno.erro || "O pedido não foi confirmado pelo site. Tente novamente.";
                }
                return;
            }
            const conversa = conversaDoPedido(pedido, retorno.protocolo);
            form.reset();
            atualizarDiaMinimo();
            linhas.replaceChildren();
            adicionarLinha();
            anterior = null;
            try { sessionStorage.removeItem("lorys.pedido"); } catch {}
            estado.textContent = "Pedido recebido na agenda! Protocolo " + retorno.protocolo + ". Confira a mensagem e toque em Enviar no WhatsApp.";
            mensagemPedido.href = conversa;
            mensagemPedido.hidden = false;
        } catch {
            estado.dataset.erro = "sim";
            estado.textContent = "Não conseguimos confirmar o recebimento. Seus dados continuam aqui. Tente enviar de novo.";
        } finally {
            dados.disabled = false;
            enviando = false;
            enviar.textContent = textoDoBotao;
        }
        // A mesma aba pode navegar após a resposta da API, inclusive em celulares que bloqueiam pop-ups.
        if (!mensagemPedido.hidden) window.location.assign(mensagemPedido.href);
    });
})();
