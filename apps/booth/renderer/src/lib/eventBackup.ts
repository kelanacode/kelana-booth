import { create } from 'zustand';
import { GALLERY_URL } from '../config';
import { requireSupabase } from './supabase';
import { getUploadedBlob, sessionFileUrl, sessionPrintCopies, sessionPrintedCopies } from './sessions';

/**
 * Backup of one event: every file of every session plus the session data.
 *
 * An event easily holds gigabytes, so where the browser allows it the files go
 * straight into a folder the operator picks: nothing piles up in memory, and
 * running it again on the same folder only fetches what is not there yet. Other
 * browsers get ZIP files of limited size. The job lives here, not in a screen, so
 * it keeps running while the operator uses the rest of the admin.
 */

export interface BackupTarget {
  /** null = the sessions without an event. */
  id: string | null;
  name: string;
}

interface BackupState {
  status: 'idle' | 'running' | 'done' | 'canceled' | 'error';
  name: string;
  sessionsDone: number;
  sessionsTotal: number;
  /** Files fetched in this run, and those an earlier run had already saved. */
  saved: number;
  skipped: number;
  missing: number;
  bytes: number;
  error: string | null;
}

const IDLE: BackupState = {
  status: 'idle',
  name: '',
  sessionsDone: 0,
  sessionsTotal: 0,
  saved: 0,
  skipped: 0,
  missing: 0,
  bytes: 0,
  error: null,
};

export const useEventBackup = create<BackupState>(() => IDLE);
const patch = useEventBackup.setState;

let abort: AbortController | null = null;
export const cancelBackup = (): void => abort?.abort();
export const dismissBackup = (): void => {
  if (useEventBackup.getState().status !== 'running') patch(IDLE);
};

