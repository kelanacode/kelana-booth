import { nearTurnCopy, renderNearTurnEmail, renderResultEmail, RESULT_EMAIL_SUBJECT } from './emailTemplate';
import { qrSvgDataUrl } from './qr';

/**
 * Disposable queue QR + "your turn is near" email.
 *
 * Token = `<issuedAtMs>.<nonce>.<signature>`; the signature is an HMAC of the
 * first two parts, so nothing is stored for a QR that nobody scans. The
 * database only remembers a nonce once a phone claims it (single use).
 */

export interface QueueSecureEnv {
  QUEUE_QR_SECRET?: string;
  QUEUE_DISPLAY_KEY?: string;
  RESEND_API_KEY?: string;
  QUEUE_EMAIL_FROM?: string;
  RESULT_EMAIL_FROM?: string;
}

/** A QR is shown for this long before the tablet swaps it. */
export const QR_ROTATE_MS = 30_000;
/** A scanned QR stays valid this long after it was generated. */
export const QR_ACCEPT_MS = 90_000;

const enc = new TextEncoder();

const b64url = (bytes: ArrayBuffer | Uint8Array): string => {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < view.length; i += 1) s += String.fromCharCode(view[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return b64url(sig).slice(0, 27);
}

/** Constant-time string compare. */
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export async function signQrToken(secret: string, now = Date.now()): Promise<{ token: string; nonce: string }> {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const nonce = b64url(bytes);
  const sig = await hmac(secret, `${now}.${nonce}`);
  return { token: `${now}.${nonce}.${sig}`, nonce };
}

/** Returns the nonce when the token is genuine and fresh, otherwise null. */
export async function verifyQrToken(secret: string, token: string, now = Date.now()): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [issued, nonce, sig] = parts;
  if (!/^\d{10,16}$/.test(issued) || !/^[A-Za-z0-9_-]{16}$/.test(nonce) || !sig) return null;
  const age = now - Number(issued);
  if (age > QR_ACCEPT_MS || age < -10_000) return null;
  const expected = await hmac(secret, `${issued}.${nonce}`);
  return safeEqual(sig, expected) ? nonce : null;
}

