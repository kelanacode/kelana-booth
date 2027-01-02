import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BoothsDialog, StartAtBooth } from '../Booths';
import { FramePreview } from '../FramePicker';
import { messageOf, type PosEvent } from '../lib/data';
import { dayAndClock, voucherCode, wibDate, wibDay, wibRange } from '../lib/format';
import { arrival, checkVoucher, makeReader, readCode, type VoucherCheck } from '../lib/scan';
import { Problem } from '../ui';

const PAUSE_MS = 140;
const CAMERA_ERRORS: Record<string, string> = {
  NotAllowedError: 'Izin kamera ditolak. Buka pengaturan situs di browser, izinkan kamera, lalu coba lagi.',
  NotFoundError: 'Kamera tidak ditemukan di perangkat ini. Ketik kodenya di bawah.',
  NotReadableError: 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu coba lagi.',
};

interface Props {
  event?: PosEvent;
  eventSelect: ReactNode;
  /** Events this account can switch to. */
  choices: PosEvent[];
  admin: boolean;
  onEvent: (id: string) => void;
}
export const ScanScreen = ({ event, eventSelect, choices, admin, onEvent }: Props) => {
  const video = useRef<HTMLVideoElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [cameraError, setCameraError] = useState('');
  const [ready, setReady] = useState(false);
  const [typed, setTyped] = useState('');
  const [code, setCode] = useState('');
  const [result, setResult] = useState<VoucherCheck | null>(null);
  const [error, setError] = useState('');
  const [hint, setHint] = useState('');
  const [started, setStarted] = useState('');
  const [setup, setSetup] = useState(false);
  const eventId = event?.id;
  // The camera stays on behind a result, so the next guest is read at once.
  const resting = useRef(false);
  resting.current = Boolean(code);

  const look = useCallback(async (found: string, at: string) => {
    resting.current = true;
    setCode(found);
    setResult(null);
    setError('');
    setStarted('');
    setHint('');
    navigator.vibrate?.(60);
    try {
      setResult(await checkVoucher(at, found));
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);
  const next = () => {
    setCode('');
    setTyped('');
    setResult(null);
    setError('');
  };

  useEffect(() => {
    if (!eventId) return;
    let alive = true;
    let stream: MediaStream | null = null;
    let timer = 0;
    const stop = () => {
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      window.clearTimeout(timer);
    };
    const start = async () => {
      setCameraError('');
      setReady(false);
      try {
        if (!navigator.mediaDevices) throw new DOMException('', 'NotFoundError');
        const [read, opened] = await Promise.all([
          makeReader(),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }),
        ]);
        stream = opened;
        const box = video.current;
        if (!alive || !box || document.hidden) return stop();
        box.srcObject = opened;
        await box.play();
        setReady(true);
        const tick = async () => {
          if (!alive || !stream) return;
          if (!resting.current) {
            const text = await read(box).catch(() => null);
            if (text && alive && !resting.current) {
              const found = readCode(text);
              if (found) void look(found, eventId);
              else setHint('QR ini bukan voucher Kelana.');
            }
          }
          timer = window.setTimeout(tick, PAUSE_MS);
        };
        void tick();
      } catch (e) {
        stop();
        if (alive && (e as Error).name !== 'AbortError') setCameraError(CAMERA_ERRORS[(e as Error).name] ?? 'Kamera tidak bisa dibuka. Ketik kodenya di bawah, atau coba lagi.');
      }
    };
    // Phones cut the camera of a page in the background; open it again afterwards.
    const onVisible = () => {
      stop();
      if (!document.hidden) void start();
    };
    void start();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      stop();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [eventId, attempt, look]);

  // Another event: what was on screen belongs to the one before.
  const last = useRef(eventId);
  useEffect(() => {
    if (last.current === eventId) return;
    last.current = eventId;
    if (code && eventId) void look(code, eventId);
  }, [eventId, code, look]);

  if (!event) return <div className="splash"><div className="card narrow"><h1>Pilih event</h1><p>Voucher dicek untuk satu event.</p>{eventSelect}</div></div>;
  const typedCode = readCode(typed);
  return (
    <main className="scan">
      <div className="narrow-only">{eventSelect}</div>
      <div className="row-between"><div><small className="muted">Scan voucher untuk</small><h1>{event.name}</h1></div>{admin && <button className="btn white" onClick={() => setSetup(true)}>Atur booth</button>}</div>
      <div className="scan-view" hidden={Boolean(code)}>
        <video ref={video} playsInline muted />
        {cameraError ? (
          <div className="scan-off"><p role="alert">{cameraError}</p><button className="btn white" onClick={() => setAttempt((n) => n + 1)}>Coba lagi</button></div>
        ) : !ready ? <div className="scan-off"><p role="status">Membuka kamera…</p></div> : <i className="scan-guide" aria-hidden="true" />}
      </div>
      {code ? (
        <>
          {result ? (
            <Result result={result} code={code} started={started} switchable={choices.some((e) => e.id === result.event_id)} onSwitch={onEvent}>
              {result.status === 'ok' && !started && <StartAtBooth key={code} eventId={event.id} code={code} admin={admin} onStarted={setStarted} onSetup={() => setSetup(true)} />}
            </Result>
          ) : error ? (
            <><Problem>{error}</Problem><button className="btn white tall" onClick={() => void look(code, event.id)}>Cek lagi {voucherCode(code)}</button></>
          ) : <p className="empty" role="status">Mengecek {voucherCode(code)}…</p>}
          <button className={`btn tall scan-next ${result?.status === 'ok' && !started ? 'white' : 'primary'}`} onClick={next}>Scan berikutnya</button>
        </>
      ) : (
        <>
          <p className="scan-hint" role="status">{hint || 'Arahkan kamera ke QR voucher tamu. Voucher tidak terpakai saat dicek.'}</p>
          <form className="scan-type" onSubmit={(e) => { e.preventDefault(); if (typedCode) void look(typedCode, event.id); else setHint('Kode voucher terdiri dari 8 huruf dan angka.'); }}>
            <input aria-label="Kode voucher" placeholder="Ketik kode, ABCD-2345" autoComplete="off" autoCapitalize="characters" maxLength={12} value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} />
            <button className="btn primary">Cek</button>
          </form>
        </>
      )}
      {setup && <BoothsDialog eventId={event.id} onClose={() => setSetup(false)} />}
    </main>
  );
};

