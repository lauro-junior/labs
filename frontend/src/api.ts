import type { Conversation } from './types';

const BASE = 'http://localhost:4000/api';

export async function fetchConversations(): Promise<Conversation[]> {
  const res = await fetch(`${BASE}/conversations`);
  return res.json();
}

export async function fetchConversation(phone: string): Promise<Conversation> {
  const res = await fetch(`${BASE}/conversations/${phone}`);
  return res.json();
}

export async function markAsRead(phone: string) {
  await fetch(`${BASE}/conversations/${phone}/read`, { method: 'POST' });
}

export async function archiveConversation(phone: string) {
  await fetch(`${BASE}/conversations/${phone}/archive`, { method: 'POST' });
}

export async function startConversation(phone: string): Promise<void> {
  await fetch(`${BASE}/conversations/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  });
}

export async function sendMessage(to: string, message: string) {
  const res = await fetch(`${BASE}/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, message }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.detail ?? data?.error ?? `Erro ${res.status}`);
  return data;
}

export async function sendMediaMessage(
  to: string,
  file: File,
  mediaType: 'image' | 'document' | 'video' | 'audio',
) {
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = () => reject(new Error('Falha ao ler arquivo'));
    reader.readAsDataURL(file);
  });
  const res = await fetch(`${BASE}/send-media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, media: base64, mimeType: file.type, mediaType, filename: file.name }),
  });
  if (!res.ok) throw new Error(`Erro ${res.status}`);
  return res.json();
}

export async function sendAudioMessage(to: string, blob: Blob, mimeType: string) {
  // FileReader é mais confiável para blobs grandes
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      resolve(dataUrl.split(',')[1]);
    };
    reader.onerror = () => reject(new Error('Falha ao ler áudio'));
    reader.readAsDataURL(blob);
  });

  const res = await fetch(`${BASE}/send-audio`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, audio: base64, mimeType }),
  });
  if (!res.ok) throw new Error(`Erro ${res.status} ao enviar áudio`);
  return res.json();
}
