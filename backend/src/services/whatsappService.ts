import axios from 'axios';
import { spawn } from 'child_process';
import { addOutbound } from '../store/messageStore';
import type { MediaType } from '../store/messageStore';

const ACCEPTED_AUDIO = ['audio/aac', 'audio/mp4', 'audio/mpeg', 'audio/amr', 'audio/ogg', 'audio/opus'];

async function convertToOgg(input: Buffer, inputMime: string): Promise<Buffer> {
  const fmt = inputMime.includes('mp4') ? 'mp4' : inputMime.includes('ogg') ? 'ogg' : 'webm';
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', ['-f', fmt, '-i', 'pipe:0', '-acodec', 'libopus', '-f', 'ogg', 'pipe:1']);
    const chunks: Buffer[] = [];
    proc.stdout.on('data', (d: Buffer) => chunks.push(d));
    proc.on('close', (code) => code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`ffmpeg saiu com código ${code}`)));
    proc.on('error', reject);
    proc.stdin.write(input);
    proc.stdin.end();
  });
}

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

export async function uploadAndSendAudio(to: string, buffer: Buffer, mimeType: string) {
  const WA_API_URL = process.env.WHATSAPP_API_URL;
  const WA_API_TOKEN = process.env.WHATSAPP_API_TOKEN;

  if (!WA_API_URL || !WA_API_TOKEN) {
    throw new Error('WHATSAPP_API_URL e WHATSAPP_API_TOKEN são obrigatórios');
  }

  const phoneNumberId = WA_API_URL.split('/').pop();

  // Converte para OGG se o formato não for aceito pela Meta
  const baseMime = mimeType.split(';')[0].trim();
  let uploadBuffer = buffer;
  let uploadMime = baseMime;
  if (!ACCEPTED_AUDIO.includes(baseMime)) {
    uploadBuffer = await convertToOgg(buffer, baseMime);
    uploadMime = 'audio/ogg';
  }

  // 1) Upload do arquivo de áudio via multipart
  const formData = new FormData();
  formData.append('messaging_product', 'whatsapp');
  formData.append('file', new Blob([uploadBuffer], { type: uploadMime }), 'audio.ogg');

  const uploadRes = await fetch(`https://graph.facebook.com/v25.0/${phoneNumberId}/media`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${WA_API_TOKEN}` },
    body: formData,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Falha no upload de mídia: ${uploadRes.status} ${errText}`);
  }

  const uploadData = await uploadRes.json() as { id: string };
  const mediaId = uploadData.id;

  // 2) Envia mensagem de áudio com o media ID
  const response = await axios.post(`${WA_API_URL}/messages`, {
    messaging_product: 'whatsapp',
    to,
    type: 'audio',
    audio: { id: mediaId },
  }, {
    headers: {
      Authorization: `Bearer ${WA_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
  });

  const msgId = response.data?.messages?.[0]?.id ?? 'unknown';
  addOutbound(to, '[Áudio]', msgId, 'audio', mediaId);

  return { status: 'sent', data: response.data };
}

export async function uploadAndSendMedia(
  to: string,
  buffer: Buffer,
  mimeType: string,
  mediaType: MediaType,
  filename?: string,
) {
  const WA_API_URL = process.env.WHATSAPP_API_URL;
  const WA_API_TOKEN = process.env.WHATSAPP_API_TOKEN;
  if (!WA_API_URL || !WA_API_TOKEN) throw new Error('Credenciais WhatsApp não configuradas');

  const phoneNumberId = WA_API_URL.split('/').pop();
  const baseMime = mimeType.split(';')[0].trim();

  let uploadBuffer = buffer;
  let uploadMime = baseMime;
  if (mediaType === 'audio' && !ACCEPTED_AUDIO.includes(baseMime)) {
    uploadBuffer = await convertToOgg(buffer, baseMime);
    uploadMime = 'audio/ogg';
  }

  const fname = filename || `file.${uploadMime.split('/')[1] || 'bin'}`;
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('file', new Blob([uploadBuffer], { type: uploadMime }), fname);

  const uploadRes = await fetch(`https://graph.facebook.com/v25.0/${phoneNumberId}/media`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${WA_API_TOKEN}` },
    body: form,
  });
  if (!uploadRes.ok) {
    const err = await uploadRes.text();
    throw new Error(`Upload falhou: ${uploadRes.status} ${err}`);
  }
  const { id: mediaId } = await uploadRes.json() as { id: string };

  const mediaPayload: Record<string, any> = { id: mediaId };
  if (mediaType === 'document' && filename) mediaPayload.filename = filename;

  const response = await axios.post(`${WA_API_URL}/messages`, {
    messaging_product: 'whatsapp',
    to,
    type: mediaType,
    [mediaType]: mediaPayload,
  }, { headers: { Authorization: `Bearer ${WA_API_TOKEN}`, 'Content-Type': 'application/json' } });

  const msgId = response.data?.messages?.[0]?.id ?? 'unknown';
  const bodyLabel = mediaType === 'audio' ? '[Áudio]'
    : mediaType === 'image' ? '[Imagem]'
    : mediaType === 'video' ? '[Vídeo]'
    : filename || '[Documento]';

  addOutbound(to, bodyLabel, msgId, mediaType, mediaId, filename);
  return { status: 'sent', data: response.data };
}
