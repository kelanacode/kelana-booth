import type { FrameConfig } from '@photo-booth/types';
import type { GifFrame } from './gifFrames';

/**
 * Local mode: the booth reads its frames and GIF frames from an event folder
 * on this PC (Documents/Kelana Booth/Aset Event/<folder>) instead of asking the
 * server on every screen, which is slow on a poor signal.
 *
 * A folder is a snapshot made from the admin (Setup → Offline): the frames and
 * GIF frames the booth offers, with every image they use, and a manifest.json.
 * Images are handed to the screens as blob: URLs (same-origin, so canvases
 * drawing them stay exportable); toRemoteAssetUrls maps them back to the
 * server URLs before anything is sent off this PC.
 */

const SETTINGS_KEY = 'photo-booth.local-assets';
const CHANGED_EVENT = 'photo-booth:local-assets-changed';
const PLACEHOLDER = 'local-asset:';

export interface LocalAssetsSettings {
  /** Read frames and GIF frames from the folder instead of the server. */
  enabled: boolean;
  /** Event folder in use (a folder name under the assets root). */
  folder: string | null;
  /** Bumped when the folder in use is re-downloaded, so every window re-reads it. */
  revision: number;
}

/** manifest.json: image URLs are `local-asset:<file>` placeholders. */
export interface LocalAssetsManifest {
  version: 1;
  eventId: string | null;
  eventName: string;
  savedAt: string;
  frames: FrameConfig[];
  gifFrames: GifFrame[];
  /** File name → the server URL it was downloaded from. */
  remoteUrls: Record<string, string>;
  /** Files that failed to download: those images still load from the server. */
  missingFiles?: string[];
}

export interface LoadedLocalAssets {
  folder: string;
  eventName: string;
  savedAt: string;
  frames: FrameConfig[];
  gifFrames: GifFrame[];
}

const api = () => (typeof window === 'undefined' ? undefined : window.electronAPI?.localAssets);

/** Local mode only exists in the desktop app (not on the hosted pages). */
export const localAssetsSupported = (): boolean => Boolean(api());

export const readLocalAssetsSettings = (): LocalAssetsSettings => {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<LocalAssetsSettings>) : {};
    return {
      enabled: parsed.enabled === true,
      folder: typeof parsed.folder === 'string' ? parsed.folder : null,
      revision: typeof parsed.revision === 'number' ? parsed.revision : 0,
    };
  } catch {
    return { enabled: false, folder: null, revision: 0 };
  }
};

/** Saved in localStorage, which the booth and admin windows share. */
export const writeLocalAssetsSettings = (patch: Partial<LocalAssetsSettings>): LocalAssetsSettings => {
  const next = { ...readLocalAssetsSettings(), ...patch };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(CHANGED_EVENT));
  return next;
};

/** Runs `callback` when local mode changes, in this window or the other one. */
export const onLocalAssetsSettingsChange = (callback: () => void): (() => void) => {
  const onStorage = (event: StorageEvent) => event.key === SETTINGS_KEY && callback();
  window.addEventListener(CHANGED_EVENT, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGED_EVENT, callback);
    window.removeEventListener('storage', onStorage);
  };
};

/** Copies `value`, passing every string through `fn` (objects and arrays deep). */
const mapStrings = <T>(value: T, fn: (text: string) => string): T => {
  if (typeof value === 'string') return fn(value) as T;
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, fn)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapStrings(item, fn)])) as T;
  }
  return value;
};

const visitStrings = (value: unknown, fn: (text: string) => void): void => {
  if (typeof value === 'string') fn(value);
  else if (Array.isArray(value)) value.forEach((item) => visitStrings(item, fn));
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => visitStrings(item, fn));
};

// --- Reading the snapshot in use ------------------------------------------

/** blob: URL → server URL, for every image loaded in this window. */
const blobToRemote = new Map<string, string>();
let loaded: { key: string; promise: Promise<LoadedLocalAssets | null> } | null = null;

const loadFolder = async (folder: string): Promise<LoadedLocalAssets | null> => {
  const bridge = api();
  if (!bridge) return null;
  try {
    const manifest = (await bridge.manifest(folder)) as LocalAssetsManifest;
    const missing = new Set(manifest.missingFiles ?? []);
    const urls = new Map<string, string>();
    for (const [name, remote] of Object.entries(manifest.remoteUrls ?? {})) {
      if (missing.has(name)) {
        urls.set(name, remote);
        continue;
      }
      try {
        const bytes = await bridge.file(folder, name);
        const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeFor(name) }));
        blobToRemote.set(url, remote);
        urls.set(name, url);
      } catch (error) {
        // A file removed by hand: that image comes from the server again.
        console.warn(`[localAssets] ${folder}/${name} missing, using the server copy`, error);
        urls.set(name, remote);
      }
    }
    const resolve = (text: string) =>
      text.startsWith(PLACEHOLDER) ? urls.get(text.slice(PLACEHOLDER.length)) ?? text : text;
    return {
      folder,
      eventName: manifest.eventName,
      savedAt: manifest.savedAt,
      frames: mapStrings(manifest.frames ?? [], resolve),
      gifFrames: mapStrings(manifest.gifFrames ?? [], resolve),
    };
  } catch (error) {
    console.error(`[localAssets] folder ${folder} could not be read, using the server`, error);
    return null;
  }
};

