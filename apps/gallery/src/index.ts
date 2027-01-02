import { DEFAULT_BOOTH_APPEARANCE, type BoothTheme } from '@photo-booth/types';
import { renderGallery } from './gallery';
import { qrSvgDataUrl } from './qr';
import { EMAIL_HEADER_PNG_BASE64 } from './emailAssets';
import { EMAIL_LOGO_PNG_BASE64 } from './emailLogo';
import { sendCheckMail, sendOrderMail, type CheckMail, type OrderMail } from './preorderEmail';
import { renderQueuePage } from './queue';
import {
  buildDisplayQr,
  renderQueueDisplayPage,
  safeEqual,
  sendNearTurnEmail,
  sendResultEmail,
  verifyQrToken,
  type NearTurn,
} from './queueSecure';

export interface Env {
  GALLERY_BUCKET: R2Bucket;
  /** Cloudflare Images: resizes previews. Without it they are the full files. */
  IMAGES?: ImagesBinding;
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  SUPABASE_SECRET_KEY: string;
  SUPABASE_JWKS_URL: string;
  /** "strict": sessions registered without an upload key accept files from an admin only. */
  UPLOAD_MODE?: string;
  /** HMAC secret for the disposable queue QR tokens. */
  QUEUE_QR_SECRET?: string;
  /** Key the table tablet uses to open /q/display. */
  QUEUE_DISPLAY_KEY?: string;
  /** Resend API key for the "your turn is near" email. */
  RESEND_API_KEY?: string;
  QUEUE_EMAIL_FROM?: string;
  /** Sender for the "your photos are ready" email (defaults to foto@send.ruangkelana.com). */
  RESULT_EMAIL_FROM?: string;
  /** Sender for pre-order mails (defaults to pesanan@send.ruangkelana.com). */
  ORDER_EMAIL_FROM?: string;
}

const TOKEN_BYTES = 16;
const SESSION_PREFIX = 'sessions/';
/** Made previews, apart from the session's own files so no file list shows them. */
const PREVIEW_PREFIX = 'previews/';
/** Small pictures of print frames (see handleFramePreview). */
const FRAME_PREFIX = 'frame-previews/';
/** Who may upload to a session, apart from the session's own files so no link shows it. */
const KEY_PREFIX = 'upload-keys/';
/** Preview widths on offer; a fixed set, as each one made is stored and counts as a paid transformation. */
const PREVIEW_WIDTHS = ['600', '1200'];

function secureToken(): string {
  const bytes = new Uint8Array(TOKEN_BYTES);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function sanitizeName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9._-]/g, '_');
  return cleaned.length > 100 ? cleaned.slice(0, 100) : cleaned;
}

function guessContentType(name: string): string {
  const ext = (name.split('.').pop() ?? '').toLowerCase();
  switch (ext) {
    case 'json':
      return 'application/json; charset=utf-8';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'gif':
      return 'image/gif';
    case 'webp':
      return 'image/webp';
    case 'mp4':
      return 'video/mp4';
    case 'pdf':
      return 'application/pdf';
    default:
      return 'application/octet-stream';
  }
}

const corsHeaders = (): Record<string, string> => ({
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization, x-upload-key',
});

function json(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: { 'content-type': 'application/json; charset=utf-8', ...corsHeaders(), ...init.headers },
  });
}

type PutBody = string | ArrayBuffer | ArrayBufferView | Blob | ReadableStream | null;

function putObject(env: Env, token: string, key: string, body: PutBody, contentType: string): Promise<R2Object | null> {
  if (!body) {
    return Promise.resolve(null);
  }
  // Control JSON (organize.json, print-request/result.json) is overwritten by
  // the booth and the gallery page, so it must never be cached immutably.
  const isControl = key.toLowerCase().endsWith('.json');
  const usesJson = isControl || /^application\/json/i.test(contentType);
  return env.GALLERY_BUCKET.put(`${SESSION_PREFIX}${token}/${key}`, body, {
    httpMetadata: {
      contentType: usesJson ? 'application/json; charset=utf-8' : contentType,
      cacheControl: isControl ? 'no-store' : 'public, max-age=31536000, immutable',
    },
  });
}

/** Creates the session's marker once; its date must not move when files arrive later. */
async function putSessionMeta(env: Env, token: string): Promise<void> {
  const key = `${SESSION_PREFIX}${token}/meta.json`;
  if (await env.GALLERY_BUCKET.head(key)) return;
  await env.GALLERY_BUCKET.put(key, JSON.stringify({ createdAt: Date.now() }), {
    httpMetadata: { contentType: 'application/json' },
  });
}

/** What a session's registration says about uploads. */
interface UploadKey {
  hash: string;
  /** The guest arranges the photos on their own phone, which has no key. */
  guest: boolean;
}

