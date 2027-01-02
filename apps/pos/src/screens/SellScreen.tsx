import { useEffect, useState, type ReactNode } from 'react';
import { CATEGORIES, createSale, findSale, messageOf, PosError, productsFor, type Catalog, type Category, type Method, type PendingSale, type PosEvent, type Sale } from '../lib/data';
import { cartLines, SessionAddons, setQty, Stepper, toItems, type Cart } from '../addons';
import { digits, rupiah } from '../lib/format';
import { itemRows } from '../lib/items';
import { ProductArt } from '../ProductArt';
import { ActivateEvent } from '../ActivateEvent';
import { Problem, Segmented } from '../ui';

const PENDING_KEY = 'kelana-pos.pending';
const MAX_SESSIONS = 30;
const readPending = (): PendingSale | null => {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null');
  } catch {
    return null;
  }
};

interface Props {
  catalog: Catalog;
  event?: PosEvent;
  /** The chosen event when it is not active, for an admin to start. */
  stopped?: PosEvent;
  eventSelect: ReactNode;
  admin: boolean;
  onPaid: (sale: Sale) => void;
  onRefresh: () => Promise<void>;
  onOpenProducts: () => void;
}

export const SellScreen = ({ catalog, event, stopped, eventSelect, admin, onPaid, onRefresh, onOpenProducts }: Props) => {
  const [cart, setCart] = useState<Cart>({});
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [cartOpen, setCartOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [method, setMethod] = useState<Method>('tunai');
  const [cash, setCash] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A sale the server may already have. It has to be settled before anything else.
  const [pending, setPending] = useState(readPending);

  const products = productsFor(catalog, event?.id ?? null).filter((p) => p.is_active);
  const lines = cartLines(products, cart);
  const total = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  const count = lines.reduce((sum, l) => sum + l.qty, 0);
  const sessions = lines.reduce((sum, l) => sum + (l.category === 'sesi' ? l.qty : 0), 0);
  const empty = !lines.length;

  useEffect(() => {
    setPaying(false);
    setError('');
  }, [event?.id]);

  const change = (id: string, qty: number) => {
    setError('');
    const product = products.find((p) => p.id === id);
    if (product?.category === 'sesi' && qty > (cart[id] ?? 0) && sessions >= MAX_SESSIONS) {
      setError(`Maksimal ${MAX_SESSIONS} sesi foto dalam satu transaksi.`);
      return;
    }
    setCart((current) => setQty(current, id, Math.min(99, qty)));
  };
  const keepPending = (sale: PendingSale | null) => {
    if (sale) localStorage.setItem(PENDING_KEY, JSON.stringify(sale));
    else localStorage.removeItem(PENDING_KEY);
    setPending(sale);
  };
  const done = (sale: Sale) => {
    keepPending(null);
    setCart({});
    setPaying(false);
    setCartOpen(false);
    setCash(0);
    setMethod('tunai');
    onPaid(sale);
  };

  const send = async (sale: PendingSale) => {
    setBusy(true);
    setError('');
    // Written before sending: the app may be closed while the answer is on its way.
    localStorage.setItem(PENDING_KEY, JSON.stringify(sale));
    try {
      done(await createSale(sale));
    } catch (e) {
      if (e instanceof PosError && e.offline) {
        setPending(sale);
      } else {
        keepPending(null);
        setError(messageOf(e));
        setPaying(false);
        setCartOpen(true);
        void onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };
  const pay = () =>
    event && send({
      id: crypto.randomUUID(),
      event: event.id,
      items: toItems(lines),
      method,
      total,
      cash: method === 'tunai' ? cash : null,
    });
  const cancelPending = async () => {
    if (!pending) return;
    setBusy(true);
    setError('');
    try {
      const sale = await findSale(pending.id);
      if (sale) done(sale);
      else keepPending(null);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  if (pending) {
    return (
      <div className="splash">
        <div className="card narrow">
          <h1>Transaksi belum terkonfirmasi</h1>
          <p>
            Koneksi terputus saat menyimpan transaksi {rupiah(pending.total)}. Jangan buat transaksi baru dulu. Tekan
            Coba lagi setelah internet kembali; transaksinya tidak akan tercatat dua kali.
          </p>
          <Problem>{error}</Problem>
          <button className="btn primary tall" disabled={busy} onClick={() => void send(pending)}>{busy ? 'Mencoba…' : 'Coba lagi'}</button>
          <button className="btn soft" disabled={busy} onClick={() => void cancelPending()}>Batalkan transaksi ini</button>
        </div>
      </div>
    );
  }

  if (stopped) {
    return (
      <div className="splash">
        <ActivateEvent key={stopped.id} event={stopped} running={catalog.events.filter((e) => e.is_active)} eventSelect={eventSelect} onDone={onRefresh} />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="splash">
        <div className="card narrow">
          <h1>Pilih event</h1>
          {catalog.events.length > 0 && (admin || catalog.events.some((e) => e.is_active)) ? (
            <>
              <p>Harga dan laporan dicatat untuk event yang dipilih di perangkat ini.</p>
              {eventSelect}
            </>
          ) : (
            <p>{admin ? 'Belum ada event. Buat event di dashboard admin booth, menu Sessions, tombol Events.' : 'Belum ada event aktif untuk akun Anda. Hubungi admin Kelana.'}</p>
          )}
        </div>
      </div>
    );
  }

  if (paying && !empty) {
    const notes = [20000, 50000, 100000, 150000, 200000, 300000, 500000, 1000000].filter((n) => n > total).slice(0, 3);
    const quick: [number, string][] = [[total, 'Uang pas'], ...notes.map((n): [number, string] => [n, digits(n)])];
    const diff = cash - total;
    const back = () => {
      setPaying(false);
      setError('');
    };
    return (
      <div className="pay">
        <section className="pay-summary" aria-label="Ringkasan">
          <button className="btn small white" onClick={back} disabled={busy}>Ubah pesanan</button>
          <p className="pay-label">Total bayar</p>
          <p className="pay-total">{rupiah(total)}</p>
          <ul>
            {itemRows(lines).map((l, n) => (
              <li key={n} className={l.addon ? 'sub' : ''}><span>{l.text}</span><b>{rupiah(l.total)}</b></li>
            ))}
          </ul>
        </section>
        <section className="pay-form" aria-label="Pembayaran">
          <Segmented options={[['tunai', 'Tunai'], ['qris', 'QRIS']]} value={method} onChange={setMethod} />
          {method === 'tunai' ? (
            <>
              <div className="row-between"><b>Uang diterima</b><output className="cash">{rupiah(cash)}</output></div>
              <div className="quick">
                {quick.map(([n, label]) => (
                  <button key={label} aria-pressed={cash === n} onClick={() => setCash(n)}>{label}</button>
                ))}
              </div>
              <div className="keypad">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', '⌫'].map((k) => (
                  <button
                    key={k}
                    aria-label={k === '⌫' ? 'Hapus angka' : k}
                    onClick={() => setCash((c) => (k === '⌫' ? Math.floor(c / 10) : Math.min(99999999, Number(`${c}${k}`))))}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <div className={`change ${diff < 0 ? 'short' : ''}`}><b>{diff < 0 ? 'Kurang' : 'Kembalian'}</b><strong>{rupiah(Math.abs(diff))}</strong></div>
              <button className="btn primary tall" disabled={diff < 0 || busy} onClick={() => void pay()}>{busy ? 'Menyimpan…' : 'Terima tunai'}</button>
            </>
          ) : (
            <>
              <div className="qris">
                {catalog.qris ? <img src={catalog.qris} alt="QRIS Kelana" /> : <p><b>Gambar QRIS belum diisi.</b><br />Admin bisa menambahkannya di menu Akun.</p>}
              </div>
              <p>Minta tamu scan lalu ketik nominal <b>{rupiah(total)}</b>. Cek notifikasi uang masuk dulu, baru lanjutkan.</p>
              <button className="btn primary tall" disabled={busy} onClick={() => void pay()}>{busy ? 'Menyimpan…' : 'Uang sudah masuk'}</button>
            </>
          )}
        </section>
      </div>
    );
  }

  const shown = products.filter((p) => p.category !== 'cetak' && (category === 'all' || p.category === category));
  const hasPrints = products.some((p) => p.category === 'cetak');
  return (
    <div className={`sell ${cartOpen ? 'cart-open' : ''}`}>
      <main className="sell-main">
        <div className="narrow-only event-row">{eventSelect}</div>
        <div className="chips">
          {([['all', 'Semua'], ...CATEGORIES.filter(([id]) => id !== 'cetak')] as [Category | 'all', string][]).map(([id, label]) => (
            <button key={id} aria-pressed={category === id} onClick={() => setCategory(id)}>{label}</button>
          ))}
        </div>
        {shown.length ? (
          <div className="tiles">
            {shown.map((p) => (
              <button key={p.id} className={`tile ${cart[p.id] ? 'picked' : ''}`} onClick={() => change(p.id, (cart[p.id] ?? 0) + 1)}>
                <ProductArt product={p} />
                <span className="tile-text"><span>{p.name}</span><b>{rupiah(p.price)}</b></span>
                {cart[p.id] ? <span key={cart[p.id]} className="badge" aria-label={`${cart[p.id]} di pesanan`}>{cart[p.id]}</span> : null}
              </button>
            ))}
          </div>
        ) : (
          <div className="empty">
            <p>{products.length ? 'Tidak ada produk di kategori ini.' : 'Belum ada produk yang dijual di event ini.'}</p>
            {!products.length && admin && <button className="btn primary" onClick={onOpenProducts}>Atur produk</button>}
          </div>
        )}
        <div className="cart-bar narrow-only">
          {hasPrints && sessions > 0 && <p className="muted center">Cetak ekstra ditambah di dalam pesanan</p>}
          <button className="btn primary tall spread" disabled={empty} onClick={() => setCartOpen(true)}>
            <span>Lihat pesanan ({count})</span><span>{rupiah(total)}</span>
          </button>
        </div>
      </main>
      <section className="cart" aria-label="Pesanan">
        <div className="row-between cart-head">
          <h1>Pesanan</h1>
          <div>
            {!empty && <button className="btn small link danger" onClick={() => setCart({})}>Kosongkan</button>}
            <button className="btn small soft narrow-only" onClick={() => setCartOpen(false)}>Tambah lagi</button>
          </div>
        </div>
        <div className="cart-lines">
          {empty && <p className="muted center">Belum ada pesanan.<br />Ketuk produk untuk menambah.</p>}
          {lines.filter((l) => l.category !== 'cetak').map((l) => (
            <div className="cart-line" key={l.id}>
              <div className="row-between"><b>{l.name}</b><b>{rupiah(l.price * l.qty)}</b></div>
              <div className="row-between">
                <span className="muted">{rupiah(l.price)} per item</span>
                <Stepper name={l.name} qty={l.qty} onChange={(qty) => change(l.id, qty)} />
              </div>
              {l.category === 'sesi' && <SessionAddons session={l} products={products} cart={cart} onChange={setCart} />}
            </div>
          ))}
        </div>
        <div className="cart-foot">
          <Problem>{error}</Problem>
          {sessions > 0 && <p className="note">{sessions} voucher booth dibuat setelah lunas</p>}
          <div className="row-between"><b>Total</b><strong key={total} className="total">{rupiah(total)}</strong></div>
          <button
            className="btn primary tall"
            disabled={empty}
            onClick={() => {
              setCash(0);
              setError('');
              setPaying(true);
            }}
          >
            Bayar
          </button>
        </div>
      </section>
    </div>
  );
};
