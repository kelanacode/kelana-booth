import React, { useState } from 'react';
import { pairBooth, unpairBooth, useStaffStart } from '../../lib/staffStart';

/** Booth Setup -> Remote. Lets staff start sessions here from the POS Scan tab. */
export const StaffStartPanel: React.FC = () => {
  const { key, name } = useStaffStart();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const paired = await pairBooth(code);
    setBusy(false);
    if (paired) setCode('');
    else setError(paired === null ? 'Server tidak terjangkau. Periksa internet, lalu coba lagi.' : 'Kode salah atau sudah lewat 15 menit. Buat kode baru di POS.');
  };

  return (
    <div className="mb-6 border-b border-pbx-secondary/40 pb-6">
      <h2 className="text-lg font-semibold text-pbx-ink">Mulai dari POS</h2>
      <p className="mt-1 max-w-xl text-sm font-semibold text-pbx-ink/75">
        Petugas scan voucher tamu di tab Scan POS, lalu sesinya langsung mulai di booth ini. Butuh internet.
      </p>
      {key ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm font-bold text-pbx-ink">Tersambung sebagai {name || 'booth'}</p>
          <button type="button" onClick={unpairBooth} className="rounded-[10px] border border-pbx-secondary bg-white px-4 py-2 text-xs font-semibold text-pbx-ink">
            Putuskan
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-sm font-semibold text-pbx-ink">
            Kode dari POS (tab Scan, Atur booth)
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABCD-2345"
              maxLength={12}
              autoComplete="off"
              className="mt-1 block h-11 w-56 rounded-[10px] border border-pbx-secondary bg-white px-3 text-base font-semibold tracking-wider text-pbx-ink"
            />
          </label>
          <button type="submit" disabled={busy || code.replace(/[^A-Z0-9]/g, '').length !== 8} className="h-11 rounded-[10px] bg-pbx-accent px-5 text-sm font-semibold text-pbx-accent-fg disabled:opacity-50">
            {busy ? 'Menyambungkan…' : 'Sambungkan'}
          </button>
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-sm font-bold text-[#c0392b]">{error}</p>}
    </div>
  );
};

export default StaffStartPanel;
