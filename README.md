# Lorys-App
Aplicativo de administração para Lory´s Brinquedos

## Orçamento pelo WhatsApp

O botão verde do site abre uma conversa com a dona no **+55 11 98868-1520**, mesmo com o formulário vazio.

Ao enviar o formulário, o cliente registra um pedido pendente e a dona recebe a notificação pelo app. Em seguida, o site abre o WhatsApp com o nome do cliente, os brinquedos e quantidades, a data, os horários e o local preenchidos na mensagem. O cliente confere o texto e toca em **Enviar** no WhatsApp. O link **Abrir mensagem no WhatsApp** permite reabrir a conversa do pedido já registrado.

## Contrato da festa

Em **Agenda**, abra uma festa e toque em **Contrato em PDF**. Na primeira utilização, preencha **Cadastrar dados da locadora** com nome ou razão social, CPF ou CNPJ e endereço. O Android guarda esses dados no aparelho para as próximas emissões.

Use **Compartilhar PDF** para escolher o destino, como WhatsApp ou Drive. Em **Imprimir ou salvar PDF**, escolha **Salvar como PDF** no diálogo de impressão do Android para guardar uma cópia. O contrato lê o cadastro atual da festa. Quando faltar identificação ou preço, ou a festa estiver pendente ou cancelada, o arquivo sai como **minuta**. Para completar o CPF do cliente ou o preço, use **Editar festa**.

O modelo inclui energia 220 V, espaço e piso, chuva e cancelamento, danos e supervisão das crianças. Peça a um advogado que revise as cláusulas antes de adotar o modelo para assinatura. O texto está em `app/src/modeloContrato.js`.

## Gerar o APK para instalar no Android

Use o PowerShell na pasta `app`, com uma versão de Node compatível com o Expo SDK 58, como Node 24. A primeira compilação pode pedir login. Use a conta Expo que tem acesso ao projeto **ytallobrito/lorys-agenda**.

```powershell
npm.cmd ci
npm.cmd run apk
```

O comando usa o perfil **production** do EAS, gera um APK assinado para instalação direta e aponta a agenda para a API HTTPS do Render. Caso o EAS peça uma chave de assinatura, reutilize a do aplicativo. Gere uma nova somente se for a primeira assinatura dessa instalação. Ao concluir, abra o link da compilação no Android, baixe o APK e confirme a instalação.

Para conferir a versão instalada, feche o servidor de desenvolvimento no PC, faça login no Android, abra uma festa e salve o contrato como PDF.
