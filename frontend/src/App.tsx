import { useState, useEffect, useRef, useCallback } from 'react';
import { fetchConversations, sendMessage, sendAudioMessage, sendMediaMessage, markAsRead, archiveConversation, startConversation } from './api';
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
    <span className="ticks sent" title="Enviado">
      <svg width="13" height="9" viewBox="0 0 13 9" fill="none">
        <path d="M1 4.5h8.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
        <path d="M7 1.5l3 3-3 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </span>
  );
  if (status === 'delivered') return (
    <span className="ticks delivered" title="Recebido">
      <svg width="13" height="10" viewBox="0 0 13 10" fill="none">
        <path d="M1.5 5.5l3.5 3.5L11.5 1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </span>
  );
  return (
    <span className="ticks read" title="Visualizado">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.5"/>
        <path d="M4.5 7l2 2.5L9.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </span>
  );
}

// ─── AudioPlayer ─────────────────────────────────────────────────
function AudioPlayer({ src, outbound }: { src: string; outbound?: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) el.pause(); else el.play();
  }

  function setSpeedAndApply(s: number) {
    setSpeed(s);
    if (audioRef.current) audioRef.current.playbackRate = s;
  }

  function handleSeek(e: React.MouseEvent<HTMLDivElement>) {
    const el = audioRef.current;
    if (!el || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    el.currentTime = ((e.clientX - rect.left) / rect.width) * duration;
  }

  function fmt(s: number) {
    return `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
  }

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className={`audio-player-wrap${outbound ? ' outbound' : ''}`}>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setCurrentTime(0); }}
        onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime ?? 0)}
        onLoadedMetadata={() => setDuration(audioRef.current?.duration ?? 0)}
      />
      <button className="audio-play-btn" onClick={togglePlay}>
        {playing ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <rect x="6" y="4" width="4" height="16" rx="1"/>
            <rect x="14" y="4" width="4" height="16" rx="1"/>
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z"/>
          </svg>
        )}
      </button>
      <div className="audio-timeline">
        <div className="audio-progress-track" onClick={handleSeek}>
          <div className="audio-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="audio-time-row">
          <span className="audio-time">{fmt(currentTime)}</span>
          <span className="audio-time">{fmt(duration)}</span>
        </div>
      </div>
      <div className="audio-speeds">
        {([1, 1.5, 2] as const).map(s => (
          <button
            key={s}
            className={`speed-btn${speed === s ? ' active' : ''}`}
            onClick={() => setSpeedAndApply(s)}
          >
            {s}x
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── MicButton ───────────────────────────────────────────────────
function MicButton({ onSendAudio }: { onSendAudio: (blob: Blob | File, mimeType: string) => Promise<void> }) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobEvent['data'][]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopRecording = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
    setSeconds(0);
  }, []);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
        ? 'audio/ogg;codecs=opus'
        : 'audio/webm';

      const mr = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        if (chunksRef.current.length === 0) {
          alert('Nenhum áudio gravado.');
          return;
        }
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        onSendAudio(blob, mimeType).catch(() => alert('Falha ao enviar áudio.'));
      };

      mr.start(250);
      setRecording(true);
      setSeconds(0);
      timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000);
    } catch (err) {
      console.error('Microfone:', err);
      alert('Não foi possível acessar o microfone. Verifique as permissões do navegador.');
    }
  }, [onSendAudio]);

  function handleClick() {
    if (recording) {
      stopRecording();
    } else {
      startRecording();
    }
  }

  function formatTime(s: number) {
    const m = Math.floor(s / 60).toString().padStart(2, '0');
    const sec = (s % 60).toString().padStart(2, '0');
    return `${m}:${sec}`;
  }

  return (
    <div className="mic-wrap">
      {recording && <span className="mic-timer">{formatTime(seconds)}</span>}
      <button
        className={`mic-btn${recording ? ' mic-recording' : ''}`}
        onClick={handleClick}
        title={recording ? 'Parar e enviar' : 'Gravar áudio'}
        type="button"
      >
        {recording ? (
          // Ícone de stop (quadrado)
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <rect x="4" y="4" width="16" height="16" rx="2"/>
          </svg>
        ) : (
          // Ícone de microfone
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <rect x="9" y="2" width="6" height="12" rx="3" stroke="currentColor" strokeWidth="2"/>
            <path d="M5 10a7 7 0 0 0 14 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            <line x1="12" y1="19" x2="12" y2="22" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            <line x1="9" y1="22" x2="15" y2="22" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        )}
      </button>
    </div>
  );
}

// ─── Nova Conversa Modal ──────────────────────────────────────────
function NewConvModal({ onClose, onStart }: { onClose: () => void; onStart: (phone: string) => void }) {
  const [phone, setPhone] = useState('+55');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Posiciona o cursor no final do +55
    const el = inputRef.current;
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) return;
    onStart(digits);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <div className="modal-title">Nova conversa</div>
        <form onSubmit={handleSubmit} className="modal-form">
          <input
            ref={inputRef}
            className="modal-input"
            type="tel"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            placeholder="+55 11 99999-9999"
          />
          <div className="modal-actions">
            <button type="button" className="modal-cancel" onClick={onClose}>Cancelar</button>
            <button type="submit" className="modal-confirm">Iniciar</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Sidebar ─────────────────────────────────────────────────────
function Sidebar({ conversations, selected, onSelect, theme, onThemeToggle, onNewConv }: {
  conversations: Conversation[];
  selected: string | null;
  onSelect: (phone: string) => void;
  theme: 'light' | 'dark';
  onThemeToggle: () => void;
  onNewConv: () => void;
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

      <div className="sidebar-footer">
        <button className="new-conv-fab" onClick={onNewConv} title="Nova conversa">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
          </svg>
        </button>
      </div>
    </aside>
  );
}

// ─── Attachment Menu ──────────────────────────────────────────────
function AttachMenu({ onClose, onPick }: { onClose: () => void; onPick: (type: 'image' | 'audio' | 'document') => void }) {
  return (
    <>
      <div className="attach-backdrop" onClick={onClose} />
      <div className="attach-menu">
        <button className="attach-opt" onClick={() => onPick('image')}>
          <span className="attach-icon-wrap attach-icon-image">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="1.8"/>
              <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/>
              <path d="M3 15l5-5 4 4 3-3 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </span>
          <span>Imagem</span>
        </button>
        <button className="attach-opt" onClick={() => onPick('audio')}>
          <span className="attach-icon-wrap attach-icon-audio">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
              <path d="M12 7a5 5 0 0 1 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
              <rect x="2" y="9" width="4" height="6" rx="2" fill="currentColor"/>
              <path d="M6 12h2a4 4 0 0 0 4-4V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
            </svg>
          </span>
          <span>Áudio</span>
        </button>
        <button className="attach-opt" onClick={() => onPick('document')}>
          <span className="attach-icon-wrap attach-icon-doc">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
              <polyline points="14 2 14 8 20 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              <line x1="8" y1="13" x2="16" y2="13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
              <line x1="8" y1="17" x2="13" y2="17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
            </svg>
          </span>
          <span>Arquivo</span>
        </button>
      </div>
    </>
  );
}

// ─── Chat Panel ───────────────────────────────────────────────────
function ChatPanel({ conversation, onSend, onArchive, onSendAudio, onSendFile }: {
  conversation: Conversation;
  onSend: (msg: string) => Promise<void>;
  onArchive: () => Promise<void>;
  onSendAudio: (blob: Blob | File, mimeType: string) => Promise<void>;
  onSendFile: (file: File, mediaType: 'image' | 'document' | 'video') => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [pendingFile, setPendingFile] = useState<{ file: File; type: 'image' | 'audio' | 'document' } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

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
    } catch (err: any) {
      setText(trimmed);
      alert(`Falha ao enviar: ${err?.message ?? 'Erro desconhecido'}`);
    } finally {
      setSending(false);
    }
  }

  function handleAttachPick(type: 'image' | 'audio' | 'document') {
    setShowAttach(false);
    if (type === 'image') imgInputRef.current?.click();
    else if (type === 'audio') audioInputRef.current?.click();
    else docInputRef.current?.click();
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>, type: 'image' | 'audio' | 'document') {
    const file = e.target.files?.[0];
    if (file) setPendingFile({ file, type });
    e.target.value = '';
  }

  async function handleSendFile() {
    if (!pendingFile || sending) return;
    setSending(true);
    const { file, type } = pendingFile;
    setPendingFile(null);
    try {
      if (type === 'audio') {
        await onSendAudio(file, file.type);
      } else {
        await onSendFile(file, type === 'document' ? 'document' : 'image');
      }
    } catch {
      alert('Falha ao enviar arquivo.');
    } finally {
      setSending(false);
    }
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
              {msg.mediaType === 'audio' && msg.mediaId ? (
                <AudioPlayer
                  src={`http://localhost:4000/api/media/${msg.mediaId}`}
                  outbound={msg.direction === 'outbound'}
                />
              ) : msg.mediaType === 'image' && msg.mediaId ? (
                <img
                  className="msg-image"
                  src={`http://localhost:4000/api/media/${msg.mediaId}`}
                  alt="Imagem"
                  onClick={() => window.open(`http://localhost:4000/api/media/${msg.mediaId}`, '_blank')}
                />
              ) : msg.mediaType === 'video' && msg.mediaId ? (
                <video
                  className="msg-video"
                  src={`http://localhost:4000/api/media/${msg.mediaId}`}
                  controls
                  preload="metadata"
                />
              ) : msg.mediaType === 'document' && msg.mediaId ? (
                <a
                  className="msg-document"
                  href={`http://localhost:4000/api/media/${msg.mediaId}`}
                  target="_blank"
                  rel="noreferrer"
                  download={msg.filename || true}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                    <polyline points="14 2 14 8 20 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  <span>{msg.filename || msg.body}</span>
                </a>
              ) : (
                <span>{msg.body}</span>
              )}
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
          <span className="pending-file-name">
            {pendingFile.type === 'image' ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{verticalAlign:'middle',marginRight:6}}>
                <rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="1.8"/>
                <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/>
                <path d="M3 15l5-5 4 4 3-3 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            ) : pendingFile.type === 'audio' ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{verticalAlign:'middle',marginRight:6}}>
                <rect x="9" y="2" width="6" height="12" rx="3" stroke="currentColor" strokeWidth="1.8"/>
                <path d="M5 10a7 7 0 0 0 14 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                <line x1="12" y1="19" x2="12" y2="22" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{verticalAlign:'middle',marginRight:6}}>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                <polyline points="14 2 14 8 20 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            )}
            {pendingFile.file.name}
          </span>
          <div className="pending-file-actions">
            <button className="pending-send-btn" onClick={handleSendFile} disabled={sending}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M22 2L11 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
                <path d="M22 2L15 22L11 13L2 9L22 2Z" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
            <button onClick={() => setPendingFile(null)}>✕</button>
          </div>
        </div>
      )}

      <div className="input-bar">
        <div className="attach-wrap">
          <button className="attach-btn" onClick={() => setShowAttach(v => !v)} title="Anexar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
          {showAttach && <AttachMenu onClose={() => setShowAttach(false)} onPick={handleAttachPick} />}
        </div>

        <textarea
          className="msg-input"
          placeholder="Digite uma mensagem... (Enter para enviar)"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          rows={1}
        />

        {text.trim() === '' ? (
          <MicButton onSendAudio={onSendAudio} />
        ) : (
          <button className="send-btn" onClick={handleSend} disabled={sending || !text.trim()}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M22 2L11 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
              <path d="M22 2L15 22L11 13L2 9L22 2Z" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        )}
      </div>

      {/* Inputs de arquivo persistentes — sempre no DOM para garantir que onChange dispare */}
      <input ref={imgInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => handleFileChange(e, 'image')} />
      <input ref={audioInputRef} type="file" accept="audio/*" style={{ display: 'none' }} onChange={e => handleFileChange(e, 'audio')} />
      <input ref={docInputRef} type="file" style={{ display: 'none' }} onChange={e => handleFileChange(e, 'document')} />
    </div>
  );
}