const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4'];
const MEDIA_NAME = /\.(jpe?g|png|gif|webp|mp4)$/i;
/** The only data files a session has. meta.json is the Worker's own. */
const CONTROL_FILES = ['organize.json', 'print-request.json', 'print-result.json', 'live-clips.json'];
/** What the arrange page on a guest's phone makes; never the photos themselves. */
const GUEST_FILES = ['framed.png', 'result.gif', 'result-live.gif', 'organize.json', 'print-request.json', 'print-result.json'];
const MAX_FILE_BYTES = 100 * 1000 * 1000;
const MAX_GUEST_FILE_BYTES = 30 * 1000 * 1000;
/** A booth app from before upload keys gets this long to finish a session. */
const KEYLESS_UPLOAD_MS = 48 * 60 * 60 * 1000;

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Registers a session the booth made itself. The first registration fixes the
 * upload key; a later one changes nothing, so nobody can claim a session.
 */
async function handleCreateSession(request: Request, env: Env, origin: string): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as { token?: unknown; guestUploads?: unknown };
  const token =
    typeof body?.token === 'string' && /^[A-Za-z0-9_-]{16,80}$/.test(body.token) ? body.token : secureToken();
  const uploadKey = request.headers.get('x-upload-key') ?? '';
  try {
    const known = await env.GALLERY_BUCKET.head(`${SESSION_PREFIX}${token}/meta.json`);
    if (!known) {
      if (/^[A-Za-z0-9_-]{32,128}$/.test(uploadKey)) {
        const record: UploadKey = { hash: await sha256(uploadKey), guest: body.guestUploads === true };
        // First one wins, also when two registrations arrive together.
        await env.GALLERY_BUCKET.put(`${KEY_PREFIX}${token}.json`, JSON.stringify(record), {
          onlyIf: new Headers({ 'if-none-match': '*' }),
          httpMetadata: { contentType: 'application/json' },
        });
      }
      await putSessionMeta(env, token);
    }
  } catch (error) {
    return json({ error: `R2 write failed: ${String(error)}` }, { status: 500 });
  }
  return json({ token, sessionUrl: `${origin}/p/${token}` }, { status: 201 });
}

/**
 * The guest's link holds the session token, so the token alone must not be
 * enough to change photos. Returns the refusal, or null when allowed.
 */
async function refuseUpload(request: Request, env: Env, token: string, names: string[]): Promise<Response | null> {
  const meta = await env.GALLERY_BUCKET.head(`${SESSION_PREFIX}${token}/meta.json`);
  if (!meta) return json({ error: 'Register the session first' }, { status: 409 });

  const stored = await env.GALLERY_BUCKET.get(`${KEY_PREFIX}${token}.json`);
  if (stored) {
    const key = await stored.json<UploadKey>();
    const given = request.headers.get('x-upload-key');
    if (given && (await sha256(given)) === key.hash) return null;
    if (key.guest && names.every((name) => GUEST_FILES.includes(name))) {
      return Number(request.headers.get('content-length') ?? 0) > MAX_GUEST_FILE_BYTES
        ? json({ error: 'File too large' }, { status: 413 })
        : null;
    }
  } else if (env.UPLOAD_MODE !== 'strict' && Date.now() - meta.uploaded.getTime() < KEYLESS_UPLOAD_MS) {
    return null;
  }
  return refuseUnlessAdmin(request, env);
}

/** Photos, GIFs, clips and the booth's own data files; nothing else is hosted here. */
function acceptedType(name: string, type: string): string | null {
  if (CONTROL_FILES.includes(name)) return 'application/json';
  if (!MEDIA_NAME.test(name)) return null;
  // framed.png holds a JPEG, so a picture type the sender states is kept.
  const stated = type.split(';')[0].trim().toLowerCase();
  return MEDIA_TYPES.includes(stated) ? stated : guessContentType(name);
}

/** Several files in one form: only booth apps older than the single-file route send this. */
async function handleAppendFiles(request: Request, env: Env, token: string): Promise<Response> {
  let files: File[];
  try {
    const form = await request.clone().formData();
    files = form.getAll('files').filter((entry): entry is File => entry instanceof File);
  } catch {
    return json({ error: 'Expected multipart/form-data upload' }, { status: 400 });
  }
  if (files.length === 0) {
    return json({ error: 'No files provided' }, { status: 400 });
  }
  const accepted = files.map((file) => {
    const name = sanitizeName(file.name);
    return { file, name, type: acceptedType(name, file.type) };
  });
  if (accepted.some(({ type }) => !type)) {
    return json({ error: 'Only photos and videos can be uploaded' }, { status: 415 });
  }
  try {
    const refusal = await refuseUpload(request, env, token, accepted.map(({ name }) => name));
    if (refusal) return refusal;
    await Promise.all(accepted.map(({ file, name, type }) => putObject(env, token, name, file, type as string)));
  } catch (error) {
    return json({ error: `R2 write failed: ${String(error)}` }, { status: 500 });
  }
  return json({ ok: true }, { status: 201 });
}

/**
 * Single-file upload that streams the request body straight into R2. The booth
 * uses this to push each output (framed PNG, originals, GIF) as its own request
 * so uploads start immediately and failures stay isolated per file.
 */
