import fs from 'fs';
import path from 'path';

export type MessageStatus = 'sent' | 'delivered' | 'read';

export interface Message {
  id: string;
  from: string;
  contactName: string;
  body: string;
  timestamp: number;
  direction: 'inbound' | 'outbound';
  status?: MessageStatus;
}

export interface Conversation {
  phone: string;
  contactName: string;
  messages: Message[];
  updatedAt: number;
  unreadCount: number;
  archived?: boolean;
}

// ─── Persistência em disco ────────────────────────────────────────
const DATA_FILE = path.join(__dirname, '../../data/conversations.json');

function loadFromDisk(): Map<string, Conversation> {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const arr: Conversation[] = JSON.parse(raw);
    return new Map(arr.map(c => [c.phone, c]));
  } catch {
    return new Map();
  }
}

function saveToDisk() {
  const arr = [...conversations.values()];
  fs.writeFileSync(DATA_FILE, JSON.stringify(arr, null, 2), 'utf-8');
}

const conversations = loadFromDisk();

// ─── Funções do store ─────────────────────────────────────────────
export function upsertMessage(msg: Message) {
  const conv = conversations.get(msg.from) ?? {
    phone: msg.from,
    contactName: msg.contactName,
    messages: [],
    updatedAt: msg.timestamp,
    unreadCount: 0,
  };

  if (msg.contactName && msg.contactName !== msg.from) {
    conv.contactName = msg.contactName;
  }

  conv.messages.push(msg);
  conv.updatedAt = msg.timestamp;
  conv.unreadCount += 1;
  conv.archived = false;
  conversations.set(msg.from, conv);
  saveToDisk();
}

export function addOutbound(to: string, body: string, id: string) {
  const conv = conversations.get(to) ?? {
    phone: to,
    contactName: to,
    messages: [],
    updatedAt: Date.now(),
    unreadCount: 0,
  };

  conv.messages.push({
    id,
    from: to,
    contactName: conv.contactName,
    body,
    timestamp: Date.now(),
    direction: 'outbound',
    status: 'sent',
  });
  conv.updatedAt = Date.now();
  conversations.set(to, conv);
  saveToDisk();
}

const statusRank: Record<MessageStatus, number> = { sent: 1, delivered: 2, read: 3 };

export function updateMessageStatus(msgId: string, status: MessageStatus) {
  for (const conv of conversations.values()) {
    const msg = conv.messages.find(m => m.id === msgId);
    if (msg) {
      if ((statusRank[status] ?? 0) > (statusRank[msg.status ?? 'sent'] ?? 0)) {
        msg.status = status;
        saveToDisk();
      }
      break;
    }
  }
}

export function markConversationRead(phone: string) {
  const conv = conversations.get(phone);
  if (conv) {
    conv.unreadCount = 0;
    saveToDisk();
  }
}

export function archiveConversation(phone: string) {
  const conv = conversations.get(phone);
  if (conv) {
    conv.archived = true;
    saveToDisk();
  }
}

export function getConversations(): Conversation[] {
  return [...conversations.values()]
    .filter(c => !c.archived)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getConversation(phone: string): Conversation | undefined {
  return conversations.get(phone);
}
