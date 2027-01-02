import { useEffect, useRef, type ReactNode } from 'react';
import type { PosEvent } from './lib/data';
import { digits, parseAmount } from './lib/format';

export const EventSelect = ({ events, value, onChange }: { events: PosEvent[]; value: string; onChange: (id: string) => void }) => (
  <select aria-label="Event" className="event-select" value={value} onChange={(e) => onChange(e.target.value)}>
    {!value && <option value="">{events.length ? 'Pilih event' : 'Tidak ada event aktif'}</option>}
    {events.map((e) => (
      <option key={e.id} value={e.id}>{e.name}</option>
    ))}
  </select>
);

export const Segmented = <T extends string>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) => (
  <div className="segmented" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
    {options.map(([id, label]) => (
      <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{label}</button>
    ))}
  </div>
);

export const AmountInput = ({ label, value, onChange, big }: { label: string; value: number | null; onChange: (n: number | null) => void; big?: boolean }) => (
  <label className="field">
    {label}
    <input
      className={big ? 'big' : ''}
      inputMode="numeric"
      autoComplete="off"
      value={value === null ? '' : digits(value)}
      onChange={(e) => onChange(/\d/.test(e.target.value) ? parseAmount(e.target.value) : null)}
    />
  </label>
);

/** A real <dialog>, so focus stays inside and Escape closes it. */
export const Dialog = ({ title, subtitle, closeLabel = 'Tutup', onClose, children }: { title: string; subtitle?: string; closeLabel?: string; onClose: () => void; children: ReactNode }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="btn small soft" onClick={onClose}>{closeLabel}</button>
        </div>
        {children}
      </div>
    </dialog>
  );
};

export const Problem = ({ children }: { children: ReactNode }) => (children ? <p className="problem" role="alert">{children}</p> : null);
