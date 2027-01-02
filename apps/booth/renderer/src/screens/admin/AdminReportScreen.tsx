import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from '../../components/admin/Modal';
import { PageHeader } from '../../components/admin/PageHeader';
import { Snackbar, SnackbarVariant } from '../../components/admin/Snackbar';
import { BoothEvent, listEvents } from '../../lib/events';
import { Closing, Drawer, loadClosings, loadDrawer, loadSales, METHOD_LABEL, Sale, voidSale } from '../../lib/sales/data';
import { clock, dayAndClock, rupiah, voucherCode } from '../../lib/sales/format';
import { itemRows } from '../../lib/sales/items';
import { printReceipt } from '../../lib/sales/receipt';
import { sendVouchers } from '../../lib/sales/vouchers';
import { itemsText, originOf, productLabel, summarize, voucherTitle } from '../../lib/sales/report';

type Period = 'today' | 'all';
const startOf = (period: Period) => (period === 'today' ? new Date(new Date().setHours(0, 0, 0, 0)) : null);
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Ada yang gagal. Coba lagi sebentar lagi.');

// Loaded with the screen: an update of the site removes the files of the version
// that is open, so fetching them only at the click would fail after one.
const writers = () =>
  Promise.all([import('../../lib/sales/reportPdf'), import('../../lib/sales/reportExcel')]).then(([pdf, excel]) => ({
    pdf: pdf.downloadPdf,
    excel: excel.downloadExcel,
  }));

const CARD = 'rounded-2xl bg-pbx-ui-raised p-5 md:p-6';
const TITLE = 'text-lg font-bold text-pbx-ui-hi';
const PRIMARY =
  'inline-flex h-11 items-center justify-center rounded-xl bg-pbx-ui-hi px-4 text-sm font-semibold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong disabled:opacity-50';
const SECOND =
  'inline-flex h-11 items-center justify-center rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised px-4 text-sm font-semibold text-pbx-ui-hi transition hover:bg-pbx-ui-fill disabled:opacity-50';