const HEAD: Record<VoucherCheck['status'], [string, string]> = {
  ok: ['good', 'Voucher berlaku'],
  used: ['bad', 'Sudah dipakai'],
  revoked: ['bad', 'Voucher dibatalkan'],
  expired: ['bad', 'Sudah kedaluwarsa'],
  unknown: ['bad', 'Voucher tidak ditemukan'],
  other_event: ['bad', 'Bukan untuk event ini'],
};
const Result = ({ result: r, code, started, switchable, onSwitch, children }: { result: VoucherCheck; code: string; /** The booth that took it. */ started: string; children: ReactNode; switchable: boolean; onSwitch: (id: string) => void }) => {
  const when = r.order && arrival(r.order, wibDate(r.order.slot_at) === wibDate(new Date()));
  const warn = !started && r.status === 'ok' && when && !when.fine;
  const [tone, title] = HEAD[r.status];
  return (
    <section className="scan-result" aria-live="assertive">
      <header className={warn ? 'warn' : tone}>
        <h2>{started ? 'Sesi dimulai' : title}</h2>
        <p>
          {started ? `Arahkan tamu ke ${started}.` : r.status === 'used' && r.redeemed_at ? `Dipakai ${dayAndClock(r.redeemed_at)}`
            : r.status === 'unknown' ? 'Cek lagi kodenya, atau minta tamu membuka halaman pesanannya.'
            : r.status === 'other_event' ? (r.event ? `Voucher ini untuk ${r.event}.` : 'Minta tamu mengecek event di vouchernya.')
            : r.status === 'ok' ? when?.text ?? 'Bisa langsung ke booth' : 'Tidak bisa dipakai di booth.'}
        </p>
      </header>
      {children}
      {r.event_id && switchable && <button className="btn soft tall" onClick={() => onSwitch(r.event_id!)}>Pindah ke {r.event}</button>}
      {r.code && (
        <div className="scan-body">
          {r.frame && <span className="frame-thumb"><FramePreview frame={r.frame} /></span>}
          <ul className="plain">
            {r.order && <li><span>Nama</span><b>{r.order.name}</b></li>}
            {r.order && <li><span>Jadwal</span><b>{[r.order.slot_name, wibDate(r.order.slot_at) !== wibDate(new Date()) && wibDay(r.order.slot_at, 'short')].filter(Boolean).join(', ')} <span className="scan-time">{wibRange(r.order.slot_at, r.order.slot_end)}</span></b></li>}
            {(r.sessions ?? 0) > 1 && <li><span>Sesi</span><b>ke-{r.session_no} dari {r.sessions}</b></li>}
            <li><span>Cetak ekstra</span><b>{r.extra_prints || 'Tidak ada'}</b></li>
            <li><span>Frame</span><b>{r.frame?.name ?? 'Pilih di booth'}</b></li>
            <li><span>Asal</span><b>{r.order ? `PO ${r.order.code.replace(/^PO-/, '')}` : r.sold ? 'Walk-in' : r.batch ? `Voucher admin, ${r.batch}` : 'Voucher admin'}</b></li>
          </ul>
        </div>
      )}
      <p className="muted">Kode {voucherCode(code)}</p>
    </section>
  );
};
