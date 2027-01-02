import React, { useCallback, useEffect, useState } from 'react';
import type { IElectronAPILocalAssetFolder } from '../../global.d';
import { listEvents, type BoothEvent } from '../../lib/events';
import { currentBoothEventId } from '../../lib/boothEvent';
import { listAdminFrameTemplates } from '../../lib/frames';
import { listGifFrames } from '../../lib/gifFrames';
import {
  onLocalAssetsSettingsChange,
  readLocalAssetsSettings,
  saveLocalAssetsSnapshot,
  writeLocalAssetsSettings,
  type LocalAssetsSettings,
} from '../../lib/localAssets';

const formatDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? '-'
    : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
};

/**
 * Booth Setup -> Offline. Downloads an event's frames and GIF frames into a
 * folder on this PC and switches the booth to read them from there, so screen
 * changes never wait on the server when the signal is poor.
 */
export const OfflineSetupPanel: React.FC = () => {
  const api = window.electronAPI?.localAssets;
  const [settings, setSettings] = useState<LocalAssetsSettings>(readLocalAssetsSettings);
  const [folders, setFolders] = useState<IElectronAPILocalAssetFolder[]>([]);
  const [root, setRoot] = useState('');
  const [events, setEvents] = useState<BoothEvent[]>([]);
  const [eventId, setEventId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const refreshFolders = useCallback(() => {
    if (!api) return;
    void api.list().then(setFolders).catch(() => setFolders([]));
  }, [api]);

  useEffect(() => {
    if (!api) return;
    refreshFolders();
    void api.root().then(setRoot).catch(() => undefined);
    listEvents()
      .then((rows) => {
        setEvents(rows);
        const active = rows.find((row) => row.is_active);
        setEventId((current) => current || currentBoothEventId() || active?.id || rows[0]?.id || '');
      })
      .catch(() => setEvents([]));
    const offSettings = onLocalAssetsSettingsChange(() => setSettings(readLocalAssetsSettings()));
    const offProgress = api.onProgress(setProgress);
    return () => {
      offSettings();
      offProgress();
    };
  }, [api, refreshFolders]);

  if (!api) {
    return (
      <p className="text-sm font-semibold text-pbx-ink/70">
        Mode lokal hanya tersedia di aplikasi booth (Electron), bukan di browser biasa.
      </p>
    );
  }

  const inUse = folders.find((folder) => folder.folder === settings.folder) ?? null;

  const download = async () => {
    setBusy(true);
    setMessage(null);
    setProgress(null);
    try {
      const event = events.find((row) => row.id === eventId) ?? null;
      // Straight from the server (these admin lists never read the local folder).
      const [frames, gifFrames] = await Promise.all([listAdminFrameTemplates(), listGifFrames()]);
      const result = await saveLocalAssetsSnapshot(
        event ? { id: event.id, name: event.name } : null,
        frames.filter((frame) => frame.enabled).map(({ enabled: _enabled, ...frame }) => frame),
        gifFrames.filter((frame) => frame.is_active),
      );
      writeLocalAssetsSettings({ folder: result.folder });
      refreshFolders();
      setMessage({
        kind: result.failed > 0 ? 'error' : 'ok',
        text:
          `${result.frames} frame dan ${result.gifFrames} GIF frame tersimpan (${result.saved} gambar).` +
          (result.failed > 0 ? ` ${result.failed} gambar gagal diunduh dan tetap diambil dari server.` : ''),
      });
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Gagal mengunduh aset.' });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const remove = async (folder: string) => {
    if (!window.confirm(`Hapus folder "${folder}" dari PC ini?`)) return;
    try {
      await api.remove(folder);
      if (settings.folder === folder) writeLocalAssetsSettings({ folder: null, enabled: false });
      refreshFolders();
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Gagal menghapus folder.' });
    }
  };

  return (
    <div className="grid gap-5">
      <div>
        <h2 className="text-lg font-black uppercase tracking-[-0.02em] text-pbx-ink">Mode lokal</h2>
        <p className="mt-1 text-sm font-semibold text-pbx-ink/75">
          Frame dan GIF frame dibaca dari folder event di PC ini, bukan diambil dari server setiap pindah layar.
          Upload hasil foto dan galeri tetap memakai internet seperti biasa.
        </p>
      </div>

      <label
        className={`flex items-center gap-4 rounded-[12px] border-[3px] p-4 ${
          settings.enabled ? 'border-pbx-accent bg-pbx-paper' : 'border-pbx-line bg-white'
        } ${inUse ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
      >
        <input
          type="checkbox"
          className="h-5 w-5 accent-pbx-accent"
          checked={settings.enabled && Boolean(inUse)}
          disabled={!inUse}
          onChange={(event) => writeLocalAssetsSettings({ enabled: event.target.checked })}
        />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-black uppercase tracking-[0.12em] text-pbx-ink">Pakai aset lokal</div>
          <p className="mt-0.5 text-xs font-semibold text-pbx-ink/75">
            {inUse
              ? `Folder: ${inUse.eventName} · ${inUse.frameCount} frame · ${inUse.gifFrameCount} GIF frame · diunduh ${formatDate(inUse.savedAt)}`
              : 'Unduh aset sebuah event dulu di bawah.'}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-[0.6rem] font-black uppercase tracking-[0.14em] ${
            settings.enabled && inUse ? 'bg-pbx-accent text-pbx-accent-fg' : 'bg-pbx-tint text-pbx-secondary-strong'
          }`}
        >
          {settings.enabled && inUse ? 'On' : 'Off'}
        </span>
      </label>

      <div className="rounded-[12px] border-[3px] border-pbx-line bg-white p-4">
        <div className="text-sm font-black uppercase tracking-[0.12em] text-pbx-ink">Unduh aset event</div>
        <p className="mt-1 text-xs font-semibold text-pbx-ink/75">
          Menyimpan semua frame dan GIF frame yang sedang aktif untuk tamu. Kalau frame diubah di admin, unduh ulang.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <select
            value={eventId}
            onChange={(event) => setEventId(event.target.value)}
            disabled={busy}
            className="min-w-[220px] flex-1 rounded-[10px] border-[3px] border-pbx-secondary bg-white px-3 py-2 text-sm font-bold text-pbx-ink"
          >
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.name}
                {event.is_active ? ' (aktif)' : ''}
              </option>
            ))}
            <option value="">Tanpa event</option>
          </select>
          <button
            type="button"
            onClick={() => void download()}
            disabled={busy}
            className="rounded-[10px] border-[3px] border-pbx-accent bg-pbx-accent px-4 py-2 text-sm font-black uppercase tracking-[0.12em] text-pbx-accent-fg disabled:opacity-60"
          >
            {busy
              ? progress && progress.total > 0
                ? `Mengunduh ${progress.done} / ${progress.total}`
                : 'Menyiapkan…'
              : 'Unduh ke PC'}
          </button>
        </div>
        {message && (
          <p className={`mt-3 text-xs font-bold ${message.kind === 'ok' ? 'text-emerald-700' : 'text-red-700'}`}>
            {message.text}
          </p>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <div className="text-sm font-black uppercase tracking-[0.12em] text-pbx-ink">Folder di PC ini</div>
          <button
            type="button"
            onClick={() => void api.open(null)}
            className="rounded-[10px] border-[3px] border-pbx-secondary bg-pbx-paper px-3 py-1.5 text-xs font-black uppercase tracking-[0.12em] text-pbx-ink"
          >
            Buka folder
          </button>
        </div>
        {root && <p className="mb-3 break-all text-xs font-semibold text-pbx-ink/60">{root}</p>}
        {folders.length === 0 ? (
          <p className="text-xs font-semibold text-pbx-ink/60">Belum ada aset event yang diunduh.</p>
        ) : (
          <ul className="grid gap-2">
            {folders.map((folder) => {
              const active = folder.folder === settings.folder;
              return (
                <li
                  key={folder.folder}
                  className={`flex flex-wrap items-center gap-3 rounded-[12px] border-[3px] p-3 ${
                    active ? 'border-pbx-accent bg-pbx-paper' : 'border-pbx-line bg-white'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-black text-pbx-ink">
                      {folder.eventName}
                      {active && <span className="ml-2 text-[0.65rem] uppercase text-pbx-accent-strong">dipakai</span>}
                    </div>
                    <div className="text-xs font-semibold text-pbx-ink/70">
                      {folder.frameCount} frame · {folder.gifFrameCount} GIF frame · {formatDate(folder.savedAt)} ·{' '}
                      {folder.folder}
                    </div>
                  </div>
                  {!active && (
                    <button
                      type="button"
                      onClick={() => writeLocalAssetsSettings({ folder: folder.folder })}
                      className="rounded-[10px] border-[3px] border-pbx-accent px-3 py-1.5 text-xs font-black uppercase tracking-[0.12em] text-pbx-accent-strong"
                    >
                      Pakai
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void api.open(folder.folder)}
                    className="rounded-[10px] border-[3px] border-pbx-secondary px-3 py-1.5 text-xs font-black uppercase tracking-[0.12em] text-pbx-ink"
                  >
                    Buka
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(folder.folder)}
                    className="rounded-[10px] border-[3px] border-red-300 px-3 py-1.5 text-xs font-black uppercase tracking-[0.12em] text-red-700"
                  >
                    Hapus
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

export default OfflineSetupPanel;
