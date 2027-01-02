import React, { useCallback, useEffect, useState } from 'react';
import { refreshActiveEvents, resolveBoothEvent, useBoothEvent } from '../../lib/boothEvent';

/** Booth Setup -> Event. Per-device: the event this booth's sessions and vouchers belong to. */
export const EventSetupPanel: React.FC = () => {
  const chosenId = useBoothEvent((state) => state.chosenId);
  const active = useBoothEvent((state) => state.active);
  const choose = useBoothEvent((state) => state.choose);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setFailed(!(await refreshActiveEvents()));
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const events = active ?? [];
  const currentId = resolveBoothEvent(chosenId, active);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black uppercase tracking-[-0.02em] text-pbx-ink">Event booth ini</h2>
          <p className="mt-1 max-w-xl text-sm font-semibold text-pbx-ink/75">
            Foto dari booth ini masuk ke event yang dipilih, dan hanya voucher event itu (atau voucher tanpa event)
            yang diterima. Pilihan ini hanya berlaku di perangkat ini.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void reload()}
          disabled={loading}
          className="rounded-[10px] border-[3px] border-pbx-secondary bg-white px-4 py-2 text-xs font-black uppercase tracking-[0.12em] text-pbx-ink disabled:opacity-60"
        >
          {loading ? 'Memuat…' : 'Muat ulang'}
        </button>
      </div>

      {failed && (
        <p role="alert" className="text-sm font-bold text-[#c0392b]">
          Daftar event gagal dimuat. {active ? 'Yang tampil adalah daftar terakhir.' : 'Periksa internet lalu muat ulang.'}
        </p>
      )}
      {!currentId && events.length > 1 && (
        <p role="alert" className="text-sm font-bold text-[#b3541e]">
          Ada {events.length} event aktif. Pilih satu dulu supaya foto booth ini tercatat ke event yang benar.
        </p>
      )}
      {!loading && !failed && events.length === 0 && (
        <p className="text-sm font-semibold text-pbx-ink/75">
          Belum ada event aktif. Aktifkan event di admin → Sessions → Events.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2" role="radiogroup" aria-label="Event booth ini">
        {events.map((event) => {
          const selected = event.id === currentId;
          return (
            <button
              key={event.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => choose(event.id)}
              className={`rounded-[14px] border-[4px] bg-pbx-paper p-4 text-left transition-all ${
                selected ? 'border-pbx-accent' : 'border-pbx-secondary hover:border-pbx-accent'
              }`}
            >
              <div className="break-words text-base font-black text-pbx-ink">{event.name}</div>
              <div
                className={`mt-3 inline-block rounded-full px-3 py-1 text-[0.65rem] font-black uppercase tracking-[0.14em] ${
                  selected ? 'bg-pbx-accent text-pbx-accent-fg' : 'bg-pbx-tint text-pbx-secondary-strong'
                }`}
              >
                {selected ? (chosenId === event.id ? 'Dipilih' : 'Otomatis') : 'Pilih'}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default EventSetupPanel;