async function handleStoreSingleFile(request: Request, env: Env, token: string, name: string): Promise<Response> {
  const safeName = sanitizeName(name.split('/').pop() ?? '');
  if (!safeName) {
    return json({ error: 'Missing file name' }, { status: 400 });
  }
  if (!request.body) {
    return json({ error: 'Empty upload body' }, { status: 400 });
  }
  const type = acceptedType(safeName, request.headers.get('content-type') ?? '');
  if (!type) {
    return json({ error: 'Only photos and videos can be uploaded' }, { status: 415 });
  }
  if (Number(request.headers.get('content-length') ?? 0) > MAX_FILE_BYTES) {
    return json({ error: 'File too large' }, { status: 413 });
  }

  try {
    const refusal = await refuseUpload(request, env, token, [safeName]);
    if (refusal) return refusal;
    await putObject(env, token, safeName, request.body, type);
  } catch (error) {
    return json({ error: `R2 write failed: ${String(error)}` }, { status: 500 });
  }

  return json({ ok: true }, { status: 201 });
}

async function handleList(env: Env, token: string, origin: string): Promise<Response> {
  const prefix = `${SESSION_PREFIX}${token}/`;
  let listed: R2Objects;
  try {
    listed = await env.GALLERY_BUCKET.list({ prefix });
  } catch (error) {
    return json({ error: `R2 list failed: ${String(error)}` }, { status: 500 });
  }

  const exists = (await env.GALLERY_BUCKET.get(`${prefix}meta.json`)) !== null;
  const fileObjects = listed.objects.filter((object) => !object.key.endsWith('/meta.json'));

  const files = [...fileObjects]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((object) => {
      const name = object.key.slice(prefix.length);
      return { name, size: object.size, url: `${origin}/d/${token}/${name}` };
    });

  return json({ token, exists, files });
}

/**
 * Lets a request through only when it carries the login of an active admin.
 * The guest's link holds the session token, so the token alone proves nothing.
 * Returns the refusal, or null when allowed.
 */
async function refuseUnlessAdmin(request: Request, env: Env): Promise<Response | null> {
  const login = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!login) return json({ error: 'Sign in as an admin first' }, { status: 401 });
  try {
    const response = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/rpc/is_admin`, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${login}`,
        'content-type': 'application/json',
      },
      body: '{}',
    });
    if (response.ok) {
      return (await response.json()) === true ? null : json({ error: 'Only an admin can do this' }, { status: 403 });
    }
    if (response.status < 500) return json({ error: 'Your sign-in has expired. Sign in again.' }, { status: 401 });
  } catch {
    // Fall through: when the login cannot be checked, nothing is deleted.
  }
  return json({ error: 'Could not check the admin login. Try again.' }, { status: 502 });
}

/** Deletes every object (files + meta marker) belonging to a session. */
async function handleDeleteSession(env: Env, token: string): Promise<Response> {
  try {
    for (const prefix of [`${SESSION_PREFIX}${token}/`, `${PREVIEW_PREFIX}${token}/`]) {
      let cursor: string | undefined;
      do {
        const listed = await env.GALLERY_BUCKET.list({ prefix, cursor });
        if (listed.objects.length > 0) {
          await env.GALLERY_BUCKET.delete(listed.objects.map((object) => object.key));
        }
        cursor = listed.truncated ? listed.cursor : undefined;
      } while (cursor);
    }
    await env.GALLERY_BUCKET.delete([`email-log/${token}.json`, `${KEY_PREFIX}${token}.json`]);
  } catch (error) {
    return json({ error: `R2 delete failed: ${String(error)}` }, { status: 500 });
  }
  return json({ ok: true, deleted: true });
}

