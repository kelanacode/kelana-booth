import { useState } from 'react';
import { CATEGORIES, messageOf, productsFor, saveOverride, saveProduct, type Catalog, type Category, type EventProduct } from '../lib/data';
import { rupiah } from '../lib/format';
import { shrinkImage } from '../lib/image';
import { ProductArt } from '../ProductArt';
import { AmountInput, Problem, Segmented } from '../ui';

type Draft = Omit<EventProduct, 'id' | 'price'> & { id: string | null; price: number | null };
const NEW: Draft = { id: null, name: '', category: 'sesi', price: null, basePrice: 0, is_active: true, image: null };

export const ProductsScreen = ({ catalog, eventId, onChanged }: { catalog: Catalog; eventId?: string; onChanged: () => Promise<void> }) => {
  const [scope, setScope] = useState(eventId ?? '');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const products = productsFor(catalog, scope || null);
  const scopeName = catalog.events.find((e) => e.id === scope)?.name;
  const edit = (next: Draft | null) => {
    setDraft(next);
    setError('');
    setSaved('');
  };
  const list = (category: Category) => {
    const rows = products.filter((p) => p.category === category);
    return rows.length ? (
      <div className="product-list">
        {rows.map((p) => (
          <button key={p.id} className={`${draft?.id === p.id ? 'picked' : ''} ${p.is_active ? '' : 'off'}`} onClick={() => edit(p)}>
            <ProductArt product={p} />
            <span className="grow"><span>{p.name}</span><b>{rupiah(p.price)}</b>{p.price !== p.basePrice && <small>Biasanya {rupiah(p.basePrice)}</small>}</span>
            <em>{p.is_active ? 'Ubah' : 'Disembunyikan'}</em>
          </button>
        ))}
      </div>
    ) : null;
  };
  const put = (patch: Partial<Draft>) => draft && edit({ ...draft, ...patch });

  const save = async () => {
    if (!draft || !draft.price) return;
    setBusy(true);
    setError('');
    try {
      const base = catalog.products.find((p) => p.id === draft.id);
      const ofEvent = Boolean(scope && base);
      await saveProduct(draft.id, {
        name: draft.name.trim(),
        category: draft.category,
        image: draft.image,
        price: ofEvent ? base!.price : draft.price,
        is_active: ofEvent ? base!.is_active : draft.is_active,
      });
      if (ofEvent) {
        await saveOverride({
          event_id: scope,
          product_id: base!.id,
          price: draft.price === base!.price ? null : draft.price,
          is_active: draft.is_active === base!.is_active ? null : draft.is_active,
        });
      }
      await onChanged();
      setDraft(null);
      setSaved(`${draft.name.trim()} tersimpan.`);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  const pickImage = async (file?: File) => {
    if (!file) return;
    try {
      put({ image: await shrinkImage(file, 480, 'image/jpeg', 150_000) });
    } catch {
      setError('Gambar itu tidak bisa dibaca. Coba JPG atau PNG lain.');
    }
  };

  return (
    <div className={`products ${draft ? 'editing' : ''}`}>
      <main>
        <div className="row-between">
          <h1>Produk</h1>
          <button className="btn primary" onClick={() => edit(NEW)}>Tambah produk</button>
        </div>
        <label className="scope">
          Harga untuk
          <select value={scope} onChange={(e) => { setScope(e.target.value); edit(null); }}>
            <option value="">Harga biasa (semua event)</option>
            {catalog.events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </label>
        {saved && <p className="note" role="status">{saved}</p>}
        {!products.length && <p className="empty">Belum ada produk. Tekan Tambah produk untuk mulai.</p>}
        {CATEGORIES.map(([category, label]) => {
          const addons = category === 'sesi' ? list('cetak') : null;
          const rows = list(category);
          return category !== 'cetak' && (rows || addons) ? (
            <section key={category}>
              <h2>{label}</h2>
              {rows}
              {category === 'sesi' && (
                <div className="sub-products">
                  <div className="row-between"><h3>Add-on untuk tiap sesi</h3><button className="btn small white" onClick={() => edit({ ...NEW, category: 'cetak' })}>Tambah add-on</button></div>
                  {addons ?? <p className="muted">Belum ada. Contohnya cetak ekstra.</p>}
                </div>
              )}
            </section>
          ) : null;
        })}
      </main>
      {draft && (
        <form className="product-form" aria-label="Ubah produk" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <div className="row-between">
            <h2>{draft.id ? 'Ubah produk' : 'Produk baru'}</h2>
            <button type="button" className="btn small soft" onClick={() => edit(null)}>Batal</button>
          </div>
          <div className="photo">
            <ProductArt product={draft} />
            <label className="btn small soft">{draft.image ? 'Ganti foto' : 'Tambah foto'}<input type="file" accept="image/*" onChange={(e) => { void pickImage(e.target.files?.[0]); e.target.value = ''; }} /></label>
            {draft.image && <button type="button" className="btn small link" onClick={() => put({ image: null })}>Hapus foto</button>}
          </div>
          <label className="field">Nama produk<input value={draft.name} maxLength={80} required onChange={(e) => put({ name: e.target.value })} /></label>
          <div>
            <AmountInput big label={draft.id && scopeName ? `Harga di ${scopeName} (Rp)` : 'Harga biasa (Rp)'} value={draft.price} onChange={(price) => put({ price })} />
            {draft.id && scope && draft.price !== draft.basePrice && (
              <div className="row-between base-price"><span>Harga biasa {rupiah(draft.basePrice)}</span><button type="button" className="btn small link" onClick={() => put({ price: draft.basePrice })}>Pakai harga biasa</button></div>
            )}
          </div>
          <div className="field">Kategori<Segmented options={CATEGORIES} value={draft.category} onChange={(category: Category) => put({ category })} /></div>
          {draft.category === 'sesi' && <p className="note">Tiap 1 terjual, dibuat 1 voucher booth</p>}
          {draft.category === 'cetak' && <p className="note">Muncul di bawah tiap sesi foto, tidak bisa dibeli sendiri. Tiap 1 terjual, booth mencetak 1 lembar lebih banyak</p>}
          <button type="button" role="switch" aria-checked={draft.is_active} className="switch" onClick={() => put({ is_active: !draft.is_active })}>
            <span><b>Tampil di kasir</b><small>{draft.id && scopeName ? `Hanya untuk ${scopeName}` : 'Matikan kalau stok habis'}</small></span><i />
          </button>
          <Problem>{error}</Problem>
          <button className="btn primary tall" disabled={busy || !draft.name.trim() || !draft.price}>{busy ? 'Menyimpan…' : draft.id ? 'Simpan' : 'Tambah ke kasir'}</button>
        </form>
      )}
    </div>
  );
};
