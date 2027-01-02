import { useState } from 'react';
import { messageOf, saveQris, saveWhatsapp, supabase, type Staff } from '../lib/data';
import { localPhone, normalPhone } from '../lib/format';
import { shrinkImage } from '../lib/image';
import { Problem } from '../ui';

const ROLE = { admin: 'Admin', cashier: 'Kasir' } as const;

export const SettingsScreen = ({ me, qris, whatsapp, onChanged }: { me: Staff; qris: string | null; whatsapp: string | null; onChanged: () => Promise<void> }) => (
  <div className="settings">
    <section className="card">
      <div className="row-between">
        <div><h1>{me.name}</h1><p className="muted">{ROLE[me.role]} · {me.email}</p></div>
        <button className="btn soft" onClick={() => void supabase.auth.signOut({ scope: 'local' })}>Keluar</button>
      </div>
    </section>
    {me.role === 'admin' && (
      <>
        <QrisCard qris={qris} onChanged={onChanged} />
        <WhatsappCard whatsapp={whatsapp} onChanged={onChanged} />
        <section className="card">
          <h2>Akun tim</h2>
          <p className="muted">Tambah kasir, ganti password, dan nonaktifkan akun dari admin booth.</p>
          <a className="btn soft" style={{ width: 'fit-content' }} href="https://booth.ruangkelana.com/admin/accounts" target="_blank" rel="noreferrer">Buka admin booth</a>
        </section>
      </>
    )}
  </div>
);

const QrisCard = ({ qris, onChanged }: { qris: string | null; onChanged: () => Promise<void> }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      let image: string;
      try {
        image = await shrinkImage(file, 1000, 'image/jpeg', 600_000);
      } catch {
        setError('Gambar itu tidak bisa dibaca. Coba JPG atau PNG lain.');
        return;
      }
      await saveQris(image);
      await onChanged();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card">
      <h2>QRIS</h2>
      <p className="muted">Gambar ini tampil di kasir dan di halaman PO saat tamu membayar. Pastikan kode QR-nya jelas dan bisa discan.</p>
      {qris && <img className="qris-preview" src={qris} alt="QRIS yang dipakai sekarang" />}
      <Problem>{error}</Problem>
      <label className={`btn ${qris ? 'soft' : 'primary'}`}>{busy ? 'Menyimpan…' : qris ? 'Ganti gambar QRIS' : 'Upload gambar QRIS'}<input type="file" accept="image/*" disabled={busy} onChange={(e) => { void save(e.target.files?.[0]); e.target.value = ''; }} /></label>
    </section>
  );
};

const WhatsappCard = ({ whatsapp, onChanged }: { whatsapp: string | null; onChanged: () => Promise<void> }) => {
  const [value, setValue] = useState(whatsapp ? localPhone(whatsapp) : '');
  const [state, setState] = useState<'idle' | 'busy' | 'saved'>('idle');
  const [error, setError] = useState('');
  const save = async () => {
    const phone = normalPhone(value);
    setError('');
    if (!/^62\d{8,13}$/.test(phone)) return setError('Nomor belum benar. Contoh: 0812 3456 7890.');
    setState('busy');
    try {
      await saveWhatsapp(phone);
      await onChanged();
      setState('saved');
    } catch (e) {
      setError(messageOf(e));
      setState('idle');
    }
  };
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h2>WhatsApp untuk PO</h2>
      <p className="muted">Dipakai tamu untuk bertanya kalau PO-nya bermasalah. Bukti bayar di-upload di halaman PO, bukan ke sini.</p>
      <label className="field">Nomor WhatsApp<input inputMode="tel" autoComplete="off" placeholder="0812 3456 7890" value={value} onChange={(e) => { setValue(e.target.value); setState('idle'); }} /></label>
      <Problem>{error}</Problem>
      <button className="btn primary" style={{ width: 'fit-content' }} disabled={state === 'busy'}>{state === 'busy' ? 'Menyimpan…' : state === 'saved' ? 'Tersimpan' : 'Simpan nomor'}</button>
    </form>
  );
};
