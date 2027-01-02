import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { closeDrawer, loadDrawer, loadLastSale, messageOf, METHOD_LABEL, setFloat, type Closing, type Drawer, type PosEvent, type Sale } from '../lib/data';
import { clock, dayAndClock, rupiah, voucherCode } from '../lib/format';
import { itemRows } from '../lib/items';
import { sendVouchers, voucherTitle } from '../lib/voucher';
import { Receipt, useQrs } from '../Receipt';
import { AmountInput, Dialog, Problem } from '../ui';

/**
 * The cash drawer. A cashier counts it before learning what should be in it, so
 * a shortage cannot be typed away; only an admin sees the amounts up front.
 * Sales and totals are in the booth admin, under Laporan.
 */
export const DrawerScreen = ({ event, eventSelect, admin }: { event?: PosEvent; eventSelect: ReactNode; admin: boolean }) => {
  const [data, setData] = useState<{ event: string; drawer: Drawer } | null>(null);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<'close' | 'float' | null>(null);
  const [last, setLast] = useState<Sale | null>(null);
  const [finding, setFinding] = useState(false);
  const eventId = event?.id;
  const wanted = useRef(eventId);
  wanted.current = eventId;

  const refresh = useCallback(async () => {
    if (!eventId) return;
    try {
      const drawer = await loadDrawer(eventId);
      // A slow answer for the previous event must not replace the current one.
      if (wanted.current !== eventId) return;
      setData({ event: eventId, drawer });
      setError('');
    } catch (e) {
      setError(messageOf(e));
    }
  }, [eventId]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => document.visibilityState === 'visible' && void refresh(), 20_000);
    return () => clearInterval(timer);
  }, [refresh]);

  if (!event) {
    return <div className="splash"><div className="card narrow"><h1>Pilih event</h1><p>Uang di laci dihitung terpisah untuk tiap event.</p>{eventSelect}</div></div>;
  }
  const drawer = data?.event === event.id ? data.drawer : null;
  const money = (n?: number) => (drawer ? rupiah(n ?? 0) : '…');
  const changed = () => {
    setDialog(null);
    void refresh();
  };
  const reprint = async () => {
    setFinding(true);
    setError('');
    try {
      const sale = await loadLastSale(event.id);
      if (wanted.current !== event.id) return;
      if (sale) setLast(sale);
      else setError('Belum ada transaksi di event ini.');
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setFinding(false);
    }
  };

  return (
    <div className="settings">
      <div className="narrow-only drawer-event">{eventSelect}</div>
      <Problem>{error}</Problem>
      <section className="card">
        <div><h1>Uang di laci</h1><p className="muted">{event.name}</p></div>
        {admin ? (
          <ul className="plain amounts">
            <li><span>Seharusnya ada</span><b>{money(drawer?.expected)}</b></li>
            <li><span>Modal awal</span><b>{money(drawer?.float)}</b></li>
            <li><span>Penjualan tunai sejak tutup kasir terakhir</span><b>{money(drawer?.cash)}</b></li>
          </ul>
        ) : (
          <p>{drawer?.cash === 0 ? 'Isi modal awal sebelum mulai jualan.' : 'Selesai jualan? Hitung uang di laci, lalu tutup kasir.'}</p>
        )}
        {drawer?.cash === 0 ? (
          <button className="btn primary tall" onClick={() => setDialog('float')}>Atur modal awal</button>
        ) : (
          <button className="btn primary tall" disabled={!drawer} onClick={() => setDialog('close')}>Tutup kasir</button>
        )}
      </section>
      <section className="card">
        <div><h2>Voucher hilang atau struk macet?</h2><p className="muted">Hanya transaksi terakhir. Untuk yang lebih lama, minta admin membuka Laporan.</p></div>
        <button className="btn soft" disabled={finding} onClick={() => void reprint()}>{finding ? 'Mencari…' : 'Cetak ulang transaksi terakhir'}</button>
      </section>
      {admin && <a className="btn white" href="https://booth.ruangkelana.com/admin/laporan" target="_blank" rel="noreferrer">Buka Laporan di admin</a>}
      {dialog === 'float' && <FloatDialog event={event} current={drawer?.float ?? 0} onClose={() => setDialog(null)} onDone={changed} />}
      {dialog === 'close' && drawer && <CloseDialog event={event} drawer={drawer} blind={!admin} onClose={() => setDialog(null)} onDone={changed} />}
      {last && <SaleDialog key={last.id} sale={last} eventName={event.name} onClose={() => setLast(null)} />}
    </div>
  );
};

const FloatDialog = ({ event, current, onClose, onDone }: { event: PosEvent; current: number; onClose: () => void; onDone: () => void }) => {
  const [amount, setAmount] = useState<number | null>(current || null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialog title="Modal awal" closeLabel="Batal" subtitle={event.name} onClose={onClose}>
      <p className="muted">Uang kembalian yang sudah ada di laci sebelum mulai jualan.</p>
      <AmountInput big label="Modal di laci (Rp)" value={amount} onChange={setAmount} />
      <Problem>{error}</Problem>
      <button
        className="btn primary tall"
        disabled={busy || amount === null}
        onClick={() => {
          setBusy(true);
          setFloat(event.id, amount ?? 0).then(onDone, (e) => {
            setError(messageOf(e));
            setBusy(false);
          });
        }}
      >
        Simpan
      </button>
    </Dialog>
  );
};

