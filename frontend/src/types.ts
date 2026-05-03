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
}
