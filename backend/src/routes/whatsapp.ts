import { FastifyPluginAsync } from 'fastify';
import axios from 'axios';
import { sendWhatsAppMessage, uploadAndSendAudio, uploadAndSendMedia } from '../services/whatsappService';
import { getConversations, getConversation, markConversationRead, archiveConversation, startConversation } from '../store/messageStore';

interface SendMessageBody {
  to: string;
  message: string;
}

interface SendAudioBody {
  to: string;
  audio: string; // base64
  mimeType: string;
}

interface SendMediaBody {
  to: string;
  media: string; // base64
  mimeType: string;
  mediaType: 'image' | 'document' | 'video' | 'audio';
  filename?: string;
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

  fastify.post('/conversations/start', async (request, reply) => {
    const { phone, contactName } = request.body as { phone: string; contactName?: string };
    if (!phone) return reply.status(400).send({ error: 'Campo phone é obrigatório' });
    const conv = startConversation(phone, contactName);
    return reply.send(conv);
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
    } catch (error: any) {
      request.log.error(error);
      const detail = error?.response?.data?.error?.message ?? error?.message ?? 'Erro desconhecido';
      return reply.status(500).send({ error: 'Falha ao enviar mensagem', detail });
    }
  });

  // ─── Proxy de mídia (áudio) ───────────────────────────────────────
  fastify.get('/media/:mediaId', async (request, reply) => {
    const { mediaId } = request.params as { mediaId: string };
    const WA_API_TOKEN = process.env.WHATSAPP_API_TOKEN;

    if (!WA_API_TOKEN) {
      return reply.status(500).send({ error: 'WHATSAPP_API_TOKEN não configurado' });
    }

    try {
      // 1) Busca metadados do media (URL de download + mime_type)
      const metaRes = await axios.get(`https://graph.facebook.com/v25.0/${mediaId}`, {
        headers: { Authorization: `Bearer ${WA_API_TOKEN}` },
      });
      const { url: downloadUrl, mime_type: mimeType } = metaRes.data as { url: string; mime_type: string };

      // 2) Faz download do binário
      const binRes = await axios.get(downloadUrl, {
        headers: { Authorization: `Bearer ${WA_API_TOKEN}` },
        responseType: 'arraybuffer',
      });

      reply.header('Content-Type', mimeType ?? 'audio/ogg');
      reply.header('Cache-Control', 'private, max-age=3600');
      return reply.send(Buffer.from(binRes.data));
    } catch (error) {
      request.log.error(error);
      return reply.status(500).send({ error: 'Falha ao buscar mídia' });
    }
  });

  // ─── Envio de áudio gravado pelo microfone ────────────────────────
  fastify.post('/send-audio', async (request, reply) => {
    const body = request.body as SendAudioBody;

    if (!body?.to || !body?.audio || !body?.mimeType) {
      return reply.status(400).send({ error: 'Campos to, audio e mimeType são obrigatórios' });
    }

    try {
      const buffer = Buffer.from(body.audio, 'base64');
      const result = await uploadAndSendAudio(body.to, buffer, body.mimeType);
      return reply.send(result);
    } catch (error: any) {
      request.log.error(error);
      const msg = error?.message ?? String(error);
      return reply.status(500).send({ error: 'Falha ao enviar áudio', detail: msg });
    }
  });

  fastify.post('/send-media', async (request, reply) => {
    const body = request.body as SendMediaBody;
    if (!body?.to || !body?.media || !body?.mimeType || !body?.mediaType) {
      return reply.status(400).send({ error: 'Campos to, media, mimeType e mediaType são obrigatórios' });
    }
    try {
      const buffer = Buffer.from(body.media, 'base64');
      const result = await uploadAndSendMedia(body.to, buffer, body.mimeType, body.mediaType, body.filename);
      return reply.send(result);
    } catch (error: any) {
      request.log.error(error);
      return reply.status(500).send({ error: 'Falha ao enviar mídia', detail: error?.message ?? String(error) });
    }
  });
};

export default whatsappRoutes;
