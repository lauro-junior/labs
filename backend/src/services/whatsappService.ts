import axios from 'axios';
import { addOutbound } from '../store/messageStore';

export async function sendWhatsAppMessage(to: string, message: string) {
  const WA_API_URL = process.env.WHATSAPP_API_URL;
  const WA_API_TOKEN = process.env.WHATSAPP_API_TOKEN;

  if (!WA_API_URL || !WA_API_TOKEN) {
    throw new Error('WHATSAPP_API_URL e WHATSAPP_API_TOKEN são obrigatórios');
  }

  const payload = {
    messaging_product: 'whatsapp',
    to,
    type: 'text',
    text: { body: message },
  };

  const response = await axios.post(`${WA_API_URL}/messages`, payload, {
    headers: {
      Authorization: `Bearer ${WA_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
  });

  const msgId = response.data?.messages?.[0]?.id ?? 'unknown';
  addOutbound(to, message, msgId);

  return { status: 'sent', data: response.data };
}
