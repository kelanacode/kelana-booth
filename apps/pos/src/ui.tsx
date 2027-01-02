import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { slidePill } from './lib/pill';
import type { PosEvent } from './lib/data';
import { digits, parseAmount } from './lib/format';

export const EventSelect = ({ events, value, onChange, mark }: { events: PosEvent[]; value: string; /** Say which events are not running. */ mark?: boolean; onChange: (id: string) => void }) => (
  <select aria-label="Event" className="event-select" value={value} onChange={(e) => onChange(e.target.value)}>
    {!value && <option value="">{events.length ? 'Pilih event' : 'Tidak ada event aktif'}</option>}
    {events.map((e) => (
      <option key={e.id} value={e.id}>{e.name}{mark && !e.is_active ? ' (belum aktif)' : ''}</option>
    ))}
  </select>
);

/** Put the returned ref on the menu, and <Pill /> inside its active button. */
export const usePill = <E extends HTMLElement>() => {
  const box = useRef<E>(null);
  const last = useRef<Element | null>(null);
  // After every render: the menu may appear later than this hook.
  useLayoutEffect(() => {
    last.current = slidePill(box.current, last.current);
  });
  return box;
};
export const Pill = () => <i className="pill" aria-hidden="true" />;

export const Segmented = <T extends string>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) => {
  const box = usePill<HTMLDivElement>();
  return (
  <div ref={box} className="segmented pill-nav" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
    {options.map(([id, label]) => (
      <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{value === id && <Pill />}{label}</button>
    ))}
  </div>
  );
};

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
  const [leaving, setLeaving] = useState(false);
  const latest = useRef(onClose);
  latest.current = onClose;
  const close = () => setLeaving(true);
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => {
      latest.current();
      // Still here if the owner refused to close: show it again.
      setLeaving(false);
    }, 140);
    return () => window.clearTimeout(timer);
  }, [leaving]);
  return (
    <dialog
      ref={ref}
      className={leaving ? 'leaving' : undefined}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onMouseDown={(e) => e.target === ref.current && close()}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="btn small soft" onClick={close}>{closeLabel}</button>
        </div>
        {children}
      </div>
    </dialog>
  );
};

export const Problem = ({ children }: { children: ReactNode }) => (children ? <p className="problem" role="alert">{children}</p> : null);
