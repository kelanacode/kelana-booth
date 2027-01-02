import { makeTimes, mergeTimes, tooMany, type Pattern } from '../lib/schedule';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { messageOf, type PosEvent } from '../lib/data';
import { dayAndClock, localPhone, rupiah, voucherCode, wibClock, wibDate, wibDay, wibRange } from '../lib/format';
import { itemRows, itemsLine } from '../lib/items';
import { voucherTitle } from '../lib/voucher';
import { confirmOrder, guestChat, loadOrders, loadPoSettings, loadProof, rejectOrder, savePoSettings, type OrderStatus, type PoSettings, type PoTime, type StaffOrder } from '../lib/preorder';
import { Dialog, Problem } from '../ui';

type Filter = 'check' | 'today' | 'tomorrow' | 'all';
const STATUS: Record<OrderStatus, string> = { unpaid: 'Belum bayar', claimed: 'Perlu dicek', paid: 'Lunas', rejected: 'Ditolak', expired: 'Waktu habis', cancelled: 'Dibatalkan' };
type Setup = Awaited<ReturnType<typeof loadPoSettings>>;

export const PreorderScreen = ({ event, openOrder, eventSelect, admin, paymentReady, hasSessions, onOpen }: { event?: PosEvent; openOrder: string | null; eventSelect: ReactNode; admin: boolean; paymentReady: boolean; hasSessions: boolean; onOpen: (tab: 'akun' | 'produk') => void }) => {
  const [orders, setOrders] = useState<StaffOrder[] | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [filter, setFilter] = useState<Filter>('check');
  const [openId, setOpenId] = useState<string | null>(openOrder);
  const [dialog, setDialog] = useState<'setup' | 'link' | null>(null);
  const [error, setError] = useState('');
  const eventId = event?.id;
  const refresh = useCallback(async () => {
    if (!eventId) return;
    try {
      const [rows, next] = await Promise.all([loadOrders(eventId), loadPoSettings(eventId)]);
      setOrders(rows);
      setSetup(next);
      setError('');
    } catch (e) {
      setError(messageOf(e));
    }
  }, [eventId]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => document.visibilityState === 'visible' && void refresh(), 15_000);
    return () => clearInterval(timer);
  }, [refresh]);

  if (!event) return <div className="splash"><div className="card narrow"><h1>Pilih event</h1><p>PO dicatat terpisah untuk tiap event.</p>{eventSelect}</div></div>;

  const now = Date.now();
  const coming = (date: string) => (orders ?? []).filter((o) => o.status === 'paid' && wibDate(o.slot_at) === date);
  const lists: Record<Filter, StaffOrder[]> = {
    check: (orders ?? []).filter((o) => o.status === 'claimed'),
    today: coming(wibDate(new Date(now))),
    tomorrow: coming(wibDate(new Date(now + 86_400_000))),
    all: orders ?? [],
  };
  const labels: [Filter, string][] = [['check', 'Perlu dicek'], ['today', 'Hari ini'], ['tomorrow', 'Besok'], ['all', 'Semua']];
  const shown = lists[filter];
  const open = orders?.find((o) => o.id === openId);
  // The first thing that keeps guests from ordering, and where an admin fixes it.
  const blocker: [string, string, () => void] | null = !setup?.settings?.is_open
    ? ['PO untuk event ini masih ditutup.', 'Buka PO', () => setDialog('setup')]
    : !paymentReady
      ? ['PO belum bisa dipakai tamu: gambar QRIS atau nomor WhatsApp belum diisi.', 'Isi di Akun', () => onOpen('akun')]
      : !hasSessions
        ? ['PO belum bisa dipakai tamu: belum ada produk Sesi foto di event ini.', 'Buka Produk', () => onOpen('produk')]
        : null;

  return (
    <div className={`po ${open ? 'po-open' : ''}`}>
      <main>
        <div className="narrow-only">{eventSelect}</div>
        <div className="row-between po-head">
          <h1>PO</h1>
          <div className="po-tools">
            {admin && <button className="btn white" disabled={!setup} onClick={() => setDialog('setup')}>Atur PO</button>}
            <button className="btn primary" disabled={!setup || Boolean(blocker)} onClick={() => setDialog('link')}>Bagikan link PO</button>
          </div>
        </div>
        <Problem>{error}</Problem>
        {setup && blocker && <p className="note">{blocker[0]} {admin && <button className="inline" onClick={blocker[2]}>{blocker[1]}</button>}</p>}
        <div className="chips">{labels.map(([id, label]) => <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}{orders && id !== 'all' ? ` (${lists[id].length})` : ''}</button>)}</div>
        {shown.length ? (
          <ul className="po-list">
            {shown.map((o) => (
              <li key={o.id}>
                <button className={o.id === openId ? 'picked' : ''} onClick={() => setOpenId(o.id)}>
                  <time>{wibClock(o.slot_at)}{o.slot_end && <small>s.d. {wibClock(o.slot_end)}</small>}{(filter === 'all' || filter === 'check') && <small>{wibDay(o.slot_at, 'short')}</small>}</time>
                  <span className="grow">{o.name}<small>{o.slot_name && `${o.slot_name} · `}{itemsLine(o.items)}</small></span>
                  <span className={`po-status ${o.status}`}>{o.status === 'claimed' ? `Cek ${rupiah(o.total)}` : o.status === 'paid' && o.sale?.vouchers.every((v) => v.redeemed_at) ? 'Selesai' : STATUS[o.status]}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="empty">{!orders ? 'Memuat…' : filter === 'check' ? 'Tidak ada pembayaran yang perlu dicek.' : 'Belum ada PO di sini.'}</p>}
      </main>
      <aside>{open ? <Detail key={open.id} order={open} eventName={event.name} onClose={() => setOpenId(null)} onChanged={refresh} /> : <p className="empty">Pilih pesanan untuk melihat detailnya.</p>}</aside>
      {dialog === 'setup' && setup && <SetupDialog event={event} setup={setup} onClose={() => setDialog(null)} onSaved={async () => { await refresh(); setDialog(null); }} />}
      {dialog === 'link' && setup && <LinkDialog event={event} url={`${window.location.origin}/po/${setup.slug}`} onClose={() => setDialog(null)} />}
    </div>
  );
};

const Proof = ({ orderId, stamp }: { orderId: string; stamp: string }) => {
  const [proof, setProof] = useState<Awaited<ReturnType<typeof loadProof>> | undefined>(undefined);
  const [error, setError] = useState('');
  const [large, setLarge] = useState(false);
  // stamp changes when the guest sends the order in again
  useEffect(() => {
    let gone = false;
    loadProof(orderId).then((p) => !gone && (setProof(p), setError('')), (e) => !gone && setError(messageOf(e)));
    return () => { gone = true; };
  }, [orderId, stamp]);
  if (error) return <Problem>{error}</Problem>;
  if (proof === undefined) return <p className="muted">Memuat bukti bayar…</p>;
  if (!proof) return <p className="muted">Tamu belum mengirim bukti bayar.</p>;
  return (
    <>
      <button className="proof-open" onClick={() => setLarge(true)}><img className="proof" src={proof.image} alt="Bukti bayar dari tamu" /><span>Bukti bayar, {dayAndClock(proof.sent_at)}<small>Ketuk untuk memperbesar</small></span></button>
      {large && <Dialog title="Bukti bayar" onClose={() => setLarge(false)}><img className="proof full" src={proof.image} alt="Bukti bayar dari tamu" /></Dialog>}
    </>
  );
};

const Detail = ({ order: o, eventName, onClose, onChanged }: { order: StaffOrder; eventName: string; onClose: () => void; onChanged: () => Promise<void> }) => {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const run = async (action: (id: string) => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action(o.id);
      await onChanged();
      setAsking(false);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  const undecided = o.status !== 'paid' && o.status !== 'cancelled';
  return (
    <>
      <button className="btn soft narrow-only" style={{ alignSelf: 'flex-start' }} onClick={onClose}>Kembali</button>
      <div><h2>{o.name}</h2><p className="muted">{localPhone(o.phone)}</p></div>
      <ul className="plain">
        <li><span>Event</span><b>{eventName}</b></li>
        <li><span>Datang</span><b>{o.slot_name && `${o.slot_name}, `}{wibDay(o.slot_at, 'short')}, {wibRange(o.slot_at, o.slot_end)}</b></li>
        {itemRows(o.items).map((i, n) => <li key={n} className={i.addon ? 'sub' : ''}><span>{i.text}</span><b>{rupiah(i.total)}</b></li>)}
        <li><span>Nomor pesanan</span><b>{o.code}</b></li>
        <li><span>Email</span><b>{o.email}</b></li>
        <li><span>Status</span><b>{STATUS[o.status]}{o.decided_by && (o.status === 'paid' || o.status === 'rejected') ? ` (${o.decided_by})` : ''}</b></li>
      </ul>
      {o.status === 'paid' && (
        <ul className="plain">
          {o.sale?.vouchers.map((v, i, all) => <li key={v.code}><span>{voucherTitle(i, all.length)}<br /><b className="code">{voucherCode(v.code)}</b>{v.extra_prints ? <small> +{v.extra_prints} cetak</small> : null}</span><b>{v.redeemed_at ? 'Sudah dipakai' : 'Belum dipakai'}</b></li>)}
          <li><span>Email voucher</span><b>{o.email_sent_at ? 'Terkirim' : 'Sedang dikirim'}</b></li>
        </ul>
      )}
      {o.status !== 'cancelled' && <Proof orderId={o.id} stamp={`${o.status}${o.claimed_at ?? ''}`} />}
      <div className="po-actions">
        {undecided && <p className="note">Cek notifikasi QRIS: uang harus sudah masuk, bukan hanya ada fotonya.</p>}
        {(o.status === 'expired' || o.status === 'rejected') && <p className="muted">Jam ini mungkin sudah dipesan orang lain.</p>}
        <div className="row-between"><b>{undecided ? 'Harus masuk' : 'Total'}</b><strong className="total">{rupiah(o.total)}</strong></div>
        <Problem>{error}</Problem>
        {undecided && <button className="btn primary tall" disabled={busy} onClick={() => void run(confirmOrder)}>{busy ? 'Menyimpan…' : 'Uang sudah masuk'}</button>}
        <div className={undecided && o.status !== 'rejected' ? 'two' : ''}>
          <a className="btn soft" style={{ width: '100%' }} href={guestChat(o, eventName)} target="_blank" rel="noreferrer">{o.status === 'paid' ? 'Kirim voucher lewat WhatsApp' : 'Buka WhatsApp'}</a>
          {undecided && o.status !== 'rejected' && <button className="btn soft danger" disabled={busy} onClick={() => setAsking(true)}>Tolak</button>}
        </div>
        {o.status === 'paid' && <p className="muted">Untuk membatalkan, minta admin membuka Laporan di admin booth.</p>}
      </div>
      {asking && (
        <Dialog title="Tolak pesanan ini?" subtitle={`${o.name}, ${rupiah(o.total)}`} closeLabel="Batal" onClose={() => setAsking(false)}>
          <p>Jamnya dibuka lagi untuk tamu lain. Kalau uangnya ternyata masuk, pesanan ini masih bisa diterima dari daftar Semua.</p>
          <Problem>{error}</Problem>
          <button className="btn danger-solid" disabled={busy} onClick={() => void run(rejectOrder)}>Tolak pesanan</button>
        </Dialog>
      )}
    </>
  );
};

const LinkDialog = ({ event, url, onClose }: { event: PosEvent; url: string; onClose: () => void }) => {
  const [copied, setCopied] = useState(false);
  const text = `Pesan sesi foto Kelana di ${event.name}: ${url}`;
  return (
    <Dialog title="Link PO" subtitle={`Khusus ${event.name}`} onClose={onClose}>
      <p className="po-link">{url}</p>
      <div className="two">
        <button className="btn primary" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true), () => undefined)}>{copied ? 'Tersalin' : 'Salin link'}</button>
        <a className="btn soft" style={{ alignSelf: 'stretch' }} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Kirim WhatsApp</a>
      </div>
    </Dialog>
  );
};

