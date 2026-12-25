import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Feather, MessageSquare, Send, X } from 'lucide-react';
import type {
  ChatMessage,
  ClientGameView,
  GameLogEntry,
} from '../../shared/types';
import type { TranslationBundle } from '../../shared/i18n/types';
import { HouseSigil } from './HouseSigil';
import { soundEngine } from '../audio/soundEngine';

export interface ChroniclePanelProps {
  open: boolean;
  game: ClientGameView;
  chatMessages: ChatMessage[];
  t: TranslationBundle;
  formatLog: (entry: GameLogEntry) => string;
  onSendChat: (text: string) => void;
  onClose: () => void;
}

const MAX_VISIBLE_CHRONICLE_ROWS = 80;

export const ChroniclePanel: React.FC<ChroniclePanelProps> = React.memo(({
  open,
  game,
  chatMessages,
  t,
  formatLog,
  onSendChat,
  onClose,
}) => {
  const [tab, setTab] = useState<'log' | 'chat'>('log');
  const [draft, setDraft] = useState('');
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const visibleLogs = useMemo(
    () => (open ? game.log.slice(-MAX_VISIBLE_CHRONICLE_ROWS) : []),
    [open, game.log]
  );
  const visibleChats = useMemo(
    () => (open ? chatMessages.slice(-MAX_VISIBLE_CHRONICLE_ROWS) : []),
    [open, chatMessages]
  );

  useEffect(() => {
    if (open) {
      feedEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [open, tab, visibleLogs.length, visibleChats.length]);

  if (!open) return null;

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    soundEngine.playUiTap();
    onSendChat(trimmed);
    setDraft('');
  };

  return (
    <aside
      className="wc-side-drawer wc-hud-interactive"
      aria-label={t.chronicle.drawerTitle}
    >
      <div className="wc-drawer-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <Feather size={16} color="var(--wc-gold)" />
          <span className="wc-serif" style={{ fontSize: 13.5, fontWeight: 700 }}>
            {t.chronicle.drawerTitle}
          </span>
        </div>

        <button
          type="button"
          className="wc-pill-btn"
          style={{ width: 28, height: 28, padding: 0 }}
          onClick={() => {
            soundEngine.playUiTap();
            onClose();
          }}
          aria-label={t.common.close}
        >
          <X size={14} />
        </button>
      </div>

      <div style={{ padding: '8px 12px 0' }}>
        <div className="wc-segmented" style={{ width: '100%' }}>
          <button
            type="button"
            className={`wc-segment-item ${tab === 'log' ? 'is-selected' : ''}`}
            style={{ flex: 1 }}
            onClick={() => {
              soundEngine.playUiTap();
              setTab('log');
            }}
          >
            <Feather size={12} />
            {t.chronicle.ravenLogTab}
          </button>
          <button
            type="button"
            className={`wc-segment-item ${tab === 'chat' ? 'is-selected' : ''}`}
            style={{ flex: 1 }}
            onClick={() => {
              soundEngine.playUiTap();
              setTab('chat');
            }}
          >
            <MessageSquare size={12} />
            {t.chronicle.councilChatTab} ({chatMessages.length})
          </button>
        </div>
      </div>

      <div className="wc-drawer-body" style={{ gap: 6 }}>
        {tab === 'log' ? (
          visibleLogs.length === 0 ? (
            <div
              style={{
                padding: '24px 10px',
                textAlign: 'center',
                fontSize: 11.5,
                color: 'var(--wc-text-tertiary)',
              }}
            >
              {t.chronicle.emptyLog}
            </div>
          ) : (
            visibleLogs.map((entry) => (
              <div
                key={entry.id}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 7,
                  padding: '6px 8px',
                  borderRadius: 10,
                  background: 'var(--wc-surface)',
                  fontSize: 11.5,
                  lineHeight: 1.42,
                }}
              >
                {entry.house ? (
                  <HouseSigil
                    house={entry.house}
                    size={18}
                    className="wc-log-sigil"
                  />
                ) : (
                  <span
                    className="wc-tabular"
                    style={{
                      fontSize: 9.5,
                      color: 'var(--wc-gold)',
                      fontWeight: 680,
                      marginTop: 1,
                    }}
                  >
                    #{entry.turnNumber}
                  </span>
                )}
                <div style={{ flex: 1, color: 'var(--wc-text-secondary)' }}>
                  {formatLog(entry)}
                </div>
              </div>
            ))
          )
        ) : visibleChats.length === 0 ? (
          <div
            style={{
              padding: '24px 10px',
              textAlign: 'center',
              fontSize: 11.5,
              color: 'var(--wc-text-tertiary)',
            }}
          >
            {t.chronicle.emptyChat}
          </div>
        ) : (
          visibleChats.map((msg) => (
            <div
              key={msg.id}
              style={{
                padding: '7px 9px',
                borderRadius: 11,
                background: 'var(--wc-surface)',
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {msg.house && <HouseSigil house={msg.house} size={16} />}
                <span style={{ fontSize: 11, fontWeight: 660 }}>
                  {msg.senderName}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--wc-text-secondary)' }}>
                {msg.text}
              </div>
            </div>
          ))
        )}
        <div ref={feedEndRef} />
      </div>

      {tab === 'chat' && (
        <form
          onSubmit={submitChat}
          style={{
            padding: '8px 10px 10px',
            borderTop: '0.5px solid var(--wc-border-subtle)',
            display: 'flex',
            gap: 6,
          }}
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t.chronicle.chatPlaceholder}
            maxLength={240}
            style={{
              flex: 1,
              height: 32,
              padding: '0 10px',
              borderRadius: 9,
              border: '0.5px solid var(--wc-border)',
              background: 'var(--wc-surface)',
              color: 'var(--wc-text)',
              fontSize: 12,
              outline: 'none',
            }}
          />
          <button
            type="button"
            className="wc-primary-btn"
            style={{ height: 32, padding: '0 11px' }}
            disabled={!draft.trim()}
            onClick={submitChat}
            aria-label={t.chronicle.sendChatBtn}
          >
            <Send size={13} />
          </button>
        </form>
      )}
    </aside>
  );
});
