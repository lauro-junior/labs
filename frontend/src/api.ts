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

export async function sendMessage(to: string, message: string) {
  const res = await fetch(`${BASE}/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, message }),
  });
  return res.json();
}