/** A time as long as the last one, right after it. */
const nextTime = (last: PoTime): PoTime => {
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const end = minutes(last.end) + minutes(last.end) - minutes(last.start);
  const fits = last.start && last.end > last.start && end < 24 * 60;
  return { name: '', start: fits ? last.end : '', end: fits ? `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}` : '', max: last.max };
};
/** What is wrong with the times (sorted by start), or ''. */
const timesProblem = (times: PoTime[], open: boolean) => {
  if (open && !times.length) return 'Tambahkan minimal satu jam.';
  for (const [i, t] of times.entries()) {
    if (!t.start || !t.end) return 'Isi jam mulai dan jam selesai di semua baris.';
    const name = `${t.start}–${t.end}`.replaceAll(':', '.');
    if (t.end <= t.start) return `Jam ${name}: jam selesai harus setelah jam mulai.`;
    if (!(t.max >= 1)) return `Jam ${name}: isi kuotanya, minimal 1.`;
    if (i && t.start < times[i - 1].end) return `Jam ${name} bertabrakan dengan jam sebelumnya.`;
  }
  return '';
};

/** A time typed as digits, always shown in 24 hours. Browsers' own time fields differ too much in width and format. */
const TimeField = ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => {
  const [text, setText] = useState(value.replace(':', '.'));
  const show = (digits: string) => (digits.length > 2 ? `${digits.slice(0, 2)}.${digits.slice(2)}` : digits);
  const emit = (shown: string) => onChange(/^([01]\d|2[0-3])\.[0-5]\d$/.test(shown) ? shown.replace('.', ':') : '');
  const change = (raw: string) => {
    const shown = show(raw.replace(/\D/g, '').slice(0, 4));
    setText(shown);
    emit(shown);
  };
  // "9" becomes 09.00 and "930" becomes 09.30.
  const complete = () => {
    let digits = text.replace('.', '');
    if (!digits || digits.length === 4) return;
    if (digits.length === 1 || Number(digits.slice(0, 2)) > 23) digits = `0${digits}`;
    change(digits.padEnd(4, '0'));
  };
  return <label>{label}<input inputMode="numeric" placeholder="00.00" value={text} onChange={(e) => change(e.target.value)} onBlur={complete} /></label>;
};
const timeLabel = (t: PoTime) => (t.start && t.end ? `${t.start}–${t.end}`.replaceAll(':', '.') : 'Jam belum diisi');

