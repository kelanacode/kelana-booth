import React, { useEffect, useRef, useState } from 'react';
import { IconX } from './AdminIcons';

interface ModalProps {
  open: boolean;
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: string;
}

/** As long as pb-modal-out in kelana-admin.css. */
const LEAVE_MS = 150;

export const Modal: React.FC<ModalProps> = ({ open, title, onClose, children, width }) => {
  // What was last shown stays on screen, untouchable, while it fades away.
  const [present, setPresent] = useState(open);
  const shown = useRef({ title, children, width });
  const box = useRef<HTMLDivElement>(null);
  if (open) shown.current = { title, children, width };
  useEffect(() => {
    if (box.current) box.current.inert = !open;
    if (open) {
      setPresent(true);
      return;
    }
    const timer = window.setTimeout(() => setPresent(false), LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open && !present) return null;
  const view = shown.current;

  return (
    <div
      ref={box}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-pbx-ui-ink/60 p-4 ${open ? 'pb-modal-in' : 'pb-modal-out'}`}
      onMouseDown={open ? onClose : undefined}
    >
      <div
        className="max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-pbx-ui-line bg-pbx-ui-panel shadow-[0_24px_60px_rgba(38,50,61,0.16)]"
        style={{ maxWidth: view.width ?? '640px' }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {view.title && (
          <div className="flex items-center justify-between gap-3 border-b border-pbx-ui-line px-5 py-3.5">
            <h3 className="font-semibold text-pbx-ui-ink">{view.title}</h3>
            <button
              className="rounded-lg p-1.5 text-pbx-ui-ink-soft transition hover:bg-pbx-ui-fill hover:text-pbx-ui-ink"
              onClick={onClose}
              aria-label="Close"
            >
              <IconX />
            </button>
          </div>
        )}
        <div className="p-5">{view.children}</div>
      </div>
    </div>
  );
};

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  busy = false,
  danger = false,
  onConfirm,
  onCancel,
}) => (
  <Modal open={open} title={title} onClose={onCancel} width="440px">
    <p className="text-sm leading-relaxed text-pbx-ui-ink-soft">{message}</p>
    <div className="mt-6 flex justify-end gap-3">
      <button
        className="rounded-xl bg-pbx-ui-fill px-5 py-2 text-sm font-medium text-pbx-ui-ink transition hover:bg-pbx-ui-fill-strong"
        onClick={onCancel}
        disabled={busy}
      >
        {cancelLabel}
      </button>
      <button
        className={`rounded-xl px-5 py-2 text-sm font-semibold transition disabled:opacity-60 ${
          danger
            ? 'bg-pbx-ui-danger text-white hover:brightness-90'
            : 'bg-pbx-ui-hi text-pbx-ui-hi-fg hover:bg-pbx-ui-hi-strong'
        }`}
        onClick={onConfirm}
        disabled={busy}
      >
        {busy ? 'Working…' : confirmLabel}
      </button>
    </div>
  </Modal>
);