/**
 * The snapshot in use, or null when local mode is off, the folder is unreadable
 * or this is not the desktop app (callers then use the server as before).
 * Loaded once per window and folder.
 */
export const loadLocalAssets = (): Promise<LoadedLocalAssets | null> => {
  const { enabled, folder, revision } = readLocalAssetsSettings();
  if (!enabled || !folder || !api()) return Promise.resolve(null);
  const key = `${folder}#${revision}`;
  if (!loaded || loaded.key !== key) {
    loaded = { key, promise: loadFolder(folder) };
  }
  return loaded.promise;
};

/** Forgets the loaded snapshot (it was replaced on disk, or another folder was picked). */
export const reloadLocalAssets = (): void => {
  loaded = null;
};

if (typeof window !== 'undefined') onLocalAssetsSettingsChange(reloadLocalAssets);

export const localFrameTemplates = async (): Promise<FrameConfig[] | null> =>
  (await loadLocalAssets())?.frames ?? null;

export const localGifFrames = async (): Promise<GifFrame[] | null> =>
  (await loadLocalAssets())?.gifFrames ?? null;

/** Undoes the blob: URLs of local images, for data that leaves this PC (uploads, session rows). */
export const toRemoteAssetUrls = <T>(value: T): T =>
  blobToRemote.size === 0 ? value : mapStrings(value, (text) => blobToRemote.get(text) ?? text);

// --- Making a snapshot ----------------------------------------------------

const mimeFor = (name: string): string => {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'svg') return 'image/svg+xml';
  return 'application/octet-stream';
};

const extensionOf = (url: string): string => {
  try {
    const ext = new URL(url).pathname.split('.').pop()?.toLowerCase() ?? '';
    return /^(png|jpe?g|webp|gif|svg)$/.test(ext) ? ext : 'png';
  } catch {
    return 'png';
  }
};

/** Folder name for an event: readable, unique per event, safe on every OS. */
export const folderNameForEvent = (event: { id: string; name: string } | null): string => {
  if (!event) return 'tanpa-event';
  const slug = event.name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'event'}-${event.id.replace(/[^a-z0-9]/gi, '').slice(0, 8).toLowerCase()}`;
};

/**
 * Saves `frames` and `gifFrames` with every image they reference into the
 * event's folder (replacing an older snapshot of that event).
 */
export const saveLocalAssetsSnapshot = async (
  event: { id: string; name: string } | null,
  frames: FrameConfig[],
  gifFrames: GifFrame[],
): Promise<{ folder: string; path: string; saved: number; failed: number; frames: number; gifFrames: number }> => {
  const bridge = api();
  if (!bridge) throw new Error('Mode lokal hanya tersedia di aplikasi booth (desktop).');

  // Snapshots are made from server data; any blob: URL left by local mode goes back to its server URL first.
  const sourceFrames = toRemoteAssetUrls(frames);
  const sourceGifFrames = toRemoteAssetUrls(gifFrames);

  const nameFor = new Map<string, string>();
  visitStrings([sourceFrames, sourceGifFrames], (text) => {
    if (/^https?:\/\//i.test(text) && !nameFor.has(text)) {
      nameFor.set(text, `asset-${String(nameFor.size + 1).padStart(3, '0')}.${extensionOf(text)}`);
    }
  });
  const toPlaceholder = (text: string) => {
    const name = nameFor.get(text);
    return name ? `${PLACEHOLDER}${name}` : text;
  };

  const manifest: LocalAssetsManifest = {
    version: 1,
    eventId: event?.id ?? null,
    eventName: event?.name ?? 'Tanpa event',
    savedAt: new Date().toISOString(),
    frames: mapStrings(sourceFrames, toPlaceholder),
    gifFrames: mapStrings(sourceGifFrames, toPlaceholder),
    remoteUrls: Object.fromEntries([...nameFor].map(([url, name]) => [name, url])),
  };
  const folder = folderNameForEvent(event);
  const result = await bridge.save({
    folder,
    manifest: manifest as unknown as Record<string, unknown>,
    files: [...nameFor].map(([url, name]) => ({ name, url })),
  });
  if (readLocalAssetsSettings().folder === folder) {
    // The folder in use was replaced: every window re-reads it.
    writeLocalAssetsSettings({ revision: Date.now() });
  }
  return {
    folder,
    path: result.path,
    saved: result.saved,
    failed: result.failed.length,
    frames: frames.length,
    gifFrames: gifFrames.length,
  };
};
