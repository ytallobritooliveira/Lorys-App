# Lorys-App
Aplicativo de administração para Lory´s Brinquedos

## WhatsApp dos pedidos do site

O botão verde abre uma conversa com a dona no **+55 11 98868-1520**. O cliente pode enviar a mensagem de orçamento direto pelo WhatsApp.

Para cada novo formulário gravado, o backend pode enviar à dona um aviso com o número do pedido, a data e o horário da festa. As informações de contato do cliente ficam na agenda. A notificação do app já funciona independentemente desse aviso.

### Ativar o envio automático no Render

1. No backend, rode `npm run db:migrate` com a conexão do banco usado pelo Render para aplicar a migração 014.
2. Configure um número remetente na WhatsApp Cloud API da Meta. A dona recebe no **+55 11 98868-1520**. Use outro número como remetente, com a autorização da dona para receber os avisos. Se usar o remetente de teste da Meta, adicione e valide o telefone da dona na lista de destinatários de teste.
3. No WhatsApp Manager, crie o modelo de texto **novo_pedido_site**, idioma **Português (Brasil)** (`pt_BR`), com variáveis posicionais no corpo. Use o texto abaixo e aguarde a aprovação.

   > A Lory’s recebeu o pedido de orçamento nº {{1}} pelo site para o dia {{2}}, das {{3}} às {{4}}. Confira os detalhes na agenda.

   Exemplos para aprovação, na ordem do texto — `42`, `21/12/2026`, `10:00` e `14:00`.
4. No serviço do backend no Render, salve as três variáveis abaixo em **Environment** e faça o deploy. O token deve ter a permissão `whatsapp_business_messaging` para o remetente. Guarde-o apenas no backend.

   | Variável | Valor |
   | --- | --- |
   | `WHATSAPP_PHONE_NUMBER_ID` | ID numérico do telefone remetente, mostrado na configuração da API da Meta |
   | `WHATSAPP_ACCESS_TOKEN` | Token da Meta autorizado a enviar mensagens por esse telefone |
   | `WHATSAPP_GRAPH_VERSION` | Versão da Graph API indicada no exemplo da sua conta, incluindo o prefixo `v` |

5. Envie um novo pedido pelo site e confira o mesmo número de pedido em **Pendentes** e no WhatsApp da dona. A Meta pode cobrar por mensagem entregue. Confira a tarifa aplicável antes de ativar o envio em produção.

[Configuração e exemplo oficial da API](https://www.postman.com/meta/whatsapp-business-platform/request/o65u5m5/send-message-template-text) · [Preços da Meta](https://business.whatsapp.com/products/platform-pricing)