/** Makes a whole day of times from one pattern of pre-orders and walk-in guests. */
const ScheduleMaker = ({ times, onMake, onCancel }: { times: PoTime[]; onMake: (times: PoTime[]) => void; onCancel: () => void }) => {
  const [p, setP] = useState<Pattern>({ name: '', start: '', end: '', length: 5, po: 2, walkIn: 1 });
  const made = makeTimes(p);
  const merged = mergeTimes(times, p);
  const replaced = times.length + made.times.length - merged.length;
  const number = (key: 'length' | 'po' | 'walkIn', label: string) => (
    <label>{label}<input inputMode="numeric" value={Number.isNaN(p[key]) ? '' : p[key]} onChange={(e) => { const digits = e.target.value.replace(/\D/g, '').slice(0, 2); setP({ ...p, [key]: digits ? Number(digits) : NaN }); }} /></label>
  );
  const ready = made.times.length > 0 && !Number.isNaN(p.walkIn) && !tooMany(merged);
  return (
    <div className="time-row maker">
      <p className="wide"><b>Buat jadwal otomatis</b></p>
      <label className="wide">Nama sesi<input placeholder="Misalnya Sesi Pagi" maxLength={30} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
      <div className="wide two">
        <TimeField label="Acara mulai" value={p.start} onChange={(start) => setP((old) => ({ ...old, start }))} />
        <TimeField label="Acara selesai" value={p.end} onChange={(end) => setP((old) => ({ ...old, end }))} />
      </div>
      {number('length', 'Menit per sesi')}
      {number('po', 'PO berurutan')}
      {number('walkIn', 'Lalu walk-in')}
      <p className="wide" aria-live="polite">
        {ready ? (
          <>
            <b>{made.po} sesi PO dan {made.walkIn} sesi walk-in.</b> Jam PO pertama {timeLabel(made.times[0])}, kuota {made.times[0].max}.
            {replaced > 0 && ` Mengganti ${replaced} jam yang bertabrakan.`}
          </>
        ) : tooMany(merged) ? 'Terlalu banyak jam. Perpanjang menit per sesi atau bagi acaranya.' : p.start && p.end && p.end <= p.start ? 'Jam selesai harus setelah jam mulai.' : 'Isi jam acara. Kalau ada jeda, buat satu kali untuk tiap sesi.'}
      </p>
      <div className="wide two">
        <button type="button" className="btn white" onClick={onCancel}>Batal</button>
        <button type="button" className="btn primary" disabled={!ready} onClick={() => onMake(merged)}>Buat jadwal</button>
      </div>
    </div>
  );
};

