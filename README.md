<p align="center">
  <img src="app/assets/icone-lorys.png" width="112" alt="Ícone da Lory’s Gestão">
</p>

<h1 align="center">Lory’s Gestão</h1>
<p align="center">
  <strong>Da consulta de disponibilidade ao fechamento do caixa de uma locadora de brinquedos.</strong>
</p>
<p align="center">
  <a href="https://lorysbrinquedos.com.br/">Visitar o site</a> ·
  <a href="#como-o-estoque-evita-reservas-em-conflito">Regra de estoque</a> ·
  <a href="#arquitetura">Arquitetura</a> ·
  <a href="#executar-localmente">Executar localmente</a>
</p>

Desenvolvi este projeto para a **Lory’s Brinquedos**, locadora de Itapecerica da Serra (SP). O formulário original recebia mensagens de contato. Para avaliar um pedido, a proprietária ainda precisava descobrir a data, os horários e os modelos desejados e conferir se conseguiria atender à festa.

Hoje, o cliente consulta a disponibilidade no site e pede um orçamento sem compromisso. A proprietária recebe uma notificação no Android, abre o pedido e decide se aceita a reserva. A mesma agenda alimenta o roteiro de entregas, o contrato em PDF e o painel financeiro.

| Agenda | Pedidos do site | Financeiro |
| :---: | :---: | :---: |
| ![Calendário com festas confirmadas e pendentes e detalhes do dia](docs/agenda.png) | ![Pedidos com horários, brinquedos e opções de aceitar ou recusar](docs/pendentes.png) | ![Saldo do mês, valores a receber e gráfico de entradas e saídas](docs/financeiro.png) |

*Capturas da prévia web do app em tamanho de celular. Os clientes, endereços e valores são fictícios.*

## Como o estoque evita reservas em conflito

Um futebol de sabão de 8 × 4 m precisa de **duas horas** entre festas para retirada, limpeza e transporte. Se a única unidade disponível termina uma festa às 14h, a próxima pode começar às 16h. Às 15h59, a API bloqueia a confirmação.

- **Cada modelo tem saldo próprio.** O cálculo desconta as unidades em manutenção e as quantidades das reservas confirmadas que conflitam com o período solicitado.
- **A categoria define a regra.** Infláveis e barracas podem atender várias festas no dia. Para os outros itens, cada unidade atende uma festa por dia, no fuso de São Paulo. A folga também vale na virada do dia.
- **O pedido do formulário recebe um protocolo.** A API só confirma depois que o PostgreSQL grava a festa, os itens e a fila de avisos. O site verifica o protocolo antes de abrir o WhatsApp. O atalho de conversa continua independente do formulário.
- **Pendentes funciona mesmo sem notificação.** Com o app em primeiro plano e a aba aberta, a lista se atualiza a cada 30 segundos. O protocolo da mensagem identifica o pedido. Os registros do Render permitem procurar o mesmo código sem incluir nome, endereço ou telefone.
- **Um pedido pendente deixa o estoque livre.** Ao confirmar, a API verifica todos os itens dentro de uma transação. Uma trava no PostgreSQL faz a segunda confirmação aguardar a primeira e consultar o saldo atualizado.
- **Uma edição ignora a própria reserva.** Se alguém já alterou o registro, a API rejeita a versão antiga com HTTP 409. Reenvios de um mesmo pedido usam uma chave de criação para evitar duplicidade.

O cálculo soma as quantidades em conflito por modelo. Em um pedido longo que atravessa várias festas curtas, essa abordagem pode bloquear uma combinação que seria possível com a redistribuição de unidades físicas.

[Regra de disponibilidade](backend/services/disponibilidade.js) · [Confirmação da reserva](backend/services/agenda.js) · [Transações](backend/services/dados.js) · [Testes de concorrência](backend/tests/api.test.js)

## Arquitetura

| Componente | Tecnologias | Responsabilidade |
| --- | --- | --- |
| [Site](site/) | HTML, CSS, JavaScript, Netlify | Catálogo, calendário, preenchimento por CEP e orçamento com mensagem pronta para WhatsApp. |
| [Funções da Netlify](netlify/functions/) | JavaScript | Encaminham consultas e pedidos para a API. A chave do site fica no servidor. |
| [API](backend/) | Node.js, Express, Render | Valida pedidos, autentica a proprietária, controla reservas e processa a fila de notificações. |
| [Banco](backend/migrations/) | PostgreSQL, Neon, Sequelize, Umzug | Guarda estoque, festas e lançamentos. As migrações registram a evolução do esquema. |
| [App Android](app/) | React Native, Expo, EAS | Agenda, estoque, checklist, roteiro com Google Maps, contratos e gráficos financeiros. |

O calendário público informa se a combinação de itens, dia e horários está livre. A área de gestão exige login com senha protegida por bcrypt e sessão JWT. No Android, cada aparelho guarda no SecureStore sua própria chave de renovação, que muda a cada uso. Sair encerra a sessão daquele aparelho. Trocar a senha invalida todas as sessões.

### Da confirmação ao pagamento

A proprietária pode ajustar a sugestão de monitores, conferir o material no checklist da festa e abrir a rota de entrega. O contrato usa os dados da reserva e pode ser impresso ou compartilhado pelo Android.

No financeiro, **a data do pagamento pode ser diferente da data da festa**. Por exemplo, um sinal recebido em novembro para uma festa de dezembro entra no caixa de novembro. O painel soma as entradas do mês por festa e mostra o cliente, o número da reserva e a data do evento.