/** What the POS sold, per event: totals, products, every sale, and the files to send on. */
export const AdminReportScreen: React.FC = () => {
  const [events, setEvents] = useState<BoothEvent[] | null>(null);
  const [eventId, setEventId] = useState('');
  const [period, setPeriod] = useState<Period>('all');
  const [data, setData] = useState<{ key: string; sales: Sale[]; drawer: Drawer; closings: Closing[] } | null>(null);
  const [error, setError] = useState('');
  const [making, setMaking] = useState<'pdf' | 'excel' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<{ message: string; variant: SnackbarVariant } | null>(null);
  const key = `${eventId}:${period}`;
  const wanted = useRef(key);
  wanted.current = key;

  const loadEvents = useCallback(async () => {
    try {
      const list = await listEvents();
      setEvents(list);
      setEventId((current) => current || (list.find((e) => e.is_active) ?? list[0])?.id || '');
      setError('');
    } catch {
      setError('Daftar event belum bisa dimuat. Cek internet, lalu coba lagi.');
    }
  }, []);
  useEffect(() => void loadEvents(), [loadEvents]);
  useEffect(() => void writers().catch(() => undefined), []);

  const refresh = useCallback(async () => {
    if (!eventId) return;
    const asked = `${eventId}:${period}`;
    try {
      const [sales, drawer, closings] = await Promise.all([loadSales(eventId, startOf(period)), loadDrawer(eventId), loadClosings(eventId)]);
      // A slow answer for the previous event must not replace the current one.
      if (wanted.current !== asked) return;
      const since = startOf(period);
      setData({ key: asked, sales, drawer, closings: since ? closings.filter((c) => new Date(c.created_at) >= since) : closings });
      setError('');
    } catch (e) {
      if (wanted.current === asked) setError(messageOf(e));
    }
  }, [eventId, period]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => document.visibilityState === 'visible' && void refresh(), 30_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const event = events?.find((e) => e.id === eventId);
  const loaded = data?.key === key ? data : null;
  const s = summarize(loaded?.sales ?? []);
  const most = Math.max(1, ...s.products.map((p) => p.qty));
  const money = (n: number) => (loaded ? rupiah(n) : '…');
  const closings = (loaded?.closings ?? []).filter((c) => c.kind === 'tutup').reverse();
  const open = loaded?.sales.find((x) => x.id === openId) ?? null;

  const download = async (format: 'pdf' | 'excel') => {
    if (!event || !loaded) return;
    setMaking(format);
    try {
      const since = startOf(period);
      const save = (await writers())[format];
      await save({
        eventName: event.name,
        period: since ? `Hari ini, ${since.toLocaleDateString('id-ID', { dateStyle: 'long' })}` : 'Seluruh event',
        sales: loaded.sales,
        closings: loaded.closings,
        drawer: loaded.drawer.expected,
      });
    } catch (e) {
      console.error('Report failed', e);
      setSnackbar({ message: 'Laporan gagal dibuat. Refresh halaman ini, lalu coba lagi.', variant: 'error' });
    } finally {
      setMaking(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Laporan"
        description="Penjualan dari POS, dihitung terpisah untuk tiap event."
        actions={
          <>
            <button type="button" className={SECOND} disabled={!loaded || making !== null} onClick={() => void download('excel')}>
              {making === 'excel' ? 'Menyiapkan…' : 'Download Excel'}
            </button>
            <button type="button" className={PRIMARY} disabled={!loaded || making !== null} onClick={() => void download('pdf')}>
              {making === 'pdf' ? 'Menyiapkan…' : 'Download PDF'}
            </button>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap gap-3">
        <select
          aria-label="Event"
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
          className="h-11 min-w-0 max-w-full flex-1 basis-56 rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised px-3 text-sm font-semibold text-pbx-ui-ink sm:flex-none"
        >
          {!events?.length && <option value="">{events ? 'Belum ada event' : 'Memuat event…'}</option>}
          {events?.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
              {e.is_active ? ' (aktif)' : ''}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          {(
            [
              ['all', 'Seluruh event'],
              ['today', 'Hari ini'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={period === id}
              onClick={() => setPeriod(id)}
              className={`h-11 rounded-full px-4 text-sm font-semibold transition ${
                period === id ? 'bg-pbx-ui-hi text-pbx-ui-hi-fg' : 'bg-pbx-ui-raised text-pbx-ui-ink hover:bg-pbx-ui-fill'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-pbx-ui-danger/10 px-5 py-3 text-sm font-medium text-pbx-ui-danger">
          {error}
          <button type="button" className={SECOND} onClick={() => void (events ? refresh() : loadEvents())}>
            Coba lagi
          </button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="min-w-0 space-y-5">
          <section aria-label="Omzet" className="rounded-2xl bg-pbx-ui-brand p-6 text-pbx-ui-brand-fg">
            <p className="text-sm font-semibold">Omzet</p>
            <p className="mt-1 text-4xl font-extrabold tabular-nums tracking-tight">{money(s.total)}</p>
            <p className="mt-1 text-sm">{loaded ? `${s.sales.length} transaksi` : 'Memuat…'}</p>
            <dl className="mt-5 space-y-3 border-t border-white/25 pt-4 text-sm">
              {[
                ['Tunai', money(s.cash)],
                ['QRIS', money(s.qris)],
                ['Uang di laci sekarang', money(loaded?.drawer.expected ?? 0)],
                ['Voucher dipakai', loaded ? `${s.voucherUsed} dari ${s.voucherCount}` : '…'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4">
                  <dt>{label}</dt>
                  <dd className="text-base font-bold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className={CARD}>
            <h2 className={TITLE}>Walk-in dan PO</h2>
            <ul className="mt-2 divide-y divide-pbx-ui-line text-sm">
              {s.origins.map((o) => (
                <li key={o.name} className="flex items-baseline justify-between gap-4 py-3">
                  <span className="font-semibold text-pbx-ui-ink">
                    {o.name}
                    <span className="block font-normal text-pbx-ui-ink-muted">{loaded ? `${o.count} transaksi, ${o.sessions} sesi foto` : 'Memuat…'}</span>
                  </span>
                  <b className="shrink-0 tabular-nums">{money(o.total)}</b>
                </li>
              ))}
            </ul>
          </section>

          <section className={CARD}>
            <h2 className={TITLE}>Produk terjual</h2>
            {s.products.length === 0 && <p className="mt-3 text-sm text-pbx-ui-ink-muted">{loaded ? 'Belum ada penjualan.' : 'Memuat…'}</p>}
            <ul className="mt-3 space-y-3">
              {s.products.map((p) => (
                <li key={`${p.category}:${p.name}`} className={p.category === 'cetak' ? 'pl-3' : ''}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words font-medium text-pbx-ui-ink">
                      {productLabel(p)} ×{p.qty}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-pbx-ui-ink">{rupiah(p.total)}</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-pbx-ui-fill" aria-hidden="true">
                    <div className="pb-grow h-2 rounded-full bg-pbx-ui-hi" style={{ width: `${(p.qty / most) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {closings.length > 0 && (
            <section className={CARD}>
              <h2 className={TITLE}>Tutup kasir</h2>
              <ul className="mt-2 divide-y divide-pbx-ui-line text-sm">
                {closings.map((c) => {
                  const diff = c.counted - c.expected;
                  return (
                    <li key={c.id} className="flex items-baseline justify-between gap-4 py-3">
                      <span className="min-w-0 text-pbx-ui-ink">
                        {c.cashier_name}, {dayAndClock(c.created_at)}
                        {c.note && <span className="block break-words text-pbx-ui-ink-muted">{c.note}</span>}
                      </span>
                      <span className="shrink-0 text-right">
                        <b className="tabular-nums">{rupiah(c.counted)}</b>
                        <span className={`block ${diff < 0 ? 'text-pbx-ui-danger' : 'text-pbx-ui-ink-muted'}`}>
                          {diff === 0 ? 'Pas' : `${diff < 0 ? 'Kurang' : 'Lebih'} ${rupiah(Math.abs(diff))}`}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <section className={`${CARD} min-w-0`}>
          <h2 className={TITLE}>Transaksi</h2>
          {!loaded?.sales.length && (
            <p className="mt-3 text-sm text-pbx-ui-ink-muted">
              {!loaded ? 'Memuat…' : period === 'today' ? 'Belum ada transaksi hari ini.' : 'Belum ada transaksi di event ini.'}
            </p>
          )}
          <ul className="mt-2 divide-y divide-pbx-ui-line">
            {loaded?.sales.map((sale) => (
              <li key={sale.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(sale.id)}
                  className="-mx-2 flex min-h-[60px] w-[calc(100%+1rem)] items-baseline gap-3 rounded-lg px-2 py-3 text-left text-sm hover:bg-pbx-ui-fill"
                >
                  <Origin sale={sale} />
                  <span className="min-w-0 flex-1">
                    <span className={`block break-words font-medium ${sale.voided_at ? 'text-pbx-ui-ink-muted line-through' : 'text-pbx-ui-ink'}`}>
                      {itemsText(sale)}
                    </span>
                    <span className="block text-pbx-ui-ink-muted">
                      {period === 'today' ? clock(sale.created_at) : dayAndClock(sale.created_at)}
                      {', '}
                      {sale.voided_at ? 'dibatalkan' : `${METHOD_LABEL[sale.method]}, ${sale.cashier_name}`}
                    </span>
                  </span>
                  <b className={`shrink-0 tabular-nums ${sale.voided_at ? 'text-pbx-ui-ink-muted line-through' : 'text-pbx-ui-ink'}`}>{rupiah(sale.total)}</b>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <Modal open={Boolean(open)} title={open ? rupiah(open.total) : ''} onClose={() => setOpenId(null)} width="480px">
        {open && (
          <SaleDetail
            key={open.id}
            sale={open}
            eventName={event?.name ?? ''}
            onVoided={async () => {
              setOpenId(null);
              setSnackbar({ message: 'Transaksi dibatalkan', variant: 'success' });
              await refresh();
            }}
          />
        )}
      </Modal>
      {snackbar && <Snackbar message={snackbar.message} variant={snackbar.variant} onDone={() => setSnackbar(null)} />}
    </div>
  );
};

const Origin: React.FC<{ sale: Sale }> = ({ sale }) => (
  <span className={`w-16 shrink-0 rounded-md py-0.5 text-center text-xs font-bold ${sale.pos_orders ? 'bg-pbx-ui-hi text-pbx-ui-hi-fg' : 'bg-pbx-ui-fill text-pbx-ui-ink'}`}>
    {originOf(sale)}
  </span>
);

const SaleDetail: React.FC<{ sale: Sale; eventName: string; onVoided: () => Promise<void> }> = ({ sale, eventName, onVoided }) => {
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const unused = sale.vouchers.filter((v) => !v.redeemed_at && !v.revoked_at).length;
  const used = sale.vouchers.filter((v) => v.redeemed_at).length;
  return (
    <div className="space-y-4 text-sm text-pbx-ui-ink">
      <p className="text-pbx-ui-ink-muted">
        {dayAndClock(sale.created_at)}, {METHOD_LABEL[sale.method]}, {sale.cashier_name}
        <span className="block">{sale.pos_orders ? `PO, nomor pesanan ${sale.pos_orders.code}` : 'Walk-in'}</span>
      </p>
      {sale.voided_at && (
        <p className="rounded-xl bg-pbx-ui-danger/10 px-4 py-3 font-medium text-pbx-ui-danger">
          Dibatalkan oleh {sale.voided_by}: {sale.void_reason}
        </p>
      )}
      <ul className="space-y-2">
        {itemRows(sale.pos_sale_items, sale.vouchers).map((row, n) => (
          <li key={n} className={`flex justify-between gap-4 ${row.addon ? 'border-l-2 border-pbx-ui-accent pl-3' : 'font-medium'}`}>
            <span className="min-w-0 break-words">{row.text}</span>
            <span className="shrink-0 tabular-nums">{rupiah(row.total)}</span>
          </li>
        ))}
      </ul>
      {sale.vouchers.length > 0 && (
        <ul className="divide-y divide-pbx-ui-line border-t border-pbx-ui-line">
          {sale.vouchers.map((v, i) => (
            <li key={v.code} className="flex items-baseline justify-between gap-4 py-2.5">
              <span>
                {voucherTitle(i, sale.vouchers.length)} <b className="whitespace-nowrap">{voucherCode(v.code)}</b>
              </span>
              <span className="shrink-0 text-pbx-ui-ink-muted">
                {v.redeemed_at ? `Dipakai ${clock(v.redeemed_at)}` : v.revoked_at ? 'Dibatalkan' : 'Belum dipakai'}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!sale.voided_at && !voiding && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={SECOND} onClick={() => void printReceipt(sale, eventName)}>
            Cetak ulang
          </button>
          {unused > 0 && (
            <button type="button" className={SECOND} onClick={() => void sendVouchers(sale, eventName)}>
              Kirim WhatsApp
            </button>
          )}
          <button type="button" onClick={() => setVoiding(true)} className="h-11 rounded-xl px-3 font-semibold text-pbx-ui-danger transition hover:bg-pbx-ui-danger/10">
            Batalkan transaksi
          </button>
        </div>
      )}
      {!sale.voided_at && voiding && (
        <form
          className="space-y-3 border-t border-pbx-ui-line pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            voidSale(sale.id, reason.trim()).then(onVoided, (err) => {
              setError(messageOf(err));
              setBusy(false);
            });
          }}
        >
          <label className="block font-medium">
            Alasan pembatalan
            <input
              autoFocus
              required
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised px-3"
            />
          </label>
          <p className="text-pbx-ui-ink-muted">
            Transaksi dikeluarkan dari omzet{unused ? ` dan ${unused} voucher dimatikan` : ''}. Uangnya dikembalikan sendiri ke tamu.
            {used ? ` ${used} voucher sudah dipakai di booth.` : ''}
          </p>
          {error && (
            <p role="alert" className="font-medium text-pbx-ui-danger">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy || !reason.trim()} className="h-11 rounded-xl bg-pbx-ui-danger px-4 font-semibold text-white disabled:opacity-50">
            {busy ? 'Membatalkan…' : 'Ya, batalkan transaksi'}
          </button>
        </form>
      )}
    </div>
  );
};
