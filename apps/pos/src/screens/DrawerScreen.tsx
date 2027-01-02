import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { closeDrawer, loadDrawer, loadSales, messageOf, METHOD_LABEL, setFloat, type Drawer, type PosEvent, type Sale } from '../lib/data';
import { clock, dayAndClock, rupiah, voucherCode } from '../lib/format';
import { itemRows, itemsLine } from '../lib/items';
import { sendVouchers, voucherTitle } from '../lib/voucher';
import { Receipt, useQrs } from '../Receipt';
import { AmountInput, Dialog, Problem } from '../ui';

const startOfToday = () => new Date(new Date().setHours(0, 0, 0, 0));

/** The cash drawer and today's sales, for reprints. Totals and exports are in the booth admin, under Laporan. */
export const DrawerScreen = ({ event, eventSelect, admin }: { event?: PosEvent; eventSelect: ReactNode; admin: boolean }) => {
  const [data, setData] = useState<{ event: string; sales: Sale[]; drawer: Drawer } | null>(null);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<'close' | 'float' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const eventId = event?.id;
  const wanted = useRef(eventId);
  wanted.current = eventId;

  const refresh = useCallback(async () => {
    if (!eventId) return;
    try {
      const [sales, drawer] = await Promise.all([loadSales(eventId, startOfToday()), loadDrawer(eventId)]);
      // A slow answer for the previous event must not replace the current one.
      if (wanted.current !== eventId) return;
      setData({ event: eventId, sales, drawer });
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
  const loaded = data?.event === event.id ? data : null;
  const open = loaded?.sales.find((x) => x.id === openId);
  const money = (n?: number) => (loaded ? rupiah(n ?? 0) : '…');
  const closeDialog = () => setDialog(null);
  const changed = () => {
    setDialog(null);
    void refresh();
  };

  return (
    <div className="recap">
      <section className="recap-side">
        <div className="narrow-only">{eventSelect}</div>
        <h1>Uang di laci, {event.name}</h1>
        <p className="omzet">{money(loaded?.drawer.expected)}</p>
        <div className="stat"><span>Modal awal</span><b>{money(loaded?.drawer.float)}</b></div>
        <div className="stat"><span>Penjualan tunai<small>sejak tutup kasir terakhir</small></span><b>{money(loaded?.drawer.cash)}</b></div>
        {loaded?.drawer.cash === 0 ? (
          <button className="btn white" onClick={() => setDialog('float')}>Atur modal awal</button>
        ) : (
          <button className="btn white" disabled={!loaded} onClick={() => setDialog('close')}>Tutup kasir</button>
        )}
        {admin && <a className="btn olive" href="https://booth.ruangkelana.com/admin/laporan" target="_blank" rel="noreferrer">Buka Laporan di admin</a>}
      </section>
      <section className="recap-main">
        <Problem>{error}</Problem>
        <h2>Transaksi hari ini</h2>
        {loaded?.sales.length ? (
          <ul className="sales">
            {loaded.sales.map((x) => (
              <li key={x.id}>
                <button className={x.voided_at ? 'void' : ''} onClick={() => setOpenId(x.id)}>
                  <span className="when">{clock(x.created_at)}</span>
                  <span className="what">{itemsLine(x.pos_sale_items)}<small>{x.voided_at ? 'Dibatalkan' : `${METHOD_LABEL[x.method]} · ${x.cashier_name}`}</small></span>
                  <b>{rupiah(x.total)}</b>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{loaded ? 'Belum ada transaksi hari ini.' : 'Memuat…'}</p>
        )}
      </section>
      {dialog === 'float' && <FloatDialog event={event} current={loaded?.drawer.float ?? 0} onClose={closeDialog} onDone={changed} />}
      {dialog === 'close' && loaded && <CloseDialog event={event} drawer={loaded.drawer} onClose={closeDialog} onDone={changed} />}
      {open && <SaleDialog key={open.id} sale={open} eventName={event.name} onClose={() => setOpenId(null)} />}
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

const CloseDialog = ({ event, drawer, onClose, onDone }: { event: PosEvent; drawer: Drawer; onClose: () => void; onDone: () => void }) => {
  const [counted, setCounted] = useState<number | null>(null);
  const [next, setNext] = useState<number | null>(drawer.float);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const diff = (counted ?? 0) - drawer.expected;
  const tooMuch = counted !== null && (next ?? 0) > counted;
  return (
    <Dialog title="Tutup kasir" closeLabel="Batal" subtitle={event.name} onClose={onClose}>
      <div className="row-between"><span>Seharusnya ada di laci</span><b>{rupiah(drawer.expected)}</b></div>
      <AmountInput big label="Uang yang dihitung (Rp)" value={counted} onChange={setCounted} />
      {counted !== null && (
        <div className={`change ${diff < 0 ? 'short' : ''}`}><b>{diff === 0 ? 'Pas' : diff < 0 ? 'Kurang' : 'Lebih'}</b><strong>{rupiah(Math.abs(diff))}</strong></div>
      )}
      <AmountInput label="Ditinggal di laci untuk modal berikutnya (Rp)" value={next} onChange={setNext} />
      {counted !== null && !tooMuch && <p className="muted">Uang yang disetor: <b>{rupiah(counted - (next ?? 0))}</b></p>}
      <label className="field">Catatan (boleh kosong)<input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></label>
      <Problem>{tooMuch ? 'Modal berikutnya lebih besar dari uang yang dihitung.' : error}</Problem>
      <button
        className="btn primary tall"
        disabled={busy || counted === null || tooMuch}
        onClick={() => {
          setBusy(true);
          closeDrawer(event.id, counted ?? 0, next ?? 0, note).then(onDone, (e) => {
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
      <ul className="plain">
        {itemRows(sale.pos_sale_items, sale.vouchers).map((i, n) => (
          <li key={n} className={i.addon ? 'sub' : ''}><span>{i.text}</span><b>{rupiah(i.total)}</b></li>
        ))}
      </ul>
      {sale.vouchers.length > 0 && (
        <ul className="plain">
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