Em **Agenda → Festa → Recibo em PDF**, a proprietária escolhe o sinal, o pagamento ou o total recebido. O recibo usa as datas dos lançamentos e pode ser compartilhado, salvo ou impresso. Em festas confirmadas com recebimento registrado, o PDF inclui o carimbo e a assinatura da responsável. A emissão exige conexão e a versão atual da festa. A imagem fica no armazenamento privado da Netlify, fora do Git e do APK. Se a imagem não puder ser validada, o app permite tentar novamente sem emitir um documento incompleto.

## Executar localmente

Use Node.js 24.3 ou superior da linha 24, npm e um PostgreSQL de desenvolvimento com TLS. Os exemplos usam PowerShell na raiz do repositório.

<details>
<summary><strong>Preparar a API e abrir o site</strong></summary>

Crie `backend/.env` com a conexão de um banco de desenvolvimento vazio e uma chave exclusiva para a sessão.

```dotenv
DATABASE_URL=postgresql://USUARIO:SENHA@HOST/BANCO?sslmode=verify-full
JWT_SECRET=SUBSTITUA_POR_64_CARACTERES_HEXADECIMAIS
```

Gere o valor de `JWT_SECRET` no seu computador.

```powershell
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Instale as dependências, crie as tabelas e cadastre a conta local.

```powershell
Set-Location backend
npm.cmd ci
npm.cmd run db:migrate
.\CONFIGURAR-CONTA.cmd
Set-Location ..
node .\backend\prever-site.js
```

Abra o endereço que aparecer no terminal. A prévia inicia a API e usa as mesmas funções do site publicado, com uma chave temporária. Cada pedido enviado grava uma pendência no banco configurado.

</details>

<details>
<summary><strong>Abrir a agenda no Android e testar uma reserva</strong></summary>

Com o banco e a conta preparados, conecte o Android e o PC à mesma rede Wi-Fi. Encerre a prévia anterior com Ctrl+C e rode na raiz do projeto.

```powershell
.\ABRIR-ANDROID.cmd
```

O inicializador abre a API, a prévia do site e o servidor do Expo. Leia o QR com o Expo Go compatível com o SDK 58 e entre com a conta local. As notificações remotas exigem uma compilação Android com o Firebase configurado.

1. Em **Estoque**, abra **Fliperama · 32 polegadas**. Os modelos importados começam com saldo zero. Para a demonstração, defina uma unidade em operação.
2. Na prévia do site, pesquise por **fliperama 32**, clique em **Consultar datas** e envie um pedido de teste.
3. No app, abra **Pendentes** e aceite o pedido. O dia fica marcado em verde na agenda.
4. Consulte o mesmo modelo para outra festa naquele dia. A única unidade já está reservada. O fliperama padrão tem saldo independente.

</details>

<details>
<summary><strong>Testes automatizados</strong></summary>

Execute os comandos na pasta indicada, com as dependências instaladas.

| Pasta | Comando | Cobertura |
| --- | --- | --- |
| `backend` | `npm.cmd test` | Intervalos, manutenção, categorias e conflitos de estoque. |
| `backend` | `npm.cmd run test:integracao` | Rotas HTTP, confirmações simultâneas, pedidos, checklist e financeiro com PostgreSQL. |
| `app` | `npm.cmd test` | Componentes e interações com Jest e React Native Testing Library. |
| Raiz | `python tests/site/test_formulario.py` | Navegação, filtros, seleção de modelos, calendário e envio com Playwright. |

A integração grava dados de teste. Configure `NODE_ENV=test`, um `JWT_SECRET` próprio e uma `DATABASE_URL` local em `127.0.0.1` ou `localhost` com nome terminado em `_test`. Use um banco descartável vazio e execute as migrações antes da suíte, sem cadastrar a conta.

Para o site, instale o Playwright com `python -m pip install playwright` e o navegador com `python -m playwright install chromium`.

</details>

<details>
<summary><strong>Publicação, APK e contrato</strong></summary>

- **Site e API** — A Netlify publica a pasta `site` e as funções de `netlify/functions`. A função e o backend usam a mesma `PEDIDOS_API_KEY` de 64 caracteres hexadecimais. O Render executa `npm ci` e `npm start` em `backend`. Aplique as migrações no banco correspondente a cada versão.
- **Catálogo** — O cartão com foto fica em `site/index.html`. Para vincular um modelo específico, use `data-modelo` com o nome e a descrição do estoque. O formulário lista as variações ativas com ao menos uma unidade fora de manutenção.
- **APK** — Em `app`, execute `npm.cmd ci` e `npm.cmd run apk` com uma conta autorizada no projeto Expo. O perfil `production` gera o instalador assinado com a API do Render. Reutilize a chave de assinatura do app para atualizar instalações existentes.
- **Contrato** — Abra uma festa, toque em **Contrato em PDF** e cadastre os dados da locadora no aparelho. Use **Compartilhar PDF** ou **Imprimir ou salvar PDF**. No contrato definitivo, o app insere o carimbo e a assinatura da locadora e deixa espaço para o cliente assinar. Não é necessário ter recebido o sinal. O arquivo sai como minuta sem assinatura quando faltam dados de identificação ou preço, ou quando a festa está pendente ou cancelada. O [modelo de contrato](app/src/modeloContrato.js) requer revisão jurídica antes do uso para assinatura.

</details>

---

Desenvolvido por [Ytallo Brito](https://github.com/ytallobritooliveira) para a Lory’s Brinquedos.
