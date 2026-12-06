 function toggleMenu() {
            const navLinks = document.getElementById('navLinks');
            navLinks.classList.toggle('active');
        }

        function enviarFormulario(event) {
            event.preventDefault();
            
            // Pega os valores do formulário
            const nome = event.target.querySelector('input[type="text"]').value;
            const telefone = event.target.querySelector('input[type="tel"]').value;
            const email = event.target.querySelector('input[type="email"]').value;
            const mensagem = event.target.querySelector('textarea').value;
            
            // Monta a mensagem para o WhatsApp
            const textoWhatsApp = `*Nova Solicitação de Orçamento*%0A%0A` +
                `*Nome:* ${encodeURIComponent(nome)}%0A` +
                `*Telefone:* ${encodeURIComponent(telefone)}%0A` +
                `*E-mail:* ${encodeURIComponent(email)}%0A%0A` +
                `*Mensagem:*%0A${encodeURIComponent(mensagem)}`;
            
            // COLOQUE SEU NÚMERO AQUI (com DDI + DDD, sem espaços ou caracteres especiais)
            // Exemplo: 5511999999999 (55 = Brasil, 11 = DDD de SP, 999999999 = número)
            const numeroWhatsApp = '5511988681520'; // ⚠️ ALTERE AQUI!
            
            // Abre o WhatsApp
            window.open(`https://wa.me/${numeroWhatsApp}?text=${textoWhatsApp}`, '_blank');
            
            // Limpa o formulário
            event.target.reset();
            alert('Você será redirecionado para o WhatsApp! 💬');
        }

        function pesquisarBrinquedos() {
            const input = document.getElementById('searchInput');
            const filtro = input.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const catalogoGrid = document.getElementById('catalogoGrid');
            const items = catalogoGrid.getElementsByClassName('catalogo-item');
            const resultadoTexto = document.getElementById('resultadoTexto');
            
            let encontrados = 0;
            
            // Remove mensagem de "sem resultados" se existir
            const msgAnterior = catalogoGrid.querySelector('.no-results');
            if (msgAnterior) {
                msgAnterior.remove();
            }
            
            for (let i = 0; i < items.length; i++) {
                const nome = items[i].getAttribute('data-nome').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                const descricao = items[i].getAttribute('data-descricao').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                
                if (nome.includes(filtro) || descricao.includes(filtro)) {
                    items[i].classList.remove('hidden');
                    encontrados++;
                } else {
                    items[i].classList.add('hidden');
                }
            }
            
            // Atualiza texto do resultado
            if (filtro === '') {
                resultadoTexto.textContent = '';
            } else if (encontrados === 0) {
                resultadoTexto.textContent = 'Nenhum brinquedo encontrado 😔';
                resultadoTexto.style.color = '#E91E63';
                
                // Adiciona mensagem no grid
                const noResults = document.createElement('div');
                noResults.className = 'no-results';
                noResults.innerHTML = '😕 Não encontramos brinquedos com esse termo.<br>Tente pesquisar por: castelo, tobogã, futebol, circuito, carrossel ou jogos.';
                catalogoGrid.appendChild(noResults);
            } else if (encontrados === 1) {
                resultadoTexto.textContent = '✓ 1 brinquedo encontrado';
                resultadoTexto.style.color = '#2196F3';
            } else {
                resultadoTexto.textContent = `✓ ${encontrados} brinquedos encontrados`;
                resultadoTexto.style.color = '#2196F3';
            }
        }

        // Smooth scroll para links do menu
        document.querySelectorAll('a[href^="#"]').forEach(anchor => {
            anchor.addEventListener('click', function (e) {
                e.preventDefault();
                const target = document.querySelector(this.getAttribute('href'));
                if (target) {
                    target.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start'
                    });
                    // Fecha o menu mobile após clicar
                    const navLinks = document.getElementById('navLinks');
                    navLinks.classList.remove('active');
                }
            });
        });

