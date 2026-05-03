export type MessageStatus = 'sent' | 'delivered' | 'read';
export type MediaType = 'audio' | 'image' | 'document' | 'video';

export interface Message {
  id: string;
  from: string;
  contactName: string;
  body: string;
  timestamp: number;
  direction: 'inbound' | 'outbound';
  status?: MessageStatus;
  mediaType?: MediaType;
  mediaId?: string;
  filename?: string;
}

export interface Conversation {
  phone: string;
  contactName: string;
  messages: Message[];
  updatedAt: number;
  unreadCount: number;
}