type DirectoryPicker = (options: { id?: string; mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
const directoryPicker = (): DirectoryPicker | undefined =>
  (window as unknown as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker?.bind(window);
export const canBackupToFolder = (): boolean => Boolean(directoryPicker());

// --- Where the files go -------------------------------------------------------

interface Sink {
  /** True when an earlier run already saved this file in full. */
  has: (dir: string, names: string[], size: number | undefined) => Promise<boolean>;
  /** `dir` is one folder name, or '' for the top of the backup. */
  write: (dir: string, name: string, data: Blob) => Promise<void>;
  finish: () => Promise<void>;
}

const folderSink = (root: FileSystemDirectoryHandle): Sink => {
  const open = (dir: string) => (dir ? root.getDirectoryHandle(dir, { create: true }) : Promise.resolve(root));
  return {
    has: async (dir, names, size) => {
      if (size === undefined) return false;
      const folder = await open(dir);
      for (const name of names) {
        const file = await folder.getFileHandle(name).then(
          (handle) => handle.getFile(),
          () => null,
        );
        if (file?.size === size) return true;
      }
      return false;
    },
    write: async (dir, name, data) => {
      const handle = await (await open(dir)).getFileHandle(name, { create: true });
      // The file only appears in full on close(), never half written.
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();
    },
    finish: async () => undefined,
  };
};

/** ZIPs are handed over at this size, so an interrupted backup keeps the finished ones. */
const ZIP_PART_BYTES = 500_000_000;

const zipSink = async (name: string): Promise<Sink> => {
  const { Zip, ZipPassThrough } = await import('fflate');
  let part = 0;
  let size = 0;
  let chunks: Blob[] = [];
  let zip: InstanceType<typeof Zip> | null = null;

  const flush = () => {
    if (!zip) return;
    zip.end();
    zip = null;
    part += 1;
    const url = URL.createObjectURL(new Blob(chunks, { type: 'application/zip' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name} - part ${part}.zip`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    chunks = [];
    size = 0;
  };

  return {
    has: async () => false,
    write: async (dir, fileName, data) => {
      const bytes = new Uint8Array(await data.arrayBuffer());
      // No await from here on: files being written at the same time must not mix.
      if (size > 0 && size + bytes.length > ZIP_PART_BYTES) flush();
      zip ??= new Zip((error, chunk) => {
        if (error) throw error;
        chunks.push(new Blob([chunk]));
      });
      const entry = new ZipPassThrough(`${name}/${dir ? `${dir}/` : ''}${fileName}`);
      zip.add(entry);
      entry.push(bytes, true);
      size += bytes.length;
    },
    finish: async () => flush(),
  };
};

// --- Reading ------------------------------------------------------------------

type Row = Record<string, unknown> & { token: string };
interface RemoteFile {
  name: string;
  size?: number;
}

const PAGE = 1000;
/** Every session row of the event, whole. The API returns at most 1000 rows at once. */
const loadRows = async (eventId: string | null): Promise<Row[]> => {
  const rows: Row[] = [];
  for (;;) {
    const query = requireSupabase().from('sessions').select('*');
    const { data, error } = await (eventId ? query.eq('event_id', eventId) : query.is('event_id', null))
      .order('created_at')
      .order('token')
      .range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < PAGE) return rows;
  }
};

const RETRY_AFTER = [1_000, 4_000, 15_000];
/** A download that receives nothing for this long is started over. */
const STALLED_AFTER = 45_000;

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      window.clearTimeout(timer);
      resolve();
    });
  });

/** Downloads a URL with retries; null when the server says it does not exist. */
const download = async (url: string, signal: AbortSignal, size?: number): Promise<Blob | null> => {
  for (let attempt = 0; ; attempt += 1) {
    signal.throwIfAborted();
    const request = new AbortController();
    const stop = () => request.abort();
    signal.addEventListener('abort', stop);
    let timer = window.setTimeout(stop, STALLED_AFTER);
    try {
      // no-store: a redone frame keeps its URL, the browser may hold the old one.
      const response = await fetch(url, { signal: request.signal, cache: 'no-store' });
      if (response.status === 404) return null;
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      const chunks: Uint8Array[] = [];
      let received = 0;
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        window.clearTimeout(timer);
        timer = window.setTimeout(stop, STALLED_AFTER);
        chunks.push(value);
        received += value.length;
      }
      if (size !== undefined && received !== size) throw new Error('incomplete download');
      return new Blob(chunks as BlobPart[], { type: response.headers.get('content-type') ?? '' });
    } catch (error) {
      signal.throwIfAborted();
      if (attempt >= RETRY_AFTER.length) throw error;
      await wait(RETRY_AFTER[attempt], signal);
    } finally {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', stop);
    }
  }
};

// --- Naming and data files ----------------------------------------------------

const safeName = (value: string): string =>
  value
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 80) || 'event';

const pad = (value: number) => String(value).padStart(2, '0');

/** Sorts by time in a file browser: 2026-12-14_1328_14sqdgs1. */
const sessionDir = (row: Row): string => {
  const date = new Date(String(row.created_at ?? ''));
  const stamp = Number.isNaN(date.getTime())
    ? 'unknown'
    : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}`;
  return safeName(`${stamp}_${row.token.slice(0, 8)}`);
};

const csvCell = (value: unknown): string => {
  const text = value === null || value === undefined ? '' : String(value);
  // A leading = + - @ would run as a formula in a spreadsheet.
  return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

const sessionsCsv = (rows: Row[]): Blob => {
  const header = ['folder', 'session', 'created_at', 'upload_status', 'print_status', 'flow', 'copies_chosen', 'copies_printed', 'social_consent', 'gallery_link'];
  const lines = rows.map((row) => {
    const meta = { meta: (row.meta ?? {}) as Record<string, unknown> };
    return [
      sessionDir(row),
      row.token,
      row.created_at,
      row.upload_status,
      row.print_status,
      meta.meta.manual === true ? 'manual' : row.flow_mode,
      sessionPrintCopies(meta),
      sessionPrintedCopies(meta),
      row.social_consent === true ? 'yes' : row.social_consent === false ? 'no' : '',
      GALLERY_URL ? `${GALLERY_URL}/p/${row.token}` : '',
    ];
  });
  // The BOM makes Excel read it as UTF-8.
  return new Blob(['\ufeff', [header, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n')], {
    type: 'text/csv',
  });
};

// --- The job ------------------------------------------------------------------

const SESSIONS_AT_ONCE = 4;

const runBackup = async (target: BackupTarget, sink: Sink, signal: AbortSignal): Promise<void> => {
  const rows = await loadRows(target.id);
  patch({ sessionsTotal: rows.length });

  let event: unknown = null;
  if (target.id) {
    const { data, error } = await requireSupabase().from('events').select('*').eq('id', target.id).maybeSingle();
    if (error) throw new Error(error.message);
    event = data;
  }
  const exportedAt = new Date().toISOString();
  await sink.write('', 'sessions.csv', sessionsCsv(rows));
  await sink.write('', 'data.json', new Blob([JSON.stringify({ exportedAt, event, sessions: rows }, null, 2)]));

  const problems: string[] = [];

  const backupSession = async (row: Row) => {
    const dir = sessionDir(row);
    const problem = (name: string, reason: string) => {
      problems.push(`${dir}/${name}: ${reason}`);
      patch((state) => ({ missing: state.missing + 1 }));
    };
    const recorded = (Array.isArray(row.files) ? (row.files as Array<{ name?: unknown }>) : [])
      .map((file) => String(file.name ?? ''))
      .filter(Boolean);

    // The gallery knows what is really stored; the row can miss late outputs.
    const files = new Map<string, RemoteFile>(recorded.map((name) => [name, { name }]));
    try {
      const list = await download(`${GALLERY_URL}/api/sessions/${encodeURIComponent(row.token)}`, signal);
      const body = list ? (JSON.parse(await list.text()) as { files?: RemoteFile[] }) : {};
      for (const file of body.files ?? []) {
        // JSON files only pass messages between the booth and the guest's page.
        if (!/\.json$/i.test(file.name)) files.set(file.name, file);
      }
    } catch {
      signal.throwIfAborted();
      // List unreachable: the recorded names are still worth trying.
    }

    for (const file of files.values()) {
      signal.throwIfAborted();
      const name = safeName(file.name);
      // framed.png is stored as a JPEG; saved as .jpg so every program opens it.
      const asJpeg = name.replace(/\.png$/i, '.jpg');
      if (await sink.has(dir, [name, asJpeg], file.size)) {
        patch((state) => ({ skipped: state.skipped + 1 }));
        continue;
      }
      let blob: Blob | null = null;
      let reason = 'not in the gallery (never uploaded, or removed)';
      try {
        blob = await download(sessionFileUrl(row.token, file.name)!, signal, file.size);
      } catch (error) {
        signal.throwIfAborted();
        reason = `download failed (${error instanceof Error ? error.message : String(error)}), run the backup again`;
      }
      // The booth keeps recent files itself; that copy is as good.
      blob ??= await getUploadedBlob(row.token, file.name);
      if (!blob) {
        problem(name, reason);
        continue;
      }
      await sink.write(dir, blob.type.startsWith('image/jpeg') ? asJpeg : name, blob);
      const { size } = blob;
      patch((state) => ({ saved: state.saved + 1, bytes: state.bytes + size }));
    }
    patch((state) => ({ sessionsDone: state.sessionsDone + 1 }));
  };

  const queue = rows.slice();
  const worker = async () => {
    for (let row = queue.shift(); row; row = queue.shift()) {
      signal.throwIfAborted();
      await backupSession(row);
    }
  };
  await Promise.all(Array.from({ length: Math.min(SESSIONS_AT_ONCE, rows.length) }, worker));

  const { saved, skipped } = useEventBackup.getState();
  const report = [
    `Backup of ${target.name}`,
    `Finished: ${new Date().toLocaleString()}`,
    `Sessions: ${rows.length}`,
    `Files: ${saved + skipped} saved, ${problems.length} missing`,
    '',
    ...(problems.length > 0 ? ['Missing files:', ...problems.sort()] : ['Every file was saved.']),
  ];
  await sink.write('', 'backup-report.txt', new Blob([report.join('\r\n')], { type: 'text/plain' }));
  await sink.finish();
};

const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
  event.preventDefault();
  event.returnValue = '';
};

/**
 * Starts a backup. Must be called from a click (the folder picker needs one).
 * Resolves true once it is running, false when the picker was closed.
 */
export const startBackup = async (target: BackupTarget): Promise<boolean> => {
  if (useEventBackup.getState().status === 'running') throw new Error('A backup is already running.');
  if (!GALLERY_URL) throw new Error('Gallery is not configured (VITE_GALLERY_URL).');
  const name = safeName(`Backup ${target.name}`);

  let sink: Sink;
  const pick = directoryPicker();
  if (pick) {
    try {
      const parent = await pick({ id: 'event-backup', mode: 'readwrite' });
      // Picking the backup folder itself again continues in it.
      sink = folderSink(parent.name === name ? parent : await parent.getDirectoryHandle(name, { create: true }));
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      // The desktop app may refuse folder access; downloads always work there.
      if (!window.electronAPI) throw error;
      sink = await zipSink(name);
    }
  } else {
    sink = await zipSink(name);
  }

  const controller = new AbortController();
  abort = controller;
  patch({ ...IDLE, status: 'running', name: target.name });
  window.addEventListener('beforeunload', warnBeforeLeaving);
  // Keeps a laptop from falling asleep halfway, where supported.
  const awake = await navigator.wakeLock?.request('screen').catch(() => null);

  void runBackup(target, sink, controller.signal)
    .then(
      () => patch({ status: 'done' }),
      (error) => {
        if (controller.signal.aborted) {
          patch({ status: 'canceled' });
          return;
        }
        // One worker failed for good (disk full, folder gone): stop the others.
        controller.abort();
        patch({ status: 'error', error: error instanceof Error ? error.message : String(error) });
      },
    )
    .finally(() => {
      window.removeEventListener('beforeunload', warnBeforeLeaving);
      void awake?.release().catch(() => undefined);
    });
  return true;
};
