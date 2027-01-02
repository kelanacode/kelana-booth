import { useState, type ReactNode } from 'react';
import { activateEvent, messageOf, type PosEvent } from './lib/data';
import { Problem } from './ui';

/** Shown to an admin who picks an event that is not running: selling needs it active. */
export const ActivateEvent = ({ event, running, eventSelect, onDone }: { event: PosEvent; running: PosEvent[]; eventSelect: ReactNode; onDone: () => Promise<void> }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = async (stop: PosEvent[]) => {
    setBusy(true);
    setError('');
    try {
      await activateEvent(event.id, stop.map((e) => e.id));
    } catch (e) {
      setError(messageOf(e));
    }
    await onDone();
    setBusy(false);
  };
  const names = running.map((e) => e.name).join(', ');
  return (
    <div className="card narrow">
      <h1>{event.name} belum aktif</h1>
      <p>Aktifkan dulu supaya kasir bisa berjualan dan booth mencatat sesi ke event ini.</p>
      {running.length > 0 && <p className="note">Sedang aktif: {names}. Kalau ada lebih dari satu event aktif, tiap booth harus memilih event-nya di Booth Setup.</p>}
      <Problem>{error}</Problem>
      {running.length > 0 && <button className="btn primary tall" disabled={busy} onClick={() => void start(running)}>Pindah ke event ini</button>}
      {running.length > 0 && <small className="muted">{names} akan dimatikan. Datanya tetap ada.</small>}
      <button className={running.length ? 'btn soft' : 'btn primary tall'} disabled={busy} onClick={() => void start([])}>{running.length ? 'Jalankan bersamaan' : 'Aktifkan event ini'}</button>
      <div className="field">Pilih event lain{eventSelect}</div>
    </div>
  );
};
