import { requireSupabase, supabase } from '../lib/supabase';

/**
 * Two-step gallery upload.
 *
 * 1. createGallerySession() — reserves a session token and returns the gallery
 *    URL immediately, so the booth can show a QR right away.
 * 2. uploadSessionFiles() — pushes the final outputs (framed PNG, originals,
 *    GIF) to that session in the background.
 */
export interface SessionUploadFile {
  blob: Blob;
  name: string;
}

export interface SessionUploadResult {
  token: string;
  sessionUrl: string;
}

export interface SessionUploadFileResult {
  name: string;
  ok: boolean;
  error?: string;
}

/** Random, URL-safe session token generated locally so the QR can render immediately (no server round-trip first). */
export const generateSessionToken = (): string => {
  const bytes = new Uint32Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => value.toString(36)).join('');
};

const UPLOAD_KEY = 'photo-booth.upload-key';
let uploadKey = '';

/**
 * This device's secret for the sessions it makes. The gallery remembers it when
 * a session is registered and then takes that session's files from this device
 * (or an admin) only. It is never part of a guest's link.
 */
const getUploadKey = (): string => {
  if (uploadKey) return uploadKey;
  try {
    uploadKey = localStorage.getItem(UPLOAD_KEY) ?? '';
  } catch {
    // No storage: the key then lasts until the app closes.
  }
  if (!uploadKey) {
    uploadKey = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    try {
      localStorage.setItem(UPLOAD_KEY, uploadKey);
      // The booth and admin windows may start together: both use the one that stayed.
      uploadKey = localStorage.getItem(UPLOAD_KEY) ?? uploadKey;
    } catch {
      // See above.
    }
  }
  return uploadKey;
};

/** The device's key, plus the admin's login when there is one (re-uploads from another device). */
const uploadHeaders = async (): Promise<Record<string, string>> => {
  // An expired login is renewed over the network; photos never wait long for that.
  const session = await Promise.race([
    supabase?.auth.getSession().then(
      ({ data }) => data.session,
      () => null,
    ),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
  ]);
  return {
    'x-upload-key': getUploadKey(),
    ...(session ? { authorization: `Bearer ${session.access_token}` } : {}),
  };
};

/**
 * Registers a client-generated token on the gallery (idempotent). Call this to
 * validate a QR that has already been rendered locally, before or alongside the
 * background file upload. `guestUploads` lets the guest's own phone send the
 * arranged result (timed flow); the photos stay protected.
 */
export async function registerGallerySession(
  endpoint: string,
  token: string,
  guestUploads = false,
): Promise<SessionUploadResult> {
  const response = await fetch(`${endpoint}/api/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(await uploadHeaders()) },
    body: JSON.stringify({ token, guestUploads }),
  });

  if (!response.ok) {
    let detail = `Session register failed with HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (body && typeof body.error === 'string') {
        detail = body.error;
      }
    } catch {
      // keep generic message
    }
    throw new Error(detail);
  }

  return response.json();
}

/** Deletes a session and all of its objects from the gallery. The gallery only accepts a signed-in admin. */
export async function deleteGallerySession(endpoint: string, token: string): Promise<void> {
  const { data } = await requireSupabase().auth.getSession();
  const response = await fetch(`${endpoint}/api/sessions/${encodeURIComponent(token)}`, {
    method: 'DELETE',
    headers: data.session ? { authorization: `Bearer ${data.session.access_token}` } : {},
  });

  if (!response.ok) {
    let detail = `Gallery delete failed with HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (body && typeof body.error === 'string') {
        detail = body.error;
      }
    } catch {
      // keep generic message
    }
    throw new Error(detail);
  }
}

const UPLOAD_CONCURRENCY = 2;

/**
 * Pushes a single file as its own request so one failure never re-uploads the
 * whole session. The Worker streams the raw body straight into R2.
 */
/**
 * A file's own time limit: a minute plus ~1 s per 50 KB, so a 10 MB DSLR raw
 * on a weak connection gets minutes, not the seconds a whole batch used to.
 */
export const uploadTimeoutFor = (bytes: number): number => 60000 + Math.ceil(bytes / 50000) * 1000;

export async function uploadSessionFile(
  file: SessionUploadFile,
  endpoint: string,
  token: string,
): Promise<SessionUploadFileResult> {
  const name = encodeURIComponent(file.name);
  // Aborting (unlike abandoning the promise) stops a stalled request from
  // landing later on top of its own retry.
  const signal = AbortSignal.timeout(uploadTimeoutFor(file.blob.size));
  try {
    const access = await uploadHeaders();
    let response = await fetch(`${endpoint}/api/sessions/${token}/files/${name}`, {
      method: 'POST',
      headers: { 'content-type': file.blob.type || 'application/octet-stream', ...access },
      body: file.blob,
      signal,
    });

    // Older Worker deployments only expose the multipart append route; fall
    // back to a single-file multipart request so uploads keep working until
    // the new route is deployed.
    if (response.status === 404) {
      const form = new FormData();
      form.append('files', file.blob, file.name);
      response = await fetch(`${endpoint}/api/sessions/${token}/files`, {
        method: 'POST',
        headers: access,
        body: form,
        signal,
      });
    }

    if (!response.ok) {
      let detail = `Upload failed with HTTP ${response.status}`;
      try {
        const body = await response.json();
        if (body && typeof body.error === 'string') {
          detail = body.error;
        }
      } catch {
        // keep generic message
      }
      return { name: file.name, ok: false, error: detail };
    }
    return { name: file.name, ok: true };
  } catch (error) {
    return { name: file.name, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Uploads files with bounded concurrency, returning one result per file. */
export async function uploadSessionFiles(
  files: SessionUploadFile[],
  endpoint: string,
  token: string,
  concurrency = UPLOAD_CONCURRENCY,
): Promise<SessionUploadFileResult[]> {
  if (files.length === 0) {
    return [];
  }
  const results: SessionUploadFileResult[] = new Array(files.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, files.length) }, async () => {
    while (next < files.length) {
      const index = next;
      next += 1;
      results[index] = await uploadSessionFile(files[index], endpoint, token);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Resolves the promise, or rejects after `ms` to avoid indefinite hangs (e.g. an unreachable gallery endpoint). */
export const withTimeout = <T>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

/** Converts a `data:<mime>;base64,...` URL into a Blob. */
export const dataUrlToBlob = (dataUrl: string): Blob => {
  const [header, base64 = ''] = dataUrl.split(',');
  const mime = /^data:([^;,]+)/.exec(header)?.[1] ?? 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
};