// ─── App ──────────────────────────────────────────────────────────
export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [showNewConv, setShowNewConv] = useState(false);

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

  async function handleSendAudio(blob: Blob | File, mimeType: string) {
    if (!selected) return;
    if (blob instanceof File) {
      await sendMediaMessage(selected, blob, 'audio');
    } else {
      await sendAudioMessage(selected, blob, mimeType);
    }
    await load();
  }

  async function handleNewConv(phone: string) {
    setShowNewConv(false);
    await startConversation(phone);
    await load();
    setSelected(phone);
  }

  async function handleSendFile(file: File, mediaType: 'image' | 'document' | 'video') {
    if (!selected) return;
    await sendMediaMessage(selected, file, mediaType);
    await load();
  }

  return (
    <div className="app">
      {showNewConv && <NewConvModal onClose={() => setShowNewConv(false)} onStart={handleNewConv} />}
      <Sidebar
        conversations={conversations}
        selected={selected}
        onSelect={handleSelect}
        theme={theme}
        onThemeToggle={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
        onNewConv={() => setShowNewConv(true)}
      />
      <main className="main">
        {selectedConv ? (
          <ChatPanel conversation={selectedConv} onSend={handleSend} onArchive={handleArchive} onSendAudio={handleSendAudio} onSendFile={handleSendFile} />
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
