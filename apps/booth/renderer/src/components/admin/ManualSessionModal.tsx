import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from './Modal';
import { IconPlus, IconUpload } from './AdminIcons';
import { createManualSession, type ManualSessionResult } from '../../lib/sessions';
import { MANUAL_MAX_PHOTOS, startManualFromFiles } from '../../lib/manualSession';
import type { BoothEvent } from '../../lib/events';
import { generateQrDataUrl } from '../../utils/qr';

interface ManualSessionModalProps {
  open: boolean;
  events: BoothEvent[];
  /** Event preselected in the picker (the active one). */
  defaultEventId: string | null;
  onClose: () => void;
  /** Called once a session was created, so the list can refresh. */
  onCreated: () => void;
}

const formatSize = (bytes: number): string =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * Admin: new session by hand. Works from a phone: the file picker opens the
 * phone's photo gallery (or camera), the photos go to the gallery like a booth
 * session's, and the guest gets the link / QR of their download page.
 */
export const ManualSessionModal: React.FC<ManualSessionModalProps> = ({
  open,
  events,
  defaultEventId,
  onClose,
  onCreated,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [eventId, setEventId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ManualSessionResult | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Fresh form every time the modal opens.
  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setEventId(defaultEventId ?? '');
    setBusy(false);
    setProgress(null);
    setError(null);
    setResult(null);
    setQr(null);
    setCopied(false);
  }, [open, defaultEventId]);

  useEffect(() => {
    if (!result) return;
    let alive = true;
    generateQrDataUrl(result.galleryUrl, 320)
      .then((url) => alive && setQr(url))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [result]);

  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const totalSize = files.reduce((sum, file) => sum + file.size, 0);

  const addFiles = (picked: FileList | null) => {
    if (!picked) return;
    const accepted = Array.from(picked).filter((file) => /^image\//.test(file.type) || file.type === 'video/mp4');
    setFiles((current) => [...current, ...accepted]);
    // Lets the same photo be picked again after removing it.
    if (inputRef.current) inputRef.current.value = '';
  };

  const submit = async () => {
    if (busy || files.length === 0) return;
    setBusy(true);
    setError(null);
    setProgress({ done: 0, total: files.length });
    try {
      const created = await createManualSession(files, {
        eventId: eventId || null,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      setResult(created);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat sesi.');
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.galleryUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Salin tautan ini:', result.galleryUrl);
    }
  };

  const close = () => {
    if (busy) return; // never abandon an upload halfway
    onClose();
  };

  return (
    <Modal open={open} title={result ? 'Sesi dibuat' : 'Buat sesi manual'} onClose={close} width="560px">
      {result ? (
        <div className="grid gap-4 text-center">
          <p className="text-sm text-pbx-ui-ink-soft">
            {result.uploaded} foto tersimpan. Minta tamu scan QR ini, atau kirim tautannya, untuk mengunduh foto.
          </p>
          {result.failed.length > 0 && (
            <p className="rounded-lg border border-pbx-ui-warn/30 bg-pbx-ui-warn/10 px-3 py-2 text-sm text-pbx-ui-warn">
              {result.failed.length} foto gagal diunggah ({result.failed.join(', ')}). Sesi tetap dibuat; kirim ulang dari
              daftar sesi.
            </p>
          )}
          <div className="mx-auto rounded-xl bg-white p-2">
            {qr ? <img src={qr} alt="QR galeri sesi" width={240} height={240} /> : <div className="h-[240px] w-[240px]" />}
          </div>
          <code className="break-all rounded-lg bg-pbx-ui-fill px-3 py-2 text-xs text-pbx-ui-ink">{result.galleryUrl}</code>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              onClick={() => void copyLink()}
              className="rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-4 py-2 text-sm font-medium text-pbx-ui-ink transition hover:bg-pbx-ui-fill"
            >
              {copied ? 'Tersalin' : 'Salin tautan'}
            </button>
            <a
              href={result.galleryUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-4 py-2 text-sm font-medium text-pbx-ui-ink transition hover:bg-pbx-ui-fill"
            >
              Buka galeri
            </a>
            <button
              onClick={() => {
                setResult(null);
                setFiles([]);
                setProgress(null);
              }}
              className="rounded-full bg-pbx-ui-hi px-4 py-2 text-sm font-bold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong"
            >
              Buat sesi lain
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4">
          <p className="text-sm text-pbx-ui-ink-soft">
            Pilih foto dari galeri HP atau folder PC, lalu lanjut seperti di booth: pilih frame, atur foto, pilih filter
            dan GIF. Foto pertama masuk ke slot pertama (maksimal {MANUAL_MAX_PHOTOS} foto).
          </p>

          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/mp4"
            multiple
            hidden
            onChange={(event) => addFiles(event.target.files)}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="flex min-h-16 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-pbx-ui-line-strong bg-pbx-ui-fill px-4 py-3 text-base font-semibold text-pbx-ui-ink transition hover:bg-pbx-ui-fill disabled:opacity-50"
          >
            <IconPlus className="h-5 w-5" />
            {files.length === 0 ? 'Pilih foto' : 'Tambah foto'}
          </button>

          {files.length > 0 && (
            <>
              <p className="text-xs text-pbx-ui-ink-muted">
                {files.length} file · {formatSize(totalSize)}
              </p>
              <div className="grid max-h-60 grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-5">
                {files.map((file, index) => (
                  <div key={`${file.name}-${index}`} className="relative aspect-square overflow-hidden rounded-lg bg-pbx-ui-fill">
                    {file.type.startsWith('image/') ? (
                      <img src={previews[index]} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-xs font-bold text-pbx-ui-ink-soft">VIDEO</div>
                    )}
                    {!busy && (
                      <button
                        type="button"
                        aria-label="Hapus foto"
                        onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                        className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-sm font-black text-white"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}

          <label className="grid gap-1.5 text-sm text-pbx-ui-ink-soft">
            Event
            <select
              value={eventId}
              disabled={busy}
              onChange={(event) => setEventId(event.target.value)}
              className="rounded-lg border border-pbx-ui-line bg-pbx-ui-raised px-3 py-2.5 text-sm text-pbx-ui-ink focus:outline-none disabled:opacity-50"
            >
              <option value="">Tanpa event</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </select>
          </label>

          {busy && progress && (
            <div>
              <div className="h-2 overflow-hidden rounded-full bg-pbx-ui-fill">
                <div
                  className="h-full rounded-full bg-pbx-ui-hi transition-all"
                  style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-pbx-ui-ink-soft">
                Mengunggah {progress.done} / {progress.total}… jangan tutup halaman ini.
              </p>
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-pbx-ui-danger/40 bg-pbx-ui-danger/10 px-3 py-2 text-sm text-pbx-ui-danger">{error}</p>
          )}

          <button
            type="button"
            disabled={busy || files.length === 0}
            onClick={() => {
              setBusy(true);
              setError(null);
              setProgress({ done: 0, total: files.length });
              startManualFromFiles(files, eventId || null, (done, total) => setProgress({ done, total }))
                .then(() => {
                  setBusy(false);
                  onClose();
                })
                .catch((err) => {
                  setBusy(false);
                  setProgress(null);
                  setError(err instanceof Error ? err.message : 'Foto gagal disiapkan.');
                });
            }}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-pbx-ui-hi px-5 py-3 text-sm font-bold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong disabled:opacity-50"
          >
            {busy && progress
              ? `Menyiapkan foto… ${progress.done}/${progress.total}`
              : `Lanjut: pilih frame${files.length > 0 ? ` (${files.length} foto)` : ''}`}
          </button>
          <button
            type="button"
            disabled={busy || files.length === 0}
            onClick={() => void submit()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-5 py-2.5 text-sm font-medium text-pbx-ui-ink transition hover:bg-pbx-ui-fill disabled:opacity-50"
          >
            <IconUpload className="h-4 w-4" />
            {busy ? 'Mengunggah…' : 'Unggah saja, tanpa frame'}
          </button>
        </div>
      )}
    </Modal>
  );
};

export default ManualSessionModal;
