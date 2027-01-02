import { useCallback, useEffect, useState } from 'react';
import { loadStaff, messageOf, saveQris, staffAction, supabase, type Staff } from '../lib/data';
import { shrinkImage } from '../lib/image';
import { Dialog, Problem, Segmented } from '../ui';

const ROLE = { admin: 'Admin', cashier: 'Kasir' } as const;

export const SettingsScreen = ({ me, qris, onChanged }: { me: Staff; qris: string | null; onChanged: () => Promise<void> }) => (
  <div className="settings">
    <section className="card">
      <div className="row-between">
        <div><h1>{me.name}</h1><p className="muted">{ROLE[me.role]} · {me.email}</p></div>
        <button className="btn soft" onClick={() => void supabase.auth.signOut({ scope: 'local' })}>Keluar</button>
      </div>
    </section>
    {me.role === 'admin' && <><QrisCard qris={qris} onChanged={onChanged} /><StaffCard me={me} /></>}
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
      <p className="muted">Gambar ini tampil di kasir saat tamu memilih bayar QRIS. Pastikan kode QR-nya jelas dan bisa discan.</p>
      {qris && <img className="qris-preview" src={qris} alt="QRIS yang dipakai sekarang" />}
      <Problem>{error}</Problem>
      <label className={`btn ${qris ? 'soft' : 'primary'}`}>{busy ? 'Menyimpan…' : qris ? 'Ganti gambar QRIS' : 'Upload gambar QRIS'}<input type="file" accept="image/*" disabled={busy} onChange={(e) => { void save(e.target.files?.[0]); e.target.value = ''; }} /></label>
    </section>
  );
};

const StaffCard = ({ me }: { me: Staff }) => {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState<Staff | null>(null);
  const [busyId, setBusyId] = useState('');
  const refresh = useCallback(() => loadStaff().then(setStaff, (e) => setError(messageOf(e))), []);
  useEffect(() => void refresh(), [refresh]);
  const toggle = async (row: Staff) => {
    setBusyId(row.user_id);
    setError('');
    try {
      await staffAction({ action: 'active', userId: row.user_id, active: !row.active });
      await refresh();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusyId('');
    }
  };
  return (
    <section className="card">
      <div className="row-between"><h2>Akun tim</h2><button className="btn primary" onClick={() => setAdding(true)}>Tambah akun</button></div>
      <Problem>{error}</Problem>
      <ul className="staff">
        {staff.map((row) => (
          <li key={row.user_id} className={row.active ? '' : 'off'}>
            <div><b>{row.name}</b><small>{ROLE[row.role]} · {row.email}{row.active ? '' : ' · nonaktif'}</small></div>
            <div>
              <button className="btn small link" onClick={() => setResetting(row)}>Ganti password</button>
              {row.user_id !== me.user_id && <button className={`btn small link ${row.active ? 'danger' : ''}`} disabled={busyId === row.user_id} onClick={() => void toggle(row)}>{row.active ? 'Nonaktifkan' : 'Aktifkan'}</button>}
            </div>
          </li>
        ))}
      </ul>
      {adding && <AddDialog onClose={() => setAdding(false)} onDone={() => { setAdding(false); void refresh(); }} />}
      {resetting && <PasswordDialog staff={resetting} onClose={() => setResetting(null)} />}
    </section>
  );
};

const AddDialog = ({ onClose, onDone }: { onClose: () => void; onDone: () => void }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Staff['role']>('cashier');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialog title="Tambah akun" closeLabel="Batal" onClose={onClose}>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        staffAction({ action: 'create', name, email, password, role }).then(onDone, (err) => { setError(messageOf(err)); setBusy(false); });
      }}>
        <label className="field">Nama<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Email untuk login<input required type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field">Password (minimal 8 karakter)<input required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <div className="field">Peran<Segmented options={[['cashier', 'Kasir'], ['admin', 'Admin']]} value={role} onChange={setRole} /></div>
        <p className="muted">{role === 'admin' ? 'Admin bisa mengubah harga, membatalkan transaksi, dan membuka dashboard booth.' : 'Kasir hanya bisa jualan, melihat rekap, dan tutup kasir.'}</p>
        <Problem>{error}</Problem>
        <button className="btn primary tall" disabled={busy}>{busy ? 'Menyimpan…' : 'Buat akun'}</button>
      </form>
    </Dialog>
  );
};

const PasswordDialog = ({ staff, onClose }: { staff: Staff; onClose: () => void }) => {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialog title="Ganti password" closeLabel="Batal" subtitle={staff.name} onClose={onClose}>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        staffAction({ action: 'password', userId: staff.user_id, password }).then(onClose, (err) => { setError(messageOf(err)); setBusy(false); });
      }}>
        <label className="field">Password baru (minimal 8 karakter)<input required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <Problem>{error}</Problem>
        <button className="btn primary tall" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan password'}</button>
      </form>
    </Dialog>
  );
};