const Difference = ({ amount }: { amount: number }) => (
  <div className={`change ${amount < 0 ? 'short' : ''}`}><b>{amount === 0 ? 'Pas' : amount < 0 ? 'Kurang' : 'Lebih'}</b><strong>{rupiah(Math.abs(amount))}</strong></div>
);

const CloseDialog = ({ event, drawer, blind, onClose, onDone }: { event: PosEvent; drawer: Drawer; /** Do not tell what should be there until it is counted and saved. */ blind: boolean; onClose: () => void; onDone: () => void }) => {
  const [counted, setCounted] = useState<number | null>(null);
  const [next, setNext] = useState<number | null>(drawer.float);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<Closing | null>(null);
  const tooMuch = counted !== null && (next ?? 0) > counted;
  if (saved) {
    return (
      <Dialog title="Kasir ditutup" subtitle={event.name} onClose={onDone}>
        <ul className="plain amounts">
          <li><span>Uang yang dihitung</span><b>{rupiah(saved.counted)}</b></li>
          <li><span>Seharusnya ada</span><b>{rupiah(saved.expected)}</b></li>
          <li><span>Uang yang disetor</span><b>{rupiah(saved.counted - saved.next_float)}</b></li>
        </ul>
        <Difference amount={saved.counted - saved.expected} />
        <p className="muted">Hasil ini tercatat di Laporan atas nama {saved.cashier_name}.</p>
      </Dialog>
    );
  }
  return (
    <Dialog title="Tutup kasir" closeLabel="Batal" subtitle={event.name} onClose={onClose}>
      {blind ? (
        <p className="note">Hitung semua uang di laci, termasuk modal awal. Setelah disimpan, angkanya tidak bisa diubah.</p>
      ) : (
        <div className="row-between"><span>Seharusnya ada di laci</span><b>{rupiah(drawer.expected)}</b></div>
      )}
      <AmountInput big label="Uang yang dihitung (Rp)" value={counted} onChange={setCounted} />
      {!blind && counted !== null && <Difference amount={counted - drawer.expected} />}
      <AmountInput label="Ditinggal di laci untuk modal berikutnya (Rp)" value={next} onChange={setNext} />
      {counted !== null && !tooMuch && <p className="muted">Uang yang disetor: <b>{rupiah(counted - (next ?? 0))}</b></p>}
      <label className="field">Catatan (boleh kosong)<input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></label>
      <Problem>{tooMuch ? 'Modal berikutnya lebih besar dari uang yang dihitung.' : error}</Problem>
      <button
        className="btn primary tall"
        disabled={busy || counted === null || tooMuch}
        onClick={() => {
          setBusy(true);
          closeDrawer(event.id, counted ?? 0, next ?? 0, note).then(setSaved, (e) => {
            setError(messageOf(e));
            setBusy(false);
          });
        }}
      >
        Tutup kasir
      </button>
    </Dialog>
  );
};

const SaleDialog = ({ sale, eventName, onClose }: { sale: Sale; eventName: string; onClose: () => void }) => {
  const qrs = useQrs(sale);
  const unused = sale.vouchers.filter((v) => !v.redeemed_at && !v.revoked_at).length;
  return (
    <Dialog title={rupiah(sale.total)} subtitle={`${dayAndClock(sale.created_at)} · ${METHOD_LABEL[sale.method]} · ${sale.cashier_name}`} onClose={onClose}>
      {sale.voided_at && <Problem>Dibatalkan oleh {sale.voided_by}: {sale.void_reason}</Problem>}
      <ul className="plain amounts">
        {itemRows(sale.pos_sale_items, sale.vouchers).map((i, n) => (
          <li key={n} className={i.addon ? 'sub' : ''}><span>{i.text}</span><b>{rupiah(i.total)}</b></li>
        ))}
      </ul>
      {sale.vouchers.length > 0 && (
        <ul className="plain amounts">
          {sale.vouchers.map((v, i) => (
            <li key={v.code}><span>{voucherTitle(i, sale.vouchers.length)}<br /><b className="code">{voucherCode(v.code)}</b>{v.extra_prints ? <small> +{v.extra_prints} cetak</small> : null}</span><span>{v.redeemed_at ? `Dipakai ${clock(v.redeemed_at)}` : v.revoked_at ? 'Dibatalkan' : 'Belum dipakai'}</span></li>
          ))}
        </ul>
      )}
      {!sale.voided_at && (
        <div className="two">
          <button className="btn soft" onClick={() => window.print()}>Cetak</button>
          {unused > 0 && <button className="btn soft" onClick={() => void sendVouchers(sale, eventName)}>Kirim WhatsApp</button>}
        </div>
      )}
      <Receipt sale={sale} eventName={eventName} qrs={qrs} />
    </Dialog>
  );
};
