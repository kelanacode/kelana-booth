import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cartLines, SessionAddons, setQty as withQty, Stepper, toItems, type Cart } from '../addons';
import { messageOf, PosError } from '../lib/data';
import { rupiah, voucherCode, wibClock, wibDate, wibDay, wibRange } from '../lib/format';
import { itemRows } from '../lib/items';
import { createOrder, helpLink, loadOrder, loadPayment, loadPoEvent, sendProof, type GuestOrder, type PoEvent } from '../lib/preorder';
import { countdown, useSecondsUntil } from '../lib/countdown';
import { shrinkImage } from '../lib/image';
import { FramePicker } from '../FramePicker';
import { groupSlots } from '../lib/slotGroups';
import { useSplashUntil } from '../lib/splash';
import { voucherTitle, voucherQr } from '../lib/voucher';
import { SleepingCamera } from '../SleepingCamera';
import { WhatYouGet } from '../WhatYouGet';
import { Problem } from '../ui';

const LAST = 'kelana-po.last';
const Shell = ({ title, subtitle, children, footer, centered }: { centered?: boolean; title: string; subtitle?: string; children?: ReactNode; footer?: ReactNode }) => (
  <div className={`guest ${centered ? 'centered' : ''}`}>
    <header><div><img className="logo" src="/kelana-logo.svg" alt="Kelana" /><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div></header>
    <main>{children}</main>
    {footer && <footer><div>{footer}</div></footer>}
  </div>
);

