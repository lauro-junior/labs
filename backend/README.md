# zer szx claude chat whatsapp - Backend

Backend em Node.js + TypeScript + Fastify para conectar com a API do WhatsApp Business.

## Estrutura

- `src/index.ts`: inicializa o servidor
- `src/app.ts`: cria o app Fastify e registra rotas
- `src/routes/whatsapp.ts`: rotas de health e envio de mensagem
- `src/services/whatsappService.ts`: serviço de integração com WhatsApp

## Configuração

1. Copie `.env.example` para `.env`
2. Preencha `WHATSAPP_API_URL` e `WHATSAPP_API_TOKEN`

## Instalação

```bash
cd "C:\Users\User\zer szx-claude-chat-whatsapp\backend"
npm install
```

## Desenvolvimento

```bash
npm run dev
```

## Teste de endpoint

- Health: `GET /api/health`
- Enviar mensagem: `POST /api/send`

Exemplo JSON:

```json
{
  "to": "+5511999999999",
  "message": "Olá, teste do backend!"
}
```