/** Tablet page at GET /q/display?key=...: a QR that swaps itself. */
export function renderQueueDisplayPage(): string {
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="robots" content="noindex"/>
<title>Antrian · Tablet</title>
<style>
  * { box-sizing:border-box; }
  html, body { margin:0; height:100%; }
  body { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:22px;
    background:#111; color:#fff; font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; text-align:center; padding:20px; }
  h1 { margin:0; font-size:clamp(1.4rem,4vw,2.4rem); letter-spacing:.04em; }
  p { margin:0; opacity:.75; font-size:clamp(1rem,2.4vw,1.4rem); }
  #qr { background:#fff; border-radius:24px; padding:14px; width:min(80vw,70vh,560px); aspect-ratio:1; }
  #qr img { width:100%; height:100%; display:block; }
  #bar { width:min(80vw,70vh,560px); height:8px; border-radius:99px; background:#333; overflow:hidden; }
  #bar i { display:block; height:100%; width:100%; background:#fff; transform-origin:left; }
  #msg { min-height:1.4em; }
  #refresh { appearance:none; border:3px solid #fff; background:transparent; color:#fff; border-radius:999px; padding:12px 28px;
    font:700 clamp(1rem,2.4vw,1.3rem) inherit; font-family:inherit; cursor:pointer; touch-action:manipulation; }
  #refresh:active { background:#fff; color:#111; }
  #qr { cursor:pointer; }
  .off { opacity:.35; }
</style></head>
<body>
<h1>Scan untuk ambil nomor antrian</h1>
<div id="qr"><img id="img" alt="QR antrian"/></div>
<div id="bar"><i id="fill"></i></div>
<p id="msg">Memuat&hellip;</p>
<button id="refresh" type="button">Ganti QR sekarang</button>
<script>
var params = new URLSearchParams(location.search);
var KEY = params.get('key') || '';
try { if (KEY) sessionStorage.setItem('kq_display_key', KEY); else KEY = sessionStorage.getItem('kq_display_key') || ''; } catch (e) {}
var ROTATE = ${QR_ROTATE_MS};
var nonce = '', shownAt = 0, busy = false, lastCheck = 0, lastTry = 0;

function show(res) {
  if (!res || !res.ok) { document.getElementById('msg').textContent = res && res.reason === 'forbidden' ? 'Kunci tablet salah.' : 'Menunggu koneksi\\u2026'; document.getElementById('qr').classList.add('off'); return; }
  document.getElementById('qr').classList.remove('off');
  if (!res.enabled) { document.getElementById('msg').textContent = 'Antrian sedang tidak aktif.'; document.getElementById('qr').classList.add('off'); return; }
  document.getElementById('img').src = res.qr;
  document.getElementById('msg').textContent = 'QR berganti otomatis. Satu QR untuk satu orang.';
  nonce = res.nonce; shownAt = Date.now();
}
function fresh() {
  if (busy) return; busy = true; nonce = ''; lastTry = Date.now();
  fetch('/api/queue/display?key=' + encodeURIComponent(KEY), { cache: 'no-store' })
    .then(function (r) { return r.json(); }).then(show).catch(function () { show(null); })
    .then(function () { busy = false; });
}
function tick() {
  var age = Date.now() - shownAt;
  document.getElementById('fill').style.transform = 'scaleX(' + Math.max(0, 1 - age / ROTATE) + ')';
  if (!nonce || age >= ROTATE) { if (Date.now() - lastTry >= 1500) fresh(); return; }
  if (Date.now() - lastCheck >= 1000) {
    lastCheck = Date.now();
    fetch('/api/queue/display/used?key=' + encodeURIComponent(KEY) + '&n=' + encodeURIComponent(nonce), { cache: 'no-store' })
      .then(function (r) { return r.json(); }).then(function (r) { if (r && r.used) fresh(); }).catch(function () {});
  }
}
// Manual refresh: tap the button or the QR itself to swap it right away.
document.getElementById('refresh').onclick = fresh;
document.getElementById('qr').onclick = fresh;
fresh();
setInterval(tick, 250);
document.addEventListener('visibilitychange', function () { if (!document.hidden) fresh(); });
</script></body></html>`;
}

export async function buildDisplayQr(env: QueueSecureEnv, origin: string): Promise<{ qr: string; nonce: string } | null> {
  if (!env.QUEUE_QR_SECRET) return null;
  const { token, nonce } = await signQrToken(env.QUEUE_QR_SECRET);
  const qr = qrSvgDataUrl(`${origin}/q?k=${token}`);
  return qr ? { qr, nonce } : null;
}

export interface NearTurn {
  id: string;
  number: number;
  email: string;
  ahead: number;
}

/** Sends one "your turn is near" email through Resend's HTTP API. */
export async function sendNearTurnEmail(env: QueueSecureEnv, origin: string, guest: NearTurn): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  const from = env.QUEUE_EMAIL_FROM || 'Kelana Photobooth <antrian@send.ruangkelana.com>';
  const { html, text } = renderNearTurnEmail({
    number: guest.number,
    ahead: guest.ahead,
    link: `${origin}/q?t=${guest.id}`,
    headerUrl: `${origin}/assets/email-header.png`,
  });
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [guest.email],
        subject: nearTurnCopy(guest.ahead).subject(guest.number),
        html,
        text,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** Sends the guest's gallery link ("your photos are ready") through Resend. */
export async function sendResultEmail(env: QueueSecureEnv, origin: string, token: string, to: string): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  const from = env.RESULT_EMAIL_FROM || 'Kelana Photobooth <foto@send.ruangkelana.com>';
  const { html, text } = renderResultEmail({
    link: `${origin}/p/${token}`,
    headerUrl: `${origin}/assets/email-header.png`,
  });
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject: RESULT_EMAIL_SUBJECT, html, text }),
      signal: AbortSignal.timeout(8000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
