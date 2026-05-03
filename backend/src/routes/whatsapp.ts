import { FastifyPluginAsync } from 'fastify';
import { sendWhatsAppMessage } from '../services/whatsappService';
import { getConversations, getConversation, markConversationRead, archiveConversation } from '../store/messageStore';

interface SendMessageBody {
  to: string;
  message: string;
}

const whatsappRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/health', async () => ({ status: 'ok', service: 'whatsapp-backend' }));

  fastify.get('/conversations', async () => getConversations());

  fastify.get('/conversations/:phone', async (request, reply) => {
    const { phone } = request.params as { phone: string };
    const conv = getConversation(phone);
    if (!conv) return reply.status(404).send({ error: 'Conversa não encontrada' });
    return conv;
  });

  fastify.post('/conversations/:phone/read', async (request, reply) => {
    const { phone } = request.params as { phone: string };
    markConversationRead(phone);
    return reply.send({ status: 'ok' });
  });

  fastify.post('/conversations/:phone/archive', async (request, reply) => {
    const { phone } = request.params as { phone: string };
    archiveConversation(phone);
    return reply.send({ status: 'ok' });
  });

  fastify.post('/send', async (request, reply) => {
    const body = request.body as SendMessageBody;

    if (!body?.to || !body?.message) {
      return reply.status(400).send({ error: 'Campos to e message são obrigatórios' });
    }

    try {
      const result = await sendWhatsAppMessage(body.to, body.message);
      return reply.send(result);
    } catch (error) {
      request.log.error(error);
      return reply.status(500).send({ error: 'Falha ao enviar mensagem' });
    }
  });
};

export default whatsappRoutes;
