import { useState, useEffect, useRef } from 'react';
import { fetchConversations, sendMessage, markAsRead, archiveConversation } from './api';
import type { Conversation, Message, MessageStatus } from './types';
import './App.css';

// ─── Logo Sizex ──────────────────────────────────────────────────
function SizexLogo({ size = 32 }: { size?: number }) {
  return (
    <img src="/LogoSizex.png" width={size} height={size} alt="Sizex" style={{ objectFit: 'contain', flexShrink: 0 }} />
  );
}

// ─── Toggle Interruptor ───────────────────────────────────────────
function ThemeSwitch({ theme, onToggle }: { theme: 'light' | 'dark'; onToggle: () => void }) {
  return (
    <label className="theme-switch" onClick={onToggle} title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}>
      <span className={`sw-track${theme === 'light' ? ' sw-on' : ''}`}>
        <span className="sw-moon">🌙</span>
        <span className="sw-sun">☀️</span>
        <span className="sw-thumb" />
      </span>
    </label>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────
function timeAgo(ts: number) {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function Avatar({ name }: { name: string }) {
  const initials = name.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();
  return <div className="avatar">{initials}</div>;
}

function Ticks({ status }: { status?: MessageStatus }) {
  if (!status) return null;
  if (status === 'sent') return (
    <span className="ticks ticks-sent" title="Enviado">
      <svg width="13" height="9" viewBox="0 0 13 9" fill="none">
        <path d="M1 4.5h8.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
        <path d="M7 1.5l3 3-3 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </span>
  );
  if (status === 'delivered') return (
    <span className="ticks ticks-delivered" title="Recebido">
      <svg width="13" height="10" viewBox="0 0 13 10" fill="none">
        <path d="M1.5 5.5l3.5 3.5L11.5 1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </span>
  );
  return (
    <span className="ticks ticks-read" title="Visualizado">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.5"/>
        <path d="M4.5 7l2 2.5L9.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </span>
  );
}

// ─── Sidebar ─────────────────────────────────────────────────────
function Sidebar({ conversations, selected, onSelect, theme, onThemeToggle }: {
  conversations: Conversation[];
  selected: string | null;
  onSelect: (phone: string) => void;
  theme: 'light' | 'dark';
  onThemeToggle: () => void;
}) {
  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <SizexLogo size={34} />
        <div className="logo-text">
          <span className="logo-s">S</span><span className="logo-izex">izex</span>
        </div>
        <span className="logo-product">Chat</span>
        <ThemeSwitch theme={theme} onToggle={onThemeToggle} />
      </div>

      <div className="sidebar-label">Triagem</div>

      <div className="conv-list">
        {conversations.length === 0 && (
          <div className="empty-list">Nenhuma conversa ainda</div>
        )}
        {conversations.map(conv => {
          const last = conv.messages[conv.messages.length - 1];
          return (
            <button
              key={conv.phone}
              className={`conv-item ${selected === conv.phone ? 'active' : ''}`}
              onClick={() => onSelect(conv.phone)}
            >
              <Avatar name={conv.contactName} />
              <div className="conv-info">
                <div className="conv-row">
                  <span className="conv-name">{conv.contactName}</span>
                  <span className="conv-time">{timeAgo(conv.updatedAt)}</span>
                </div>
                <div className="conv-row">
                  <span className="conv-preview">
                    {last ? (last.direction === 'outbound' ? '↪ ' : '') + last.body : ''}
                  </span>
                  {conv.unreadCount > 0 && (
                    <span className="badge">{conv.unreadCount}</span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

// ─── Attachment Menu ──────────────────────────────────────────────
function AttachMenu({ onClose, onFile }: { onClose: () => void; onFile: (file: File, type: 'image' | 'audio' | 'document') => void }) {
  const imgRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);

  function pick(ref: React.RefObject<HTMLInputElement | null>) {
    ref.current?.click();
    onClose();
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>, type: 'image' | 'audio' | 'document') {
    const file = e.target.files?.[0];
    if (file) onFile(file, type);
    e.target.value = '';
  }

  return (
    <>
      <div className="attach-backdrop" onClick={onClose} />
      <div className="attach-menu">
        <button className="attach-opt" onClick={() => pick(imgRef)}>
          <span className="attach-icon img-icon">🖼️</span>
          <span>Imagem</span>
        </button>
        <button className="attach-opt" onClick={() => pick(audioRef)}>
          <span className="attach-icon audio-icon">🎵</span>
          <span>Áudio</span>
        </button>
        <button className="attach-opt" onClick={() => pick(docRef)}>
          <span className="attach-icon doc-icon">📎</span>
          <span>Arquivo</span>
        </button>
      </div>
      <input ref={imgRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => handleChange(e, 'image')} />
      <input ref={audioRef} type="file" accept="audio/*" style={{ display: 'none' }} onChange={e => handleChange(e, 'audio')} />
      <input ref={docRef} type="file" style={{ display: 'none' }} onChange={e => handleChange(e, 'document')} />
    </>
  );
}

// ─── Chat Panel ───────────────────────────────────────────────────
function ChatPanel({ conversation, onSend, onArchive }: {
  conversation: Conversation;
  onSend: (msg: string) => Promise<void>;
  onArchive: () => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [pendingFile, setPendingFile] = useState<{ file: File; type: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation.messages.length]);

  async function handleSend() {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setText('');
    try {
      await onSend(trimmed);
    } catch {
      setText(trimmed);
    } finally {
      setSending(false);
    }
  }

  function handleFile(file: File, type: 'image' | 'audio' | 'document') {
    setPendingFile({ file, type });
  }

  return (
    <div className="chat-panel">
      <div className="chat-header">
        <Avatar name={conversation.contactName} />
        <div className="chat-header-info">
          <span className="chat-name">{conversation.contactName}</span>
          <span className="chat-phone">{conversation.phone}</span>
        </div>
        <button className="archive-btn" onClick={onArchive} title="Finalizar atendimento e arquivar conversa">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 11 12 14 22 4" stroke="currentColor"/>
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" stroke="currentColor"/>
          </svg>
        </button>
      </div>

      <div className="messages">
        {conversation.messages.map((msg: Message) => (
          <div key={msg.id} className={`msg-wrap ${msg.direction}`}>
            <div className={`bubble ${msg.direction}`}>
              <span>{msg.body}</span>
              <div className="msg-meta">
                <span className="msg-time">
                  {new Date(msg.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </span>
                {msg.direction === 'outbound' && <Ticks status={msg.status} />}
              </div>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {pendingFile && (
        <div className="pending-file">
          <span>📎 {pendingFile.file.name}</span>
          <button onClick={() => setPendingFile(null)}>✕</button>
        </div>
      )}

      <div className="input-bar">
        <div className="attach-wrap">
          <button className="attach-btn" onClick={() => setShowAttach(v => !v)} title="Anexar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
          {showAttach && <AttachMenu onClose={() => setShowAttach(false)} onFile={handleFile} />}
        </div>

        <textarea
          className="msg-input"
          placeholder="Digite uma mensagem... (Enter para enviar)"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          rows={1}
        />
        <button className="send-btn" onClick={handleSend} disabled={sending || !text.trim()}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M22 2L11 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
            <path d="M22 2L15 22L11 13L2 9L22 2Z" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      </div>
    </div>
  );
}

// ─── App ──────────────────────────────────────────────────────────
export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  async function load() {
    const data = await fetchConversations();
    setConversations(Array.isArray(data) ? data : []);
  }

  useEffect(() => {
    load();
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, []);

  async function handleSelect(phone: string) {
    setSelected(phone);
    await markAsRead(phone);
    await load();
  }

  const selectedConv = conversations.find(c => c.phone === selected) ?? null;

  async function handleSend(msg: string) {
    if (!selected) return;
    await sendMessage(selected, msg);
    await load();
  }

  async function handleArchive() {
    if (!selected) return;
    await archiveConversation(selected);
    setSelected(null);
    await load();
  }

  return (
    <div className="app">
      <Sidebar
        conversations={conversations}
        selected={selected}
        onSelect={handleSelect}
        theme={theme}
        onThemeToggle={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
      />
      <main className="main">
        {selectedConv ? (
          <ChatPanel conversation={selectedConv} onSend={handleSend} onArchive={handleArchive} />
        ) : (
          <div className="empty-chat">
            <SizexLogo size={64} />
            <div className="empty-title">Bem-vindo ao Sizex Chat</div>
            <div className="empty-sub">Selecione uma conversa para começar</div>
          </div>
        )}
      </main>
    </div>
  );
}
