import { FastifyPluginAsync } from 'fastify';
import { upsertMessage, updateMessageStatus } from '../store/messageStore';
import type { MessageStatus } from '../store/messageStore';

const webhookRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/webhook', async (request, reply) => {
    const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } =
      request.query as Record<string, string>;

    if (mode === 'subscribe' && token === process.env.WEBHOOK_VERIFY_TOKEN) {
      fastify.log.info('Webhook verificado com sucesso');
      return reply.send(Number(challenge));
    }

    return reply.status(403).send({ error: 'Token inválido' });
  });

  fastify.post('/webhook', async (request, reply) => {
    const body = request.body as any;

    if (body?.object !== 'whatsapp_business_account') {
      return reply.status(400).send();
    }

    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        if (change.field !== 'messages') continue;

        // Mensagens recebidas
        if (value?.messages) {
          const contact = value.contacts?.[0];
          const contactName = contact?.profile?.name ?? contact?.wa_id ?? 'Desconhecido';

          for (const msg of value.messages) {
            if (msg.type === 'text') {
              upsertMessage({
                id: msg.id,
                from: msg.from,
                contactName,
                body: msg.text.body,
                timestamp: Number(msg.timestamp) * 1000,
                direction: 'inbound',
              });
              fastify.log.info({ from: msg.from, body: msg.text.body }, 'Mensagem recebida');
            } else if (msg.type === 'audio') {
              upsertMessage({
                id: msg.id, from: msg.from, contactName,
                body: '[Áudio]',
                timestamp: Number(msg.timestamp) * 1000,
                direction: 'inbound', mediaType: 'audio', mediaId: msg.audio?.id,
              });
              fastify.log.info({ from: msg.from, mediaId: msg.audio?.id }, 'Áudio recebido');
            } else if (msg.type === 'image') {
              upsertMessage({
                id: msg.id, from: msg.from, contactName,
                body: msg.image?.caption || '[Imagem]',
                timestamp: Number(msg.timestamp) * 1000,
                direction: 'inbound', mediaType: 'image', mediaId: msg.image?.id,
              });
              fastify.log.info({ from: msg.from, mediaId: msg.image?.id }, 'Imagem recebida');
            } else if (msg.type === 'document') {
              upsertMessage({
                id: msg.id, from: msg.from, contactName,
                body: msg.document?.filename || '[Documento]',
                timestamp: Number(msg.timestamp) * 1000,
                direction: 'inbound', mediaType: 'document',
                mediaId: msg.document?.id, filename: msg.document?.filename,
              });
              fastify.log.info({ from: msg.from, mediaId: msg.document?.id }, 'Documento recebido');
            } else if (msg.type === 'video') {
              upsertMessage({
                id: msg.id, from: msg.from, contactName,
                body: msg.video?.caption || '[Vídeo]',
                timestamp: Number(msg.timestamp) * 1000,
                direction: 'inbound', mediaType: 'video', mediaId: msg.video?.id,
              });
              fastify.log.info({ from: msg.from, mediaId: msg.video?.id }, 'Vídeo recebido');
            }
          }
        }

        // Status de entrega/leitura das mensagens enviadas
        if (value?.statuses) {
          for (const st of value.statuses) {
            const statusMap: Record<string, MessageStatus> = {
              sent: 'sent',
              delivered: 'delivered',
              read: 'read',
            };
            const status = statusMap[st.status];
            if (status) {
              updateMessageStatus(st.id, status);
              fastify.log.info({ id: st.id, status }, 'Status atualizado');
            }
          }
        }
      }
    }

    return reply.send({ status: 'ok' });
  });
};

export default webhookRoutes;