/** So many times at once make the dialog hard to scroll. */
const FOLDED = 6;

const SetupDialog = ({ event, setup, onClose, onSaved }: { event: PosEvent; setup: Setup; onClose: () => void; onSaved: () => Promise<void> }) => {
  const today = wibDate(new Date());
  const [s, setS] = useState<PoSettings>(() => setup.settings ?? {
    is_open: true, starts_on: setup.starts_on ?? today, ends_on: setup.ends_on ?? setup.starts_on ?? today, slots: [{ name: '', start: '10:00', end: '12:00', max: 10 }],
  });
  // The one time being edited; the others show as one line.
  const [editing, setEditing] = useState<number | null>(setup.settings ? null : 0);
  const [making, setMaking] = useState(false);
  const [all, setAll] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<PoSettings>) => {
    setError('');
    setS((old) => ({ ...old, ...part }));
  };
  const setTime = (index: number, part: Partial<PoTime>) => set({ slots: s.slots.map((t, i) => (i === index ? { ...t, ...part } : t)) });
  const addTime = () => {
    const last = s.slots.at(-1);
    set({ slots: [...s.slots, last ? nextTime(last) : { name: '', start: '10:00', end: '12:00', max: 10 }] });
    setEditing(s.slots.length);
    setAll(true);
  };
  const save = async () => {
    const slots = s.slots.map((t) => ({ ...t, name: t.name.trim() })).sort((a, b) => a.start.localeCompare(b.start));
    if (!s.starts_on || !s.ends_on || s.ends_on < s.starts_on) return setError('Tanggal selesai harus sama atau setelah tanggal mulai.');
    if (Date.parse(s.ends_on) - Date.parse(s.starts_on) > 31 * 86_400_000) return setError('PO paling lama 31 hari.');
    const problem = timesProblem(slots, s.is_open);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await savePoSettings(event.id, { ...s, slots });
      await onSaved();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title="Atur PO" subtitle={`Khusus ${event.name}`} closeLabel="Batal" onClose={onClose}>
      <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <button type="button" role="switch" aria-checked={s.is_open} className="switch" onClick={() => set({ is_open: !s.is_open })}><span><b>Terima PO</b><small>Matikan untuk menutup pemesanan. PO yang sudah ada tetap tersimpan.</small></span><i /></button>
        <div className="two">
          <label className="field">Dari tanggal<input type="date" value={s.starts_on} onChange={(e) => set({ starts_on: e.target.value })} /></label>
          <label className="field">Sampai tanggal<input type="date" value={s.ends_on} onChange={(e) => set({ ends_on: e.target.value })} /></label>
        </div>
        <fieldset className="times">
          <legend>Jam yang bisa dipesan</legend>
          <p className="muted">Berlaku untuk setiap tanggal di atas. Kuota adalah jumlah sesi foto yang bisa dipesan di jam itu.</p>
          {making ? (
            <ScheduleMaker times={s.slots} onCancel={() => setMaking(false)} onMake={(slots) => { set({ slots }); setEditing(null); setAll(false); setMaking(false); }} />
          ) : (
            <button type="button" className="btn white outlined" onClick={() => setMaking(true)}>Buat jadwal otomatis</button>
          )}
          <div className="row-between">
            <button type="button" className="btn soft" onClick={addTime}>Tambah jam</button>
            {s.slots.length > 1 && <button type="button" className="btn soft danger" onClick={() => { set({ slots: [] }); setEditing(null); }}>Hapus semua</button>}
          </div>
          {s.slots.length > 1 && <p className="muted">{s.slots.length} jam, total {s.slots.reduce((n, t) => n + (t.max || 0), 0)} sesi PO per hari.</p>}
          {s.slots.slice(0, all || s.slots.length <= FOLDED + 2 ? undefined : FOLDED).map((t, i) =>
            i === editing ? (
              <div className="time-row" key={i}>
                <label className="wide">Nama sesi<input placeholder="Misalnya Sesi Pagi" maxLength={30} value={t.name} onChange={(e) => setTime(i, { name: e.target.value })} /></label>
                <TimeField label="Mulai" value={t.start} onChange={(start) => setTime(i, { start })} />
                <TimeField label="Selesai" value={t.end} onChange={(end) => setTime(i, { end })} />
                <label>Kuota<input inputMode="numeric" value={t.max || ''} onChange={(e) => setTime(i, { max: Number(e.target.value.replace(/\D/g, '').slice(0, 3)) })} /></label>
                <div className="wide two">
                  <button type="button" className="btn white danger" onClick={() => { set({ slots: s.slots.filter((_, n) => n !== i) }); setEditing(null); }}>Hapus jam</button>
                  <button type="button" className="btn white" onClick={() => setEditing(null)}>Oke</button>
                </div>
              </div>
            ) : (
              <button type="button" className="time-line" key={i} onClick={() => setEditing(i)}>
                <span className="grow"><b>{t.name.trim() || timeLabel(t)}</b>{t.name.trim() && <small>{timeLabel(t)}</small>}</span>
                <span>Kuota {t.max || '-'}</span>
                <em>Ubah</em>
              </button>
            ),
          )}
          {!all && s.slots.length > FOLDED + 2 && <button type="button" className="btn soft" onClick={() => setAll(true)}>Tampilkan semua {s.slots.length} jam</button>}
        </fieldset>
        <div className="dialog-foot">
          <Problem>{error}</Problem>
          <button className="btn primary tall" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
        </div>
      </form>
    </Dialog>
  );
};