/** Public pages: /po/<event> to order, /pesanan/<id> for one order. */
export default function GuestPages() {
  const [path, setPath] = useState(window.location.pathname);
  const go = (next: string) => {
    window.history.pushState(null, '', next);
    setPath(next);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    document.title = 'Pesan sesi foto Kelana';
    const back = () => setPath(window.location.pathname);
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  const [, kind, key = ''] = path.split('/');
  return kind === 'pesanan' ? <OrderPage key={key} id={key} go={go} /> : <OrderForm key={key} eventKey={decodeURIComponent(key)} go={go} />;
}

const Retry = ({ error, onRetry }: { error: string; onRetry: () => void }) => (
  <Shell title={error ? 'Belum bisa dibuka' : 'Sebentar…'} subtitle={error || undefined} footer={error && <button className="btn primary tall" onClick={onRetry}>Coba lagi</button>} />
);

const OrderForm = ({ eventKey, go }: { eventKey: string; go: (path: string) => void }) => {
  const [event, setEvent] = useState<PoEvent | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [qty, setQty] = useState<Cart>({});
  const [day, setDay] = useState('');
  const [part, setPart] = useState('');
  const [slot, setSlot] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  // Same id when the same order is sent again after a lost connection.
  const sent = useRef({ id: '', content: '' });

  const load = useCallback(async () => {
    try {
      const next = await loadPoEvent(eventKey);
      setEvent(next);
      setError('');
      const first = next?.products.find((p) => p.category === 'sesi');
      if (first) setQty((q) => (Object.keys(q).length ? q : { [first.id]: 1 }));
    } catch (e) {
      setError(messageOf(e));
    }
  }, [eventKey]);
  useEffect(() => void load(), [load]);

  useSplashUntil(event !== undefined || Boolean(error));
  const days = useMemo(() => [...new Map((event?.slots ?? []).map((s) => [wibDate(s.at), s.at]))], [event]);
  if (event === undefined) return <Retry error={error} onRetry={() => void load()} />;
  if (event === null) return <Shell title="Link tidak ditemukan" subtitle="Cek lagi link-nya, atau minta link baru ke Kelana." />;
  const last = localStorage.getItem(LAST)?.split('|');
  const lastLink = last?.[0] === event.id && <button className="btn white" onClick={() => go(`/pesanan/${last[1]}`)}>Lihat pesanan terakhirku</button>;
  // Without a photo session on sale there is nothing to book.
  if (!event.open || !event.products.some((p) => p.category === 'sesi')) {
    return (
      <Shell centered title="Pemesanan ditutup" subtitle={event.name}>
        <div className="closed">
          <SleepingCamera />
          <h2>Ssst, kameranya lagi tidur</h2>
          <p>Pemesanan online untuk event ini belum dibuka atau sudah ditutup. Kamu masih bisa datang langsung ke booth Kelana.</p>
        </div>
        {lastLink}
      </Shell>
    );
  }

  const lines = cartLines(event.products, qty);
  const total = lines.reduce((n, p) => n + p.price * p.qty, 0);
  const sessions = lines.reduce((n, p) => n + (p.category === 'sesi' ? p.qty : 0), 0);
  const slotsOf = (d: string) => event.slots.filter((s) => wibDate(s.at) === d);
  const most = Math.max(0, ...event.slots.map((s) => s.left));
  const shownDay = days.some(([d]) => d === day) ? day : (days.find(([d]) => slotsOf(d).some((s) => s.left >= Math.max(1, sessions)))?.[0] ?? days[0]?.[0] ?? '');
  const chosen = event.slots.find((s) => s.at === slot && s.left >= sessions);

  const fits = (s: { left: number }) => s.left >= Math.max(1, sessions);
  const groups = groupSlots(slotsOf(shownDay));
  const group = groups && (groups.length === 1 ? groups[0] : groups.find((g) => g.name === part));

  const submit = async () => {
    setError('');
    if (!sessions) return setError('Pilih minimal 1 sesi foto.');
    if (!chosen) return setError(groups && !group ? 'Pilih sesi datang dulu.' : groups ? 'Pilih jadwalnya dulu.' : 'Pilih jam datang dulu.');
    const order = { event: event.id, slot: chosen.at, items: toItems(lines), name, phone, email, total };
    const content = JSON.stringify(order);
    if (sent.current.content !== content) sent.current = { id: crypto.randomUUID(), content };
    setBusy(true);
    try {
      const made = await createOrder({ id: sent.current.id, ...order });
      localStorage.setItem(LAST, `${event.id}|${made!.id}`);
      go(`/pesanan/${made!.id}`);
    } catch (e) {
      // Places or prices moved on: show the new ones next to the message.
      if (e instanceof PosError && ['slot_full', 'price_changed', 'product_unavailable', 'po_closed'].includes(e.code)) await load();
      setError(messageOf(e));
      setBusy(false);
    }
  };

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Shell
        title="Pesan sesi foto"
        subtitle={event.name}
        footer={<>
          <Problem>{error}</Problem>
          <div className="row-between"><b>Total</b><strong className="total">{rupiah(total)}</strong></div>
          <button className="btn primary tall" disabled={busy}>{busy ? 'Menyimpan…' : 'Lanjut bayar'}</button>
        </>}
      >
        {lastLink}
        <section>
          <h2>Mau berapa sesi?</h2>
          <ul className="po-items">
            {event.products.filter((p) => p.category !== 'cetak').map((p) => (
              <li key={p.id}>
                <span className="grow">{p.name}<small>{rupiah(p.price)}</small></span>
                <Stepper name={p.name} qty={qty[p.id] ?? 0} max={30} onChange={(n) => setQty((q) => withQty(q, p.id, n))} />
                {p.category === 'sesi' && <SessionAddons session={p} products={event.products} cart={qty} onChange={setQty} />}
              </li>
            ))}
          </ul>
          <WhatYouGet products={event.products} cart={qty} />
        </section>
        <section>
          <div className="row-between">
            <h2>{groups && groups.length > 1 ? 'Datang di sesi mana?' : 'Datang jam berapa?'}</h2>
            {days.length > 0 && <select aria-label="Tanggal" value={shownDay} onChange={(e) => { setDay(e.target.value); setSlot(''); }}>{days.map(([d, at]) => <option key={d} value={d}>{wibDay(at, 'short')}</option>)}</select>}
          </div>
          {days.length ? (
            <>
              {groups && groups.length > 1 && (
                <div className="slots">
                  {groups.map((g) => (
                    <button type="button" key={g.name} aria-pressed={group?.name === g.name} disabled={!g.slots.some(fits)} onClick={() => { if (group?.name !== g.name) setSlot(''); setPart(g.name); setError(''); }}>
                      <em>{g.name}</em>{wibRange(g.slots[0].at, g.slots.at(-1)!.until)}<small>{g.left ? `sisa ${g.left} sesi` : 'penuh'}</small>
                    </button>
                  ))}
                </div>
              )}
              {(!groups || group) && (
                <>
                  {group && <h3 className="slots-title">Pilih jadwal {group.name}</h3>}
                  <div className={group ? 'slots many' : 'slots'} key={group?.name}>
                    {(group?.slots ?? slotsOf(shownDay)).map((s) => (
                      <button type="button" key={s.at} aria-pressed={chosen?.at === s.at} disabled={!fits(s)} onClick={() => { setSlot(s.at); setError(''); }}>
                        {!group && s.name && <em>{s.name}</em>}{wibRange(s.at, s.until)}<small>{s.left ? `sisa ${s.left} sesi` : 'penuh'}</small>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          ) : <p>Belum ada jam yang bisa dipesan.</p>}
          {days.length > 0 && sessions > most && most > 0 && <p className="note">Satu jam paling banyak tersisa {most} sesi. Untuk {sessions} sesi, buat beberapa pesanan dengan jam berbeda.</p>}
        </section>
        <section className="stack">
          <label className="field">Nama<input autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field">No. WhatsApp<input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <label className="field">Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /><small className="muted">Link untuk memantau pesanan dan vouchernya dikirim ke sini.</small></label>
        </section>
      </Shell>
    </form>
  );
};

/** How long the chosen time is still held for a guest who has not paid. */
const PayCountdown = ({ until, onEnd }: { until: string; onEnd: () => void }) => {
  const seconds = useSecondsUntil(until);
  useEffect(() => {
    if (seconds === 0) onEnd();
  }, [seconds, onEnd]);
  return <p className={`countdown ${seconds < 300 ? 'late' : ''}`} role="timer"><span>Sisa waktu bayar</span><b>{countdown(seconds)}</b></p>;
};
const ArrivalCountdown = ({ at }: { at: string }) => {
  const seconds = useSecondsUntil(at);
  return <div className="card countdown" role="timer"><span>{seconds ? 'Sesi fotomu mulai dalam' : 'Jam fotomu sudah mulai'}</span><b>{seconds ? countdown(seconds) : 'Yuk ke booth'}</b></div>;
};

const OrderPage = ({ id, go }: { id: string; go: (path: string) => void }) => {
  const [order, setOrder] = useState<GuestOrder | null | undefined>(undefined);
  const [payment, setPayment] = useState<{ qris: string | null; whatsapp: string | null } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState('');
  const load = useCallback(async () => {
    try {
      setOrder(await loadOrder(id));
      setError('');
    } catch (e) {
      // A mistyped link is not a connection problem.
      if (e instanceof PosError && !e.offline) setOrder(null);
      else setError(messageOf(e));
    }
  }, [id]);
  const status = order?.status;
  const waiting = status !== undefined && status !== 'cancelled' && !(status === 'paid' && order?.email_sent);
  useEffect(() => {
    void load();
    void loadPayment().then(setPayment, () => undefined);
  }, [load]);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && void load(), status === 'claimed' ? 8_000 : 20_000);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [waiting, status, load]);

  useSplashUntil(order !== undefined || Boolean(error));
  if (order === undefined) return <Retry error={error} onRetry={() => void load()} />;
  if (order === null) return <Shell title="Pesanan tidak ditemukan" subtitle="Cek lagi link-nya, atau hubungi Kelana." />;

  const when = `${order.slot_name && `${order.slot_name}, `}${wibDay(order.slot_at)} jam ${wibRange(order.slot_at, order.slot_end)}`;
  const send = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const image = await shrinkImage(file, 1280, 'image/jpeg', 400_000).catch(() => {
        throw new PosError('bad_image');
      });
      setOrder(await sendProof(id, image));
      setProof(image);
      window.scrollTo(0, 0);
    } catch (e) {
      setError(e instanceof PosError && e.code === 'slot_full' ? 'Jam ini sudah diambil orang lain. Kalau kamu sudah bayar, hubungi Kelana lewat WhatsApp di bawah.' : messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  const chat = (label: string, main = false) => payment?.whatsapp && (
    <a className={`btn tall ${main ? 'primary' : 'soft'}`} href={helpLink(payment.whatsapp, order, rupiah(order.total))} target="_blank" rel="noreferrer">{label}</a>
  );
  const upload = (label: string, main = true) => (
    <label className={`btn tall ${main ? 'primary' : 'soft'}`} aria-disabled={busy}>
      {busy ? 'Mengirim bukti…' : label}
      <input type="file" accept="image/*" disabled={busy} onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ''; }} />
    </label>
  );
  const summary = (
    <ul className="plain">
      <li><span>Event</span><b>{order.event}</b></li>
      <li><span>Datang</span><b>{when}</b></li>
      {itemRows(order.items).map((i, n) => <li key={n} className={i.addon ? 'sub' : ''}><span>{i.text}</span><b>{rupiah(i.total)}</b></li>)}
      <li><span>Total</span><b>{rupiah(order.total)}</b></li>
      <li><span>Nomor pesanan</span><b>{order.code}</b></li>
    </ul>
  );
  const again = <button className="btn soft tall" onClick={() => go(`/po/${order.event_key}`)}>Pesan lagi</button>;

  if (status === 'unpaid') {
    return (
      <Shell title="Bayar pakai QRIS" subtitle={`Jam ${wibRange(order.slot_at, order.slot_end)} disimpan untukmu sampai ${wibClock(order.expires_at)}`}
        footer={<><PayCountdown until={order.expires_at} onEnd={load} /><Problem>{error}</Problem>{upload('Upload bukti bayar')}</>}>
        <div className="card">
          <p><span className="muted">Nominal yang harus dibayar</span><strong className="guest-amount">{rupiah(order.total)}</strong></p>
          {payment?.qris ? <><img className="guest-qris" src={payment.qris} alt="QRIS Kelana" /><a className="btn soft" style={{ alignSelf: 'stretch' }} href={payment.qris} download="qris-kelana">Simpan gambar QRIS</a></> : <p className="muted">Memuat QRIS…</p>}
        </div>
        <p>Isi nominalnya persis {rupiah(order.total)}. Setelah berhasil, screenshot buktinya lalu upload lewat tombol di bawah.</p>
        {summary}
      </Shell>
    );
  }
  if (status === 'claimed') {
    return (
      <Shell title="Bukti bayar terkirim" subtitle="Kasir sedang mengecek uang yang masuk" footer={<><Problem>{error}</Problem>{upload('Ganti foto bukti', false)}{error && chat('Hubungi lewat WhatsApp')}</>}>
        <div className="card">
          <ul className="guest-steps">
            <li className="done"><i>1</i><span><b>Pesanan diterima</b><small>{when}</small></span></li>
            <li className="done"><i>2</i><span><b>Bukti bayar {rupiah(order.total)} terkirim</b><small>Salah foto? Ganti lewat tombol di bawah</small></span></li>
            <li><i>3</i><span><b>Kasir mengecek uang masuk</b><small>Voucher muncul di halaman ini dan dikirim ke email</small></span></li>
          </ul>
        </div>
        {proof && <img className="proof" src={proof} alt="Bukti bayar yang kamu kirim" />}
        <p className="note">Link halaman ini juga dikirim ke {order.email}.</p>
        {summary}
      </Shell>
    );
  }
  if (status === 'paid') {
    return (
      <Shell title="Pesananmu sudah lunas" subtitle={`Sampai ketemu ${when}`} footer={again}>
        {order.vouchers.some((v) => !v.redeemed_at && !v.revoked_at) && <ArrivalCountdown at={order.slot_at} />}
        {order.can_pick_frame && <FramePicker order={order} label={(i) => voucherTitle(i, order.vouchers.length)} onPicked={setOrder} onStale={() => void load()} />}
        <p>Voucher hanya berlaku di <b>{order.event}</b>. Tiap voucher dipakai sekali, scan di booth untuk mulai foto.</p>
        <p className="note">{order.email_sent ? `Voucher juga dikirim ke ${order.email}. Cek folder spam kalau belum ada.` : `Voucher sedang dikirim ke ${order.email}.`}</p>
        {order.vouchers.map((v, i) => <Ticket key={v.code} code={v.code} used={Boolean(v.redeemed_at)} gone={Boolean(v.revoked_at)} title={voucherTitle(i, order.vouchers.length)} extra={v.extra_prints ?? 0} />)}
        {summary}
      </Shell>
    );
  }
  if (status === 'expired') {
    return (
      <Shell title="Waktu bayar habis" subtitle={`Jam ${wibRange(order.slot_at, order.slot_end)} dibuka lagi untuk orang lain`} footer={<><Problem>{error}</Problem>{error && chat('Hubungi lewat WhatsApp', true)}<button className="btn primary tall" onClick={() => go(`/po/${order.event_key}`)}>Pesan lagi</button>{upload('Sudah terlanjur bayar? Upload bukti', false)}</>}>
        {summary}
      </Shell>
    );
  }
  return (
    <Shell title={status === 'rejected' ? 'Pembayaran belum ditemukan' : 'Pesanan dibatalkan'} subtitle={status === 'rejected' ? 'Kasir belum menemukan uang masuk untuk pesanan ini' : order.event} footer={status === 'rejected' ? <><Problem>{error}</Problem>{upload('Upload bukti lagi')}{chat('Hubungi lewat WhatsApp')}</> : <>{chat('Hubungi lewat WhatsApp', true)}{again}</>}>
      {status === 'rejected' && <p>Kalau kamu sudah bayar, upload lagi bukti yang jelas supaya dicek ulang.</p>}
      {summary}
    </Shell>
  );
};

const Ticket = ({ code, title, extra, used, gone }: { code: string; title: string; extra: number; used: boolean; gone: boolean }) => {
  const [qr, setQr] = useState('');
  useEffect(() => void voucherQr(code).then(setQr), [code]);
  return (
    <article className={`ticket ${used || gone ? 'used' : ''}`}>
      <div className="row-between"><b>{title}</b>{used || gone ? <b>{used ? 'Sudah dipakai' : 'Tidak berlaku'}</b> : extra ? <b>+{extra} cetak ekstra</b> : null}</div>
      <div className="ticket-qr">{qr && <img src={qr} alt={`QR voucher ${voucherCode(code)}`} />}</div>
      <div className="ticket-code"><small>Kode voucher</small>{voucherCode(code)}</div>
    </article>
  );
};
