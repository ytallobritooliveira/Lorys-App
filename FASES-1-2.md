# Lory’s Gestão • fases 1 e 2

## Abrir no Android

O pacote complementa o repositório Lorys-App, base e440155. Extraia o conteúdo na raiz do repositório, onde estão backend e site. Aceite substituir os arquivos correspondentes. O pacote contém apenas a atualização, o app e seus testes. O arquivo backend/.env que você já configurou fornece DATABASE_URL e JWT_SECRET (64 caracteres hexadecimais).

No computador, use Node 24 LTS (24.3 ou superior). Node 22 LTS a partir de 22.13 também é compatível. No celular Android, use Expo Go compatível com o SDK 58. Conecte celular e computador à mesma rede Wi-Fi.

1. Abra ABRIR-ANDROID.cmd. Ele instala as dependências na primeira execução, aplica as migrações pendentes no banco configurado e inicia a API e o Expo. Caso haja mais de uma rede, selecione a interface ligada ao mesmo roteador do celular.
2. No Expo Go, leia o QR do terminal. Use a conta da dona já criada. O terminal precisa continuar aberto durante a sessão local; Ctrl+C encerra os serviços.
3. No estoque, toque em “+ Variação”. Cadastre as quantidades reais e a categoria operacional de cada item. A agenda já permite criar a primeira festa.

Se o Windows perguntar sobre o firewall, libere o Node na rede privada em uso. Uma rede de convidados com isolamento de dispositivos impede que o celular alcance o computador. Se a porta 3000 estiver ocupada pelo servidor da mentoria, encerre o processo antigo antes de iniciar.

### Conta

Se usou como senha real a que apareceu no chat, troque-a. Depois da migração, abra backend/CONFIGURAR-CONTA.cmd, informe o e-mail cadastrado e digite duas vezes uma senha exclusiva. O utilitário grava o hash com bcrypt e revoga as sessões anteriores. Em um banco novo e vazio, o mesmo utilitário cria a primeira conta. A conta continua única. Na atualização para esta versão, entre novamente no app para obter o token no formato novo.

## A atualização

- Backend Express/Sequelize/PostgreSQL com as migrações anteriores e a nova 005. A 005 adiciona campos comerciais da festa, preço base, controle de versão, registro de despesas e a versão da sessão. A rota raiz do Render continua atendendo.
- As rotas privadas exigem JWT válido e verificam a versão da sessão. Login tem limite de tentativas (compartilhado pela conta única). O Android guarda o token no SecureStore. E-mail, senha, CPF e token não entram nos logs da aplicação.
- Agenda mensal no fuso America/Sao_Paulo, marcador de dias com festas, detalhe diário, múltiplos itens, sugestão de monitores com ajuste manual, criação, edição, exclusão com confirmação, aceite e recusa. Festas podem atravessar a meia-noite e a mudança de mês.
- Estoque por variação, adição e retirada de unidades, manutenção, categoria e arquivamento com histórico. A redução de estoque e a troca para uma categoria mais restritiva validam as festas confirmadas em andamento e futuras.
- Cada gravação de agenda ou estoque adquire a mesma trava de transação no PostgreSQL. O porte de uma locadora com uma administradora permite priorizar consistência. A API revalida o saldo sob a trava. Uma versão antiga do registro recebe HTTP 409 e não sobrescreve a atualização mais recente.
- Uma chave por criação de festa torna a repetição do envio segura após perda de conexão.
- Layout em React Native, telas compartilhadas com a prévia web para os testes. O app Android usa componentes nativos e conversa com a API pela rede.
- Quantidades reais, preços e classificação final dos itens são cadastrados pela dona. O catálogo do site não é importado automaticamente.

## Regras de estoque

Infláveis e barracas têm 2 horas completas de folga por unidade; podem fazer três ou mais festas no dia. As outras variações usam uma unidade por festa no dia local e também respeitam a folga nas viradas de dia. Pendentes e canceladas não consomem estoque. Criar, editar e confirmar verificam o disponível; editar ignora a festa em edição. Um pedido inteiro falha se qualquer item for insuficiente, com o nome da variação na mensagem.

O cálculo mantém a regra conservadora da mentoria: soma as quantidades de todas as confirmadas que conflitam com o intervalo solicitado. Um pedido longo que cruza festas curtas sucessivas pode, portanto, ser bloqueado mesmo quando seria possível remanejar unidades físicas. A regra não atribui números de série às unidades.

## Colocar a atualização no seu Render

O inicializador é para desenvolvimento local. Para usar o Render, aplique a migração no mesmo Neon que o serviço usará. Configure DATABASE_URL e JWT_SECRET no painel do serviço e use o backend do repositório. Mantenha Root Directory = backend, Build Command = npm ci e Start Command = npm start. Publique as alterações pelo fluxo Git que você já usa. O app usa https://lorys-app.onrender.com como padrão quando EXPO_PUBLIC_API_URL não é definida. Para iniciar mirando essa API, rode npm.cmd start dentro de app após o deploy, sem o inicializador local.

## API privada

POST /login recebe email e senha. O token retornado vai em Authorization: Bearer TOKEN nas rotas /api.

| Operação | Rota |
|---|---|
| Estoque completo, incluindo arquivadas | GET /api/estoque |
| Criar e alterar variação, quantidades, categoria, monitor e manutenção | POST /api/estoque e PUT /api/estoque/:id |
| Buscar festas que ocupam o mês local | GET /api/agendamentos?mes=AAAA-MM |
| Consultar detalhe | GET /api/agendamentos/:id |
| Criar festa manual com uma chave UUID v4 | POST /api/agendamentos |
| Editar e revalidar uma festa | PUT /api/agendamentos/:id |
| Aceitar ou cancelar | PATCH /api/agendamentos/:id/status |
| Excluir definitivamente a festa e seus itens | DELETE /api/agendamentos/:id |

Edições, exclusão e mudança de situação recebem a versao lida. Valores são inteiros em centavos, início e fim são ISO com fuso explícito. A API retorna 400 em dados inválidos, 401 em sessão inválida, 404 quando o registro não existe e 409 em conflito de estoque ou versão. Na edição conflitante, volte à agenda/estoque, recarregue e abra o registro atualizado.

## Escopo seguinte

O formulário do site, as notificações de pedidos e o calendário público entram nas fases 3 e 4. A geração do APK de distribuição fica na fase 7.

## Verificações realizadas

A API foi exercitada por HTTP com um PostgreSQL descartável, separado do Neon da locadora. Passaram os testes da mentoria e 10 cenários de integração da API, incluindo disputa entre duas confirmações, cancelamento, idempotência, indisponibilidade, manutenção e edição com versão antiga. O fluxo visual foi testado em navegador a 390 px com o app Expo Web ligado à API e ao PostgreSQL. O teste percorreu login, estoque, criação com conflito, confirmação, edição, calendário, exclusão, arquivamento e saída.

O projeto inclui testes de componentes com o preset Android do Expo e geração do bundle Android. A validação final em um aparelho físico e a execução do inicializador no Windows dependem do seu ambiente. Os dados da locadora não foram usados nos testes.

- Em backend: `npm.cmd test` executa os testes puros de disponibilidade. `npm.cmd run test:integracao` requer NODE_ENV=test, DATABASE_URL de um PostgreSQL **local, vazio, descartável**, com nome terminado em _test, JWT_SECRET de teste e as migrações aplicadas. O teste insere dados nesse banco.
- Em app: `npm.cmd test` executa os testes de componentes; `npx.cmd expo export --platform android` gera o bundle da plataforma.
