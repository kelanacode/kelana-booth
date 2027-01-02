import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { closeDrawer, loadClosings, loadDrawer, loadSales, messageOf, METHOD_LABEL, setFloat, voidSale, type Drawer, type PosEvent, type Sale } from '../lib/data';
import { clock, dayAndClock, rupiah, voucherCode } from '../lib/format';
import { itemRows } from '../lib/items';
import { itemsText, productLabel, summarize } from '../lib/report';
import { sendVouchers, voucherTitle } from '../lib/voucher';
import { Receipt, useQrs } from '../Receipt';
import { AmountInput, Dialog, Problem, Segmented } from '../ui';

type Period = 'today' | 'all';
const startOf = (period: Period) => (period === 'today' ? new Date(new Date().setHours(0, 0, 0, 0)) : null);

export const RecapScreen = ({ event, eventSelect, admin }: { event?: PosEvent; eventSelect: ReactNode; admin: boolean }) => {
  const [period, setPeriod] = useState<Period>('today');
  const [data, setData] = useState<{ key: string; sales: Sale[]; drawer: Drawer } | null>(null);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<'export' | 'close' | 'float' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const eventId = event?.id;
  const key = `${eventId}:${period}`;
  const wanted = useRef(key);
  wanted.current = key;

  const refresh = useCallback(async () => {
    if (!eventId) return;
    try {
      const [sales, drawer] = await Promise.all([loadSales(eventId, startOf(period)), loadDrawer(eventId)]);
      // A slow answer for the previous event must not replace the current one.
      if (wanted.current !== `${eventId}:${period}`) return;
      setData({ key: `${eventId}:${period}`, sales, drawer });
      setError('');
    } catch (e) {
      setError(messageOf(e));
    }
  }, [eventId, period]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => document.visibilityState === 'visible' && void refresh(), 20_000);
    return () => clearInterval(timer);
  }, [refresh]);

  if (!event) {
    return <div className="splash"><div className="card narrow"><h1>Pilih event</h1><p>Rekap dihitung terpisah untuk tiap event.</p>{eventSelect}</div></div>;
  }
  const loaded = data?.key === key ? data : null;
  const s = summarize(loaded?.sales ?? []);
  const open = loaded?.sales.find((x) => x.id === openId);
  const money = (n: number) => (loaded ? rupiah(n) : '…');
  const closeDialog = () => setDialog(null);
  const changed = () => {
    setDialog(null);
    void refresh();
  };

  return (
    <div className="recap">
      <section className="recap-side">
        <div className="narrow-only">{eventSelect}</div>
        <Segmented options={[['today', 'Hari ini'], ['all', 'Seluruh event']]} value={period} onChange={setPeriod} />
        <h1>Omzet, {event.name}</h1>
        <p className="omzet">{money(s.total)}</p>
        <p>{s.sales.length} transaksi</p>
        <div className="split" aria-hidden="true">
          <span style={{ flexGrow: s.cash }} className="split-cash" />
          <span style={{ flexGrow: s.total ? s.qris : 1 }} className="split-qris" />
        </div>
        <div className="row-between">
          <div><span className="cash-label">Tunai</span><b>{money(s.cash)}</b></div>
          <div className="right"><span className="qris-label">QRIS</span><b>{money(s.qris)}</b></div>
        </div>
        <div className="stat"><span>Uang di laci<small>termasuk modal {money(loaded?.drawer.float ?? 0)}</small></span><b>{money(loaded?.drawer.expected ?? 0)}</b></div>
        <div className="stat"><span>Voucher dipakai<small>{s.voucherCount - s.voucherUsed} belum discan di booth</small></span><b>{s.voucherUsed} dari {s.voucherCount}</b></div>
        <button className="btn white" disabled={!loaded} onClick={() => setDialog('export')}>Export laporan</button>
        {loaded?.drawer.cash === 0 ? (
          <button className="btn olive" onClick={() => setDialog('float')}>Atur modal awal</button>
        ) : (
          <button className="btn olive" disabled={!loaded} onClick={() => setDialog('close')}>Tutup kasir</button>
        )}
      </section>
      <section className="recap-main">
        <Problem>{error}</Problem>
        <h2>Produk terjual</h2>
        {s.products.length ? (
          <div className="bars">
            {s.products.slice(0, 8).map((p) => (
              <div key={p.name} className={p.category === 'cetak' ? 'sub' : ''}><span>{productLabel(p)}</span><span><i style={{ width: `${(p.qty / Math.max(...s.products.map((x) => x.qty))) * 100}%` }} /></span><b>{p.qty}</b></div>
            ))}
          </div>
        ) : (
          <p className="muted">{loaded ? 'Belum ada penjualan.' : 'Memuat…'}</p>
        )}
        <h2>Transaksi</h2>
        {loaded?.sales.length ? (
          <ul className="sales">
            {loaded.sales.map((x) => (
              <li key={x.id}>
                <button className={x.voided_at ? 'void' : ''} onClick={() => setOpenId(x.id)}>
                  <span className="when">{period === 'today' ? clock(x.created_at) : dayAndClock(x.created_at)}</span>
                  <span className="what">{itemsText(x)}<small>{x.voided_at ? 'Dibatalkan' : `${METHOD_LABEL[x.method]} · ${x.cashier_name}`}</small></span>
                  <b>{rupiah(x.total)}</b>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          loaded && <p className="muted">{period === 'today' ? 'Belum ada transaksi hari ini.' : 'Belum ada transaksi di event ini.'}</p>
        )}
      </section>
      {dialog === 'export' && <ExportDialog event={event} drawer={loaded?.drawer.expected ?? 0} initial={period} onClose={closeDialog} />}
      {dialog === 'float' && <FloatDialog event={event} current={loaded?.drawer.float ?? 0} onClose={closeDialog} onDone={changed} />}
      {dialog === 'close' && loaded && <CloseDialog event={event} drawer={loaded.drawer} onClose={closeDialog} onDone={changed} />}
      {open && <SaleDialog key={open.id} sale={open} eventName={event.name} admin={admin} onClose={() => setOpenId(null)} onChanged={refresh} />}
    </div>
  );
};

const ExportDialog = ({ event, drawer, initial, onClose }: { event: PosEvent; drawer: number; initial: Period; onClose: () => void }) => {
  const [period, setPeriod] = useState(initial);
  const [format, setFormat] = useState<'excel' | 'pdf'>('pdf');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const since = startOf(period);
      const [sales, closings] = await Promise.all([loadSales(event.id, since), loadClosings(event.id)]);
      const download = format === 'excel' ? (await import('../lib/reportExcel')).downloadExcel : (await import('../lib/reportPdf')).downloadPdf;
      await download({
        eventName: event.name,
        period: since ? `Hari ini, ${since.toLocaleDateString('id-ID', { dateStyle: 'long' })}` : 'Seluruh event',
        sales,
        closings: since ? closings.filter((c) => new Date(c.created_at) >= since) : closings,
        drawer,
      });
      onClose();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title="Export laporan" closeLabel="Batal" subtitle={event.name} onClose={onClose}>
      <div className="field">Periode<Segmented options={[['all', 'Seluruh event'], ['today', 'Hari ini']]} value={period} onChange={setPeriod} /></div>
      <div className="field">
        Format
        <div className="formats">
          {([['pdf', 'PDF', 'Siap dikirim atau dicetak'], ['excel', 'Excel', 'Bisa disaring dan dihitung lagi']] as const).map(([id, name, use]) => (
            <button key={id} type="button" aria-pressed={format === id} onClick={() => setFormat(id)}>
              <span className={`sheet ${id}`} aria-hidden="true"><i /><i /><i /><i /></span>
              <span><b>{name}</b><small>{use}</small></span>
            </button>
          ))}
        </div>
      </div>
      <p className="muted">Berisi omzet, penjualan tiap produk, semua transaksi beserta nama kasir, status voucher, dan hasil tutup kasir.</p>
      <Problem>{error}</Problem>
      <button className="btn primary tall" disabled={busy} onClick={() => void run()}>{busy ? 'Menyiapkan…' : `Download ${format === 'excel' ? 'Excel' : 'PDF'}`}</button>
    </Dialog>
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

const SaleDialog = ({ sale, eventName, admin, onClose, onChanged }: { sale: Sale; eventName: string; admin: boolean; onClose: () => void; onChanged: () => Promise<void> }) => {
  const qrs = useQrs(sale);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const unused = sale.vouchers.filter((v) => !v.redeemed_at && !v.revoked_at).length;
  const used = sale.vouchers.filter((v) => v.redeemed_at).length;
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
      {voiding ? (
        <>
          <label className="field">Alasan pembatalan<input autoFocus value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></label>
          <p className="muted">
            Transaksi dikeluarkan dari omzet{unused ? ` dan ${unused} voucher dimatikan` : ''}. Uangnya dikembalikan sendiri ke tamu.
            {used ? ` ${used} voucher sudah dipakai di booth.` : ''}
          </p>
          <Problem>{error}</Problem>
          <button
            className="btn danger-solid"
            disabled={busy || !reason.trim()}
            onClick={() => {
              setBusy(true);
              voidSale(sale.id, reason)
                .then(onChanged)
                .then(onClose)
                .catch((e) => {
                  setError(messageOf(e));
                  setBusy(false);
                });
            }}
          >
            Batalkan transaksi
          </button>
        </>
      ) : (
        !sale.voided_at && (
          <div className="two">
            <button className="btn soft" onClick={() => window.print()}>Cetak</button>
            {unused > 0 && <button className="btn soft" onClick={() => void sendVouchers(sale, eventName)}>Kirim WhatsApp</button>}
            {admin && <button className="btn soft danger" onClick={() => setVoiding(true)}>Batalkan transaksi</button>}
          </div>
        )
      )}
      <Receipt sale={sale} eventName={eventName} qrs={qrs} />
    </Dialog>
  );
};
