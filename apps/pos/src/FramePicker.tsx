import { useEffect, useState } from 'react';
import { messageOf, PosError } from './lib/data';
import { loadFrames, pickFrame, type GuestOrder, type OrderVoucher, type PickFrame } from './lib/preorder';
import { Dialog, Problem } from './ui';

const BUCKET = '/storage/v1/object/public/frame-templates/';
/** The gallery serves small copies; the originals are several MB each. */
const small = (url: string) => (url.includes(BUCKET) ? `https://gallery.ruangkelana.com/frame/${url.split(BUCKET)[1]}` : url);
export const FramePreview = ({ frame }: { frame: PickFrame }) => (
  <img src={small(frame.preview_url)} onError={(e) => { if (e.currentTarget.src !== frame.preview_url) e.currentTarget.src = frame.preview_url; }} alt="" loading="lazy" />
);

/** The guest's frame for each voucher that still has to be used. */
export const FramePicker = ({ order, label, onPicked, onStale }: { order: GuestOrder; label: (index: number) => string; onPicked: (order: GuestOrder) => void; onStale: () => void }) => {
  const [frames, setFrames] = useState<PickFrame[] | null>(null);
  const [open, setOpen] = useState<OrderVoucher | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    loadFrames(order.id).then((list) => alive && setFrames(list ?? []), (e) => alive && setError(messageOf(e)));
    return () => {
      alive = false;
    };
  }, [order.id]);

  const usable = order.vouchers.map((v, i) => ({ v, title: label(i) })).filter(({ v }) => !v.redeemed_at && !v.revoked_at);
  if (!usable.length || frames?.length === 0) return null;
  const left = usable.filter(({ v }) => !v.frame_id).length;
  const choose = async (frame: PickFrame) => {
    if (!open || busy) return;
    setBusy(frame.id);
    setError('');
    try {
      const next = await pickFrame(order.id, open.code, frame.id);
      if (next) onPicked(next);
      setOpen(null);
    } catch (e) {
      setError(messageOf(e));
      if (e instanceof PosError && !e.offline) onStale();
    } finally {
      setBusy('');
    }
  };
  return (
    <section className={`card frame-card ${left ? 'todo' : ''}`}>
      <h2>{left ? 'Pilih frame fotomu' : 'Frame fotomu'}</h2>
      <p className="muted">{left ? 'Pilih sekarang supaya di booth tinggal foto.' : 'Booth langsung memakai frame ini.'} Bisa diganti sampai vouchernya di-scan.</p>
      {usable.map(({ v, title }) => {
        const frame = frames?.find((f) => f.id === v.frame_id);
        return (
          <button type="button" key={v.code} className="frame-row" disabled={!frames} onClick={() => { setError(''); setOpen(v); }}>
            <span className="frame-thumb">{frame ? <FramePreview frame={frame} /> : '?'}</span>
            <span className="grow"><small>{title}</small><b>{frame?.name ?? 'Belum dipilih'}</b></span>
            <em>{frame ? 'Ganti' : 'Pilih'}</em>
          </button>
        );
      })}
      {!open && <Problem>{error}</Problem>}
      {open && frames && (
        <Dialog title="Pilih frame" subtitle={usable.length > 1 ? usable.find(({ v }) => v.code === open.code)?.title : order.event} closeLabel="Batal" onClose={() => setOpen(null)}>
          <Problem>{error}</Problem>
          <div className="frame-grid">
            {frames.map((f) => (
              <button type="button" key={f.id} aria-pressed={open.frame_id === f.id} disabled={Boolean(busy)} onClick={() => void choose(f)}>
                <span className="frame-thumb"><FramePreview frame={f} /></span>
                <b>{busy === f.id ? 'Menyimpan…' : f.name}</b>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </section>
  );
};