async function handleDownload(env: Env, token: string, name: string): Promise<Response> {
  if (!name) {
    return json({ error: 'Missing file name' }, { status: 400 });
  }
  const object = await env.GALLERY_BUCKET.get(`${SESSION_PREFIX}${token}/${name}`);
  if (!object) {
    return json({ error: 'Not found' }, { status: 404 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('content-type', object.httpMetadata?.contentType ?? guessContentType(name));
  headers.set('x-content-type-options', 'nosniff');
  headers.set('content-disposition', `attachment; filename="${name.replace(/[^\w.-]/g, '_')}"`);
  if (headers.get('cache-control') === null) {
    headers.set('cache-control', 'public, max-age=31536000, immutable');
  }
  // Downloads are fetched cross-origin by the booth (canvas composition needs
  // CORS-clean images) and by the gallery page's JSON control reads.
  const cors = corsHeaders();
  for (const [key, value] of Object.entries(cors)) {
    headers.set(key, value);
  }
  return new Response(object.body, { headers, status: 200 });
}

/**
 * Small WebP version of a stored photo: /d/:token/:name?w=600. Made on the first
 * request and kept in R2, so older sessions get one too and each is made once.
 * It remembers the etag of the photo it came from: a photo uploaded again under
 * the same name (a redone frame) gets a new preview. When none can be made, the
 * full file is served instead.
 */
async function handlePreview(request: Request, env: Env, token: string, name: string, width: string): Promise<Response> {
  const key = `${PREVIEW_PREFIX}${token}/${width}/${name}.webp`;
  const sourceKey = `${SESSION_PREFIX}${token}/${name}`;
  try {
    const [source, stored] = await Promise.all([env.GALLERY_BUCKET.head(sourceKey), env.GALLERY_BUCKET.get(key)]);
    if (!source) {
      return json({ error: 'Not found' }, { status: 404 });
    }
    const etag = `"${source.etag}-${width}"`;
    const headers = {
      ...corsHeaders(),
      'content-type': 'image/webp',
      // Not immutable: a redone frame must show up. Checking again costs a 304.
      'cache-control': 'public, max-age=3600',
      etag,
    };
    if (stored && stored.customMetadata?.source === source.etag) {
      if (request.headers.get('if-none-match')?.includes(etag)) {
        return new Response(null, { status: 304, headers });
      }
      return new Response(stored.body, { headers });
    }
    const original = env.IMAGES ? await env.GALLERY_BUCKET.get(sourceKey) : null;
    if (env.IMAGES && original) {
      const result = await env.IMAGES.input(original.body)
        .transform({ width: Number(width), fit: 'scale-down' })
        .output({ format: 'image/webp', quality: 75 });
      const bytes = await new Response(result.image()).arrayBuffer();
      await env.GALLERY_BUCKET.put(key, bytes, {
        httpMetadata: { contentType: 'image/webp' },
        customMetadata: { source: original.etag },
      });
      return new Response(bytes, { headers: { ...headers, etag: `"${original.etag}-${width}"` } });
    }
  } catch (error) {
    console.warn('[preview] serving the full file:', String(error));
  }
  const full = await handleDownload(env, token, name);
  // Not kept under the preview's URL, so the next visit can get the small one.
  full.headers.set('cache-control', 'no-store');
  return full;
}

/**
 * Small picture of a print frame for the order page: /frame/<path in the public
 * frame-templates bucket>. The originals are 2-6 MB. A new upload gets a new path,
 * so what is made once never changes.
 */
async function handleFramePreview(env: Env, path: string): Promise<Response> {
  const source = `${env.SUPABASE_URL.replace(/\/+$/, '')}/storage/v1/object/public/frame-templates/${path}`;
  const key = `${FRAME_PREFIX}${path}.webp`;
  const headers = { ...corsHeaders(), 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' };
  try {
    const stored = await env.GALLERY_BUCKET.get(key);
    if (stored) return new Response(stored.body, { headers });
    const original = env.IMAGES ? await fetch(source) : null;
    if (original && !original.ok) return json({ error: 'Not found' }, { status: 404 });
    if (env.IMAGES && original?.body) {
      const result = await env.IMAGES.input(original.body)
        .transform({ width: 480, fit: 'scale-down' })
        .output({ format: 'image/webp', quality: 80 });
      const bytes = await new Response(result.image()).arrayBuffer();
      await env.GALLERY_BUCKET.put(key, bytes, { httpMetadata: { contentType: 'image/webp' } });
      return new Response(bytes, { headers });
    }
  } catch (error) {
    console.warn('[frame] sending the full file:', String(error));
  }
  return new Response(null, { status: 302, headers: { ...corsHeaders(), location: source, 'cache-control': 'no-store' } });
}

/**
 * Flow-2 arrange hub: the /p/:token gallery page marks the session as
 * ready to print once every frame slot is filled. This patches the Supabase
 * row so the admin dashboard surfaces it as "ready to print" (the booth
 * listener then prints and flips it to 'success'/'error').
 *
 * Uses the publishable (anon) key over the REST API — the anon role is allowed
 * to update sessions by the dedicated RLS policy, and plain fetch keeps the
 * Worker free of the Supabase JS runtime dependency.
 */
const EMAIL_RE = /^[^\s@<>()",;:]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
/** Emails one session may send in total, and the wait between two of them. */
const RESULT_EMAIL_MAX = 3;
const RESULT_EMAIL_GAP_MS = 15_000;

/**
 * POST /api/sessions/:token/email {email}: emails the guest their gallery link.
 * The link is always built here (never taken from the request), the session
 * must exist, and each session can send only a few emails. The address itself
 * is not stored: only how many emails went out and when.
 */
async function handleResultEmail(request: Request, env: Env, token: string, origin: string): Promise<Response> {
  const noStore = { headers: { 'cache-control': 'no-store' } };
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(token)) return json({ ok: false, reason: 'bad_token' }, { status: 400, ...noStore });
  let email = '';
  try {
    const body = (await request.json()) as { email?: unknown };
    if (typeof body.email === 'string') email = body.email.trim().slice(0, 254);
  } catch {
    // invalid body: rejected below
  }
  if (!EMAIL_RE.test(email)) return json({ ok: false, reason: 'bad_email' }, { status: 400, ...noStore });
  if (!env.RESEND_API_KEY) return json({ ok: false, reason: 'not_configured' }, { status: 503, ...noStore });

  const meta = await env.GALLERY_BUCKET.head(`${SESSION_PREFIX}${token}/meta.json`);
  if (!meta) return json({ ok: false, reason: 'not_found' }, { status: 404, ...noStore });

  // Kept outside the session folder so it never shows up in the file list.
  const logKey = `email-log/${token}.json`;
  let log = { count: 0, lastAt: 0 };
  try {
    const existing = await env.GALLERY_BUCKET.get(logKey);
    if (existing) {
      const parsed = (await existing.json()) as { count?: unknown; lastAt?: unknown };
      log = { count: Number(parsed.count) || 0, lastAt: Number(parsed.lastAt) || 0 };
    }
  } catch {
    // unreadable log: start over
  }
  if (log.count >= RESULT_EMAIL_MAX) return json({ ok: false, reason: 'limit' }, { status: 429, ...noStore });
  if (Date.now() - log.lastAt < RESULT_EMAIL_GAP_MS) return json({ ok: false, reason: 'too_soon' }, { status: 429, ...noStore });

  const sent = await sendResultEmail(env, origin, token, email);
  if (!sent) return json({ ok: false, reason: 'send_failed' }, { status: 502, ...noStore });
  await env.GALLERY_BUCKET.put(logKey, JSON.stringify({ count: log.count + 1, lastAt: Date.now() }), {
    httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' },
  });
  return json({ ok: true, remaining: RESULT_EMAIL_MAX - log.count - 1 }, noStore);
}

async function handleMarkReady(env: Env, token: string): Promise<Response> {
  const url = `${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/sessions?token=eq.${encodeURIComponent(token)}`;
  try {
    const response = await fetch(url, {
      method: 'PATCH',
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`,
        'content-type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({ print_status: 'ready_to_print' }),
    });
    if (response.status === 404) {
      return json({ ok: false, error: 'Session not found' }, { status: 404 });
    }
    if (!response.ok) {
      return json(
        { ok: false, error: `Supabase PATCH failed with HTTP ${response.status}` },
        { status: 502 },
      );
    }
    return json({ ok: true, print_status: 'ready_to_print' });
  } catch (error) {
    return json({ ok: false, error: `Supabase PATCH failed: ${String(error)}` }, { status: 502 });
  }
}

/**
 * Booth theme from the admin Appearance row, so the gallery page matches the
 * booth. Any failure falls back to the shipped default: the page must render.
 */
async function fetchBoothTheme(env: Env): Promise<BoothTheme> {
  const url = `${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/booth_appearance?id=eq.default&select=theme`;
  try {
    const response = await fetch(url, {
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`,
      },
      cf: { cacheTtl: 60, cacheEverything: true },
    });
    if (!response.ok) return DEFAULT_BOOTH_APPEARANCE.theme;
    const rows = (await response.json()) as Array<{ theme?: Partial<BoothTheme> | null }>;
    return { ...DEFAULT_BOOTH_APPEARANCE.theme, ...(rows[0]?.theme ?? {}) };
  } catch {
    return DEFAULT_BOOTH_APPEARANCE.theme;
  }
}

/**
 * Frame-template proxy: serves a single frame_templates row from Supabase by
 * id so the /organize/:token page can resolve the selected frame's template
 * without exposing any Supabase credentials to the browser. Reads go through
 * the anon (publishable) role, which is what the booth renderer already uses
 * for listing frame templates.
 */
async function handleGetFrame(env: Env, id: string): Promise<Response> {
  if (!id) {
    return json({ error: 'Missing frame id' }, { status: 400 });
  }
  const url = `${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/frame_templates?id=eq.${encodeURIComponent(id)}&select=id,name,preview_url,photo_slots,template,templates_by_photo_slots,enabled,sort_order`;
  try {
    const response = await fetch(url, {
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`,
      },
    });
    if (response.status === 404) {
      return json({ error: 'Frame not found' }, { status: 404 });
    }
    if (!response.ok) {
      return json(
        { error: `Supabase fetch failed with HTTP ${response.status}` },
        { status: 502 },
      );
    }
    const rows = (await response.json()) as Array<Record<string, unknown>>;
    if (!rows || rows.length === 0) {
      return json({ error: 'Frame not found' }, { status: 404 });
    }
    return json(rows[0]);
  } catch (error) {
    return json({ error: `Supabase fetch failed: ${String(error)}` }, { status: 502 });
  }
}

/** Calls a Supabase database function as anon (publishable key). */
async function rpc(env: Env, fn: string, args: Record<string, unknown>): Promise<{ ok: boolean; data: unknown }> {
  const url = `${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(args),
    });
    if (!response.ok) return { ok: false, data: null };
    return { ok: true, data: await response.json() };
  } catch {
    return { ok: false, data: null };
  }
}

/** Calls a database function with the service role (queue QR / email only). */
async function srpc(env: Env, fn: string, args: Record<string, unknown>): Promise<{ ok: boolean; data: unknown }> {
  if (!env.SUPABASE_SECRET_KEY) return { ok: false, data: null };
  const url = `${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_SECRET_KEY,
        Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return { ok: false, data: null };
    return { ok: true, data: await response.json() };
  } catch {
    return { ok: false, data: null };
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Guest queue API behind the /q page (see the 20261106000000_queue migration). */
async function handleQueueApi(request: Request, env: Env, pathname: string): Promise<Response> {
  const noStore = { headers: { 'cache-control': 'no-store' } };
  if (request.method === 'GET' && pathname === '/api/queue/active') {
    const res = await rpc(env, 'queue_booth_state', {});
    const enabled = Boolean((res.data as { enabled?: boolean } | null)?.enabled);
    return json({ enabled }, noStore);
  }
  // Tablet at the table: a QR that swaps itself (see queueSecure.ts).
  if (request.method === 'GET' && (pathname === '/api/queue/display' || pathname === '/api/queue/display/used')) {
    const key = new URL(request.url).searchParams.get('key') ?? '';
    if (!env.QUEUE_DISPLAY_KEY || !safeEqual(key, env.QUEUE_DISPLAY_KEY)) {
      return json({ ok: false, reason: 'forbidden' }, { status: 403, ...noStore });
    }
    if (pathname === '/api/queue/display/used') {
      const nonce = new URL(request.url).searchParams.get('n') ?? '';
      const res = await srpc(env, 'queue_qr_used', { p_nonce: nonce });
      return json({ used: res.ok ? res.data === true : false }, noStore);
    }
    const state = await rpc(env, 'queue_booth_state', {});
    const enabled = Boolean((state.data as { enabled?: boolean } | null)?.enabled);
    if (!enabled) return json({ ok: true, enabled: false }, noStore);
    const qr = await buildDisplayQr(env, new URL(request.url).origin);
    return qr ? json({ ok: true, enabled: true, ...qr }, noStore) : json({ ok: false, reason: 'not_configured' }, { status: 503, ...noStore });
  }
  // Step 1: the phone opened the QR; reserve the token for this device.
  if (request.method === 'POST' && pathname === '/api/queue/claim') {
    let device = '';
    let token = '';
    try {
      const body = (await request.json()) as { device?: unknown; token?: unknown };
      if (typeof body.device === 'string') device = body.device;
      if (typeof body.token === 'string') token = body.token.slice(0, 200);
    } catch {
      // invalid body: rejected below
    }
    if (!env.QUEUE_QR_SECRET || !env.SUPABASE_SECRET_KEY) return json({ ok: false, reason: 'not_configured' }, { status: 503, ...noStore });
    const nonce = await verifyQrToken(env.QUEUE_QR_SECRET, token);
    if (!nonce) return json({ ok: false, reason: 'qr_expired' }, noStore);
    const res = await srpc(env, 'queue_qr_claim', { p_nonce: nonce, p_device: device });
    if (!res.ok) return json({ ok: false, reason: 'offline' }, { status: 502, ...noStore });
    return json({ ...(res.data as Record<string, unknown>), nonce }, noStore);
  }
  // Step 2: the phone submitted its email; the claimed token becomes a number.
  if (request.method === 'POST' && pathname === '/api/queue/take') {
    let device = '';
    let email = '';
    let nonce = '';
    try {
      const body = (await request.json()) as { device?: unknown; email?: unknown; nonce?: unknown };
      if (typeof body.device === 'string') device = body.device;
      if (typeof body.email === 'string') email = body.email.slice(0, 254);
      if (typeof body.nonce === 'string') nonce = body.nonce.slice(0, 80);
    } catch {
      // invalid body: the database rejects it
    }
    if (!env.SUPABASE_SECRET_KEY) return json({ ok: false, reason: 'not_configured' }, { status: 503, ...noStore });
    const res = await srpc(env, 'queue_take', { p_device: device, p_email: email, p_nonce: nonce });
    return res.ok ? json(res.data, noStore) : json({ ok: false, reason: 'offline' }, { status: 502, ...noStore });
  }
  const statusId = pathname.startsWith('/api/queue/status/') ? pathname.slice('/api/queue/status/'.length) : '';
  if (request.method === 'GET' && statusId) {
    if (!UUID_RE.test(statusId)) return json({ ok: false, reason: 'not_found' }, noStore);
    const res = await rpc(env, 'queue_status', { p_ticket: statusId });
    return res.ok ? json(res.data, noStore) : json({ ok: false, reason: 'offline' }, { status: 502 });
  }
  if (request.method === 'GET' && pathname === '/api/queue/frames') {
    const base = env.SUPABASE_URL.replace(/\/+$/, '');
    const init = {
      headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}` },
      cf: { cacheTtl: 60, cacheEverything: true },
    };
    try {
      const [response, settingsResponse] = await Promise.all([
        fetch(`${base}/rest/v1/frame_templates?enabled=eq.true&select=id,name,preview_url,photo_slots,template,templates_by_photo_slots&order=sort_order.asc,name.asc`, init),
        // Fails (400) before the default-frames migration: treated as auto-select off.
        fetch(`${base}/rest/v1/booth_settings?id=eq.default&select=auto_select_frame,default_frame_id`, init),
      ]);
      const frames = (response.ok ? await response.json() : []) as Array<{ id?: unknown }>;
      const settings = settingsResponse.ok
        ? ((await settingsResponse.json()) as Array<{ auto_select_frame?: unknown; default_frame_id?: unknown }>)[0]
        : undefined;
      // Auto-selected default frame: every guest shoots with it, so the phone
      // offers no choice (an empty list hides the picker). A hidden default is
      // ignored by the booth too, so guests keep picking then.
      const autoSelected =
        settings?.auto_select_frame === true && frames.some((frame) => frame.id === settings.default_frame_id);
      return json(autoSelected ? [] : frames, { headers: { 'cache-control': 'public, max-age=60' } });
    } catch {
      return json([], noStore);
    }
  }
  const frameId = pathname.startsWith('/api/queue/frame/') ? pathname.slice('/api/queue/frame/'.length) : '';
  if (request.method === 'POST' && frameId) {
    if (!UUID_RE.test(frameId)) return json({ ok: false, reason: 'not_found' }, noStore);
    let frame = '';
    try {
      const body = (await request.json()) as { frame?: unknown };
      if (typeof body.frame === 'string') frame = body.frame.slice(0, 120);
    } catch {
      // no body: clears the pick
    }
    const res = await rpc(env, 'queue_set_frame', { p_ticket: frameId, p_frame: frame });
    return res.ok ? json(res.data, noStore) : json({ ok: false, reason: 'offline' }, { status: 502 });
  }
  const rejoinId = pathname.startsWith('/api/queue/rejoin/') ? pathname.slice('/api/queue/rejoin/'.length) : '';
  if (request.method === 'POST' && rejoinId) {
    if (!UUID_RE.test(rejoinId)) return json({ ok: false, reason: 'not_found' }, noStore);
    const res = await rpc(env, 'queue_rejoin', { p_ticket: rejoinId });
    return res.ok ? json(res.data, noStore) : json({ ok: false, reason: 'offline' }, { status: 502 });
  }
  return json({ error: 'Not found' }, { status: 404 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = url.origin;
    const { pathname } = url;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    // Guest queue page + API.
    if (request.method === 'GET' && (pathname === '/q' || pathname === '/q/')) {
      const theme = await fetchBoothTheme(env);
      return new Response(renderQueuePage({ theme }), {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    if (request.method === 'GET' && (pathname === '/q/display' || pathname === '/q/display/')) {
      return new Response(renderQueueDisplayPage(), {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
      });
    }
    // Banner used by the "your turn is near" email (mail clients can't render SVG).
    if (request.method === 'GET' && (pathname === '/assets/email-header.png' || pathname === '/assets/email-logo.png')) {
      const bytes = Uint8Array.from(atob(pathname.endsWith('logo.png') ? EMAIL_LOGO_PNG_BASE64 : EMAIL_HEADER_PNG_BASE64), (c) => c.charCodeAt(0));
      return new Response(bytes, {
        headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' },
      });
    }
    // Retired service worker (the queue page no longer uses notifications).
    // Phones that installed it fetch this on their next update check; it
    // unregisters itself so nothing old stays behind.
    if (request.method === 'GET' && pathname === '/q-sw.js') {
      const sw = [
        "self.addEventListener('install', () => self.skipWaiting());",
        "self.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister()));",
      ].join('\n');
      return new Response(sw, {
        headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    const frameImage = request.method === 'GET' && pathname.match(/^\/frame\/([\w-]+\/[\w.-]+\.(?:png|jpe?g|webp))$/i);
    if (frameImage) return handleFramePreview(env, frameImage[1]);
    if (pathname.startsWith('/api/queue/')) {
      return handleQueueApi(request, env, pathname);
    }

    // Print status for the gallery page: /api/sessions/:token/print
    if (request.method === 'GET' && pathname.startsWith('/api/sessions/') && pathname.endsWith('/print')) {
      const token = pathname.slice('/api/sessions/'.length, -'/print'.length);
      if (!token) {
        return json({ error: 'Missing token' }, { status: 400 });
      }
      const res = await rpc(env, 'session_print_status', { p_token: token });
      return json(
        { print_status: typeof res.data === 'string' ? res.data : null },
        { headers: { 'cache-control': 'no-store' } },
      );
    }

    // Reserve a session (QR-ready) and, optionally, accept bundled outputs.
    if (request.method === 'POST' && pathname === '/api/sessions') {
      return handleCreateSession(request, env, origin);
    }

    // Append final outputs to an existing session (background upload).
    if (request.method === 'POST' && pathname.startsWith('/api/sessions/') && pathname.endsWith('/files')) {
      const token = pathname.slice('/api/sessions/'.length, pathname.length - '/files'.length);
      if (!token) {
        return json({ error: 'Missing token' }, { status: 400 });
      }
      return handleAppendFiles(request, env, token);
    }

    // Stream a single file into an existing session: /api/sessions/:token/files/:name
    if (request.method === 'POST' && pathname.startsWith('/api/sessions/') && pathname.includes('/files/')) {
      const rest = pathname.slice('/api/sessions/'.length).split('/');
      const token = rest[0];
      const name = decodeURIComponent(rest.slice(2).join('/'));
      if (!token || !name) {
        return json({ error: 'Bad request' }, { status: 400 });
      }
      return handleStoreSingleFile(request, env, token, name);
    }

    // Customer gallery page.
    if (request.method === 'GET' && pathname.startsWith('/p/')) {
      const token = pathname.slice(3).split('/')[0];
      if (!token) {
        return json({ error: 'Missing token' }, { status: 400 });
      }
      // Session timestamp for the gallery header (meta.json carries createdAt).
      let createdAt: number | null = null;
      try {
        const meta = await env.GALLERY_BUCKET.get(`${SESSION_PREFIX}${token}/meta.json`);
        if (meta) {
          const parsed = (await meta.json()) as { createdAt?: unknown };
          if (typeof parsed.createdAt === 'number') {
            createdAt = parsed.createdAt;
          }
        }
      } catch {
        // meta unreadable — the header simply omits the timestamp.
      }
      const qr = qrSvgDataUrl(`${origin}/p/${token}`);
      const theme = await fetchBoothTheme(env);
      return new Response(
        renderGallery({ token, qr, createdAt, theme }),
        { headers: { 'content-type': 'text/html; charset=utf-8' } },
      );
    }

    // Frame-template lookup for the arrange page (Supabase proxy). The arrange
    // UI itself lives on the hosted web app (/organize/:token) and calls this
    // endpoint cross-origin so no Supabase credentials reach the browser.
    if (request.method === 'GET' && pathname.startsWith('/api/frames/')) {
      const id = pathname.slice('/api/frames/'.length).split('/')[0];
      return handleGetFrame(env, id);
    }

    // Email the guest their gallery link: /api/sessions/:token/email
    if (request.method === 'POST' && pathname.startsWith('/api/sessions/') && pathname.endsWith('/email')) {
      const token = pathname.slice('/api/sessions/'.length, -'/email'.length);
      return handleResultEmail(request, env, token, origin);
    }

    // Flow-2: mark a session as ready to print from the arrange UI. The /p/
    // gallery page calls this when the customer sends a complete frame to the
    // booth printer.
    if (request.method === 'POST' && pathname.startsWith('/api/sessions/') && pathname.endsWith('/ready')) {
      const token = pathname.slice('/api/sessions/'.length, -'/ready'.length);
      if (!token) {
        return json({ error: 'Missing token' }, { status: 400 });
      }
      return handleMarkReady(env, token);
    }

    // Delete a session and all of its objects (files + meta marker). Admins only.
    if (request.method === 'DELETE' && pathname.startsWith('/api/sessions/')) {
      const token = pathname.slice('/api/sessions/'.length).split('/')[0];
      if (!token) {
        return json({ error: 'Missing token' }, { status: 400 });
      }
      return (await refuseUnlessAdmin(request, env)) ?? handleDeleteSession(env, token);
    }

    // Gallery file list (consumed by the page's fetch).
    if (request.method === 'GET' && pathname.startsWith('/api/sessions/')) {
      const token = pathname.slice('/api/sessions/'.length).split('/')[0];
      if (!token) {
        return json({ error: 'Missing token' }, { status: 400 });
      }
      return handleList(env, token, origin);
    }

    // Serve uploaded files directly.
    if (request.method === 'GET' && pathname.startsWith('/d/')) {
      const parts = pathname.slice(3).split('/');
      const token = parts[0];
      const name = parts.slice(1).join('/');
      if (!token || !name) {
        return json({ error: 'Bad request' }, { status: 400 });
      }
      const width = url.searchParams.get('w');
      if (width && PREVIEW_WIDTHS.includes(width) && /\.(jpe?g|png|webp)$/i.test(name)) {
        return handlePreview(request, env, token, name, width);
      }
      return handleDownload(env, token, name);
    }

    return json({ error: 'Not found' }, { status: 404 });
  },

  /** Cron (every minute): email guests near the front of the queue, and guests who pre-ordered. */
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(Promise.all([runQueueCron(env), mailOrders(env)]));
  },
} satisfies ExportedHandler<Env>;

async function runQueueCron(env: Env): Promise<void> {
  const due = await srpc(env, 'queue_notify_due', { p_max_ahead: 2 });
  const guests = due.ok && Array.isArray(due.data) ? (due.data as NearTurn[]) : [];
  const failed: string[] = [];
  const origin = 'https://gallery.ruangkelana.com';
  for (const guest of guests) {
    const sent = await sendNearTurnEmail(env, origin, guest);
    if (!sent) failed.push(guest.id);
  }
  // Retry on the next run for the ones that failed.
  if (failed.length > 0) await srpc(env, 'queue_notify_release', { p_ids: failed });
  await srpc(env, 'queue_purge_emails', {});
}

async function mailOrders(env: Env): Promise<void> {
  // Without a key, taking mails would only use up their retries.
  if (!env.RESEND_API_KEY) return;
  const due = await srpc(env, 'po_email_due', {});
  const mails = due.ok && Array.isArray(due.data) ? (due.data as OrderMail[]) : [];
  for (const mail of mails) {
    const sent = await sendOrderMail(env, 'https://gallery.ruangkelana.com', mail);
    if (!sent) await srpc(env, 'po_email_failed', { p_ids: [mail.id], p_mail: mail.mail });
  }
  const checks = await srpc(env, 'po_check_due', {});
  for (const order of checks.ok && Array.isArray(checks.data) ? (checks.data as CheckMail[]) : []) {
    const sent = await sendCheckMail(env, 'https://gallery.ruangkelana.com', order);
    if (!sent) await srpc(env, 'po_check_failed', { p_id: order.id });
  }
}
