import React, { useEffect, useRef, useState } from 'react';
import type { BoothCopywriting, BoothTheme } from '@photo-booth/types';
import { withAlpha } from '../../lib/appearance';
import { isValidEmail, sendResultEmail } from '../../lib/resultEmail';

/** On-screen keys: the booth is a touch screen with no keyboard. */
const KEY_ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm._-'];
const DOMAINS = ['@gmail.com', '@yahoo.com', '@icloud.com', '.com', '.co.id'];

type Status = 'idle' | 'sending' | 'sent' | 'invalid' | 'error' | 'limit';

export interface EmailResultModalProps {
  copy: BoothCopywriting;
  theme: BoothTheme;
  token: string;
  onClose: () => void;
}

/** Dialog on the result screen: the guest types an email and gets their gallery link there. */
export const EmailResultModal: React.FC<EmailResultModalProps> = ({ copy, theme, token, onClose }) => {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [sentTo, setSentTo] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    inputRef.current?.focus();
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const busy = status === 'sending';
  const edit = (next: string) => {
    if (busy) return;
    setEmail(next.replace(/\s+/g, '').slice(0, 254));
    if (status !== 'idle') setStatus('idle');
  };
  const type = (text: string) => {
    // A domain chip replaces whatever was typed after the @.
    if (text.startsWith('@') && email.includes('@')) edit(email.slice(0, email.indexOf('@')) + text);
    else if (text === '@' && email.includes('@')) return;
    else edit(email + text);
  };

  const submit = async () => {
    if (busy) return;
    const value = email.trim();
    if (!isValidEmail(value)) {
      setStatus('invalid');
      return;
    }
    setStatus('sending');
    const outcome = await sendResultEmail(token, value);
    if (!mounted.current) return;
    if (outcome === 'sent') {
      setSentTo(value);
      setEmail('');
      setStatus('sent');
    } else {
      setStatus(outcome === 'bad_email' ? 'invalid' : outcome === 'limit' ? 'limit' : 'error');
    }
  };

  const message =
    status === 'sent'
      ? { text: copy.resultsEmailSent.replace('{email}', sentTo), color: '#1f7a3b' }
      : status === 'invalid'
        ? { text: copy.resultsEmailInvalid, color: '#a12a2a' }
        : status === 'error'
          ? { text: copy.resultsEmailError, color: '#a12a2a' }
          : status === 'limit'
            ? { text: copy.resultsEmailLimit, color: '#a12a2a' }
            : { text: copy.resultsEmailHint, color: withAlpha(theme.deep, 0.7) };

  const keyClass =
    'grid h-[clamp(2.4rem,6.2dvh,4rem)] place-items-center rounded-[10px] border-2 bg-white font-black transition-transform active:translate-y-[2px] disabled:opacity-40 text-[clamp(0.9rem,2.4dvh,1.5rem)]';
  const keyStyle: React.CSSProperties = { borderColor: withAlpha(theme.deep, 0.25), color: theme.deep, boxShadow: `0 2px 0 ${withAlpha(theme.deep, 0.25)}` };

  return (
    <div
      className="print-no-show fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: withAlpha(theme.deep, 0.9) }}
      onClick={onClose}
    >
      <div
        className="flex w-[min(96vw,60rem)] flex-col gap-[clamp(0.5rem,1.6dvh,1rem)] rounded-[18px] border-[4px] p-[clamp(0.9rem,2.4dvh,1.6rem)]"
        style={{ borderColor: theme.primary, backgroundColor: '#f6f4ef' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2
          className="text-center text-[clamp(0.9rem,2.6dvh,1.7rem)] font-black uppercase tracking-[0.12em]"
          style={{ color: theme.deep }}
        >
          {copy.resultsEmailTitle}
        </h2>

        <div className="flex gap-2">
          <input
            ref={inputRef}
            value={email}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void submit()}
            // No system keyboard on touch: the on-screen one below is used. A real keyboard still types.
            inputMode="none"
            type="email"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="nama@email.com"
            className="min-w-0 flex-1 rounded-[12px] border-[3px] bg-white px-4 py-[clamp(0.5rem,1.6dvh,1rem)] font-bold outline-none text-[clamp(1rem,3dvh,2rem)]"
            style={{ borderColor: status === 'invalid' ? '#d64545' : theme.deep, color: theme.deep }}
          />
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy || email.length === 0}
            data-remote="email-send"
            data-remote-label="Kirim email"
            data-remote-kind="primary"
            className="shrink-0 rounded-[12px] border-[3px] px-[clamp(1rem,3vw,2.2rem)] font-black uppercase tracking-[0.1em] disabled:opacity-50 text-[clamp(0.85rem,2.2dvh,1.4rem)]"
            style={{ borderColor: theme.deep, backgroundColor: theme.action, color: theme.actionForeground }}
          >
            {busy ? copy.resultsEmailSending : copy.resultsEmailSend}
          </button>
        </div>

        <p className="min-h-[1.4em] text-center font-bold text-[clamp(0.75rem,2dvh,1.15rem)]" style={{ color: message.color }}>
          {message.text}
        </p>

        <div className="flex flex-wrap justify-center gap-2">
          {DOMAINS.map((domain) => (
            <button
              key={domain}
              type="button"
              disabled={busy}
              onClick={() => type(domain)}
              className="rounded-full border-2 bg-white px-[clamp(0.7rem,1.6vw,1.2rem)] py-[clamp(0.35rem,1.1dvh,0.7rem)] font-black disabled:opacity-40 text-[clamp(0.8rem,2dvh,1.2rem)]"
              style={{ borderColor: theme.primary, color: theme.deep }}
            >
              {domain}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-[clamp(0.3rem,0.9dvh,0.55rem)]">
          {KEY_ROWS.map((row) => (
            <div key={row} className="grid gap-[clamp(0.3rem,0.6vw,0.55rem)]" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
              {row.split('').map((key) => (
                <button key={key} type="button" disabled={busy} onClick={() => type(key)} className={keyClass} style={keyStyle}>
                  {key}
                </button>
              ))}
            </div>
          ))}
          <div className="grid grid-cols-[1fr_1fr_2fr] gap-[clamp(0.3rem,0.6vw,0.55rem)]">
            <button type="button" disabled={busy} onClick={() => type('@')} className={keyClass} style={keyStyle}>
              @
            </button>
            <button type="button" disabled={busy} onClick={() => edit('')} className={keyClass} style={keyStyle} aria-label="Hapus semua">
              ✕
            </button>
            <button type="button" disabled={busy} onClick={() => edit(email.slice(0, -1))} className={keyClass} style={keyStyle} aria-label="Hapus">
              ⌫
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          data-remote="email-close"
          data-remote-label="Tutup email"
          data-remote-kind="secondary"
          className="self-center rounded-full px-8 py-2.5 text-[clamp(0.7rem,1.8dvh,1.1rem)] font-black uppercase tracking-[0.14em] text-white"
          style={{ backgroundColor: theme.primary, boxShadow: '0 3px 0 rgba(0,0,0,0.15)' }}
        >
          {copy.resultsClose}
        </button>
      </div>
    </div>
  );
};

export default EmailResultModal;
