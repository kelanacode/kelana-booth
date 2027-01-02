import { useCallback, useEffect, useState } from 'react';
import { addBooth, loadBooths, removeBooth, startAtBooth, type Booth, type CallEnd } from './lib/booths';
import { messageOf } from './lib/data';
import { voucherCode } from './lib/format';
import { Dialog, Problem } from './ui';

const useBooths = (eventId: string) => {
  const [booths, setBooths] = useState<Booth[] | null>(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      setBooths(await loadBooths(eventId));
      setError('');
    } catch (e) {
      setError(messageOf(e));
    }
  }, [eventId]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => document.visibilityState === 'visible' && void refresh(), 3_000);
    return () => clearInterval(timer);
  }, [refresh]);
  return { booths, error, refresh };
};

const STATE: Record<Booth['state'], string> = { ready: 'Siap', busy: 'Sedang dipakai', offline: 'Tidak tersambung', unpaired: 'Menunggu kode dimasukkan' };
const ENDS: Record<string, string> = {
  missed: 'Booth tidak menjawab. Voucher belum terpakai, jadi bisa dicoba lagi atau scan di booth.',
  unsure: 'Hasilnya belum diketahui karena koneksi. Lihat layar booth, lalu cek lagi vouchernya sebelum mencoba ulang.',
  used: 'Voucher ini baru saja dipakai di booth lain.',
};

/** Under a valid voucher: one button for each booth of the event. */
export const StartAtBooth = ({ eventId, code, admin, onStarted, onSetup }: { eventId: string; code: string; admin: boolean; onStarted: (booth: string) => void; onSetup: () => void }) => {
  const { booths, error } = useBooths(eventId);
  const [calling, setCalling] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const here = booths?.filter((b) => b.here && b.state !== 'unpaired') ?? [];
  // Admins are told when a booth is on, but set to another event.
  const elsewhere = booths?.find((b) => !b.here && (b.state === 'ready' || b.state === 'busy'));
  const start = async (booth: Booth) => {
    setCalling(booth.id);
    setProblem('');
    try {
      const end: CallEnd = await startAtBooth(booth.id, eventId, code);
      if (end.state === 'started') return onStarted(booth.name);
      setProblem(end.state === 'refused' ? ENDS[end.reason] ?? 'Booth menolak voucher ini. Cek lagi vouchernya.' : ENDS[end.state]);
    } catch (e) {
      setProblem(messageOf(e));
    }
    setCalling(null);
  };
  if (!booths) return error ? <div className="scan-start"><Problem>{error}</Problem></div> : null;
  return (
    <div className="scan-start">
      <Problem>{problem}</Problem>
      {here.map((b) => (
        <button key={b.id} className="btn primary tall" disabled={Boolean(calling) || b.state !== 'ready'} onClick={() => void start(b)}>
          {calling === b.id ? `Menghubungi ${b.name}…` : `Mulai di ${b.name}`}
          {calling !== b.id && b.state !== 'ready' && <small>{STATE[b.state]}</small>}
        </button>
      ))}
      {!here.length && (
        <p className="muted">
          {elsewhere ? `${elsewhere.name} ${elsewhere.event ? `sedang memakai event ${elsewhere.event}` : 'belum memilih event'}. Ganti di Booth Setup → Event.` : 'Belum ada booth tersambung ke event ini.'} Tamu tetap bisa scan voucher di booth. {admin && <button className="inline" onClick={onSetup}>Atur booth</button>}
        </p>
      )}
    </div>
  );
};

export const BoothsDialog = ({ eventId, onClose }: { eventId: string; onClose: () => void }) => {
  const { booths, error, refresh } = useBooths(eventId);
  const [name, setName] = useState('');
  const [code, setCode] = useState<{ name: string; code: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await work();
      await refresh();
    } catch (e) {
      setProblem(messageOf(e));
    }
    setBusy(false);
  };
  const waiting = code && booths?.some((b) => b.name === code.name && b.state === 'unpaired');
  return (
    <Dialog title="Atur booth" onClose={onClose}>
      <div className="stack">
        {booths?.length ? (
          <ul className="plain booth-list">
            {booths.map((b) => (
              <li key={b.id}>
                <span><b>{b.name}</b><small className="muted">{STATE[b.state]}{b.event && ` · ${b.event}`}</small></span>
                <button className="btn soft" disabled={busy} onClick={() => (removing === b.id ? void run(() => removeBooth(b.id).then(() => setRemoving(null))) : setRemoving(b.id))}>{removing === b.id ? 'Yakin hapus?' : 'Hapus'}</button>
              </li>
            ))}
          </ul>
        ) : booths && <p className="muted">Belum ada booth.</p>}
        {code && waiting ? (
          <div className="booth-code"><small>Kode untuk {code.name}</small><b>{voucherCode(code.code)}</b><p>Di PC booth, buka Booth Setup → Remote, lalu masukkan kode ini. Berlaku 15 menit.</p></div>
        ) : (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); const wanted = name.trim(); void run(async () => { setCode({ name: wanted, code: await addBooth(wanted) }); setName(''); }); }}>
            {code && booths && <p className="note" role="status">{code.name} {booths.some((b) => b.name === code.name) ? 'sudah tersambung.' : 'dihapus.'}</p>}
            <label className="field">Nama booth baru<input value={name} maxLength={40} placeholder="Booth 1" onChange={(e) => setName(e.target.value)} /></label>
            <button className="btn primary tall" disabled={busy || !name.trim() || booths?.some((b) => b.name === name.trim())}>Buat kode</button>
          </form>
        )}
        <Problem>{problem || error}</Problem>
      </div>
    </Dialog>
  );
};
