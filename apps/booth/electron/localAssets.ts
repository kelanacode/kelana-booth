import { app, net, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Event asset folders on this PC: one folder per event with the frame and GIF
 * frame images plus a manifest.json describing them. The booth reads frames
 * from here in local mode instead of asking the server on every screen.
 *
 *   Documents/Kelana Booth/Aset Event/<folder>/manifest.json
 *   Documents/Kelana Booth/Aset Event/<folder>/<asset files>
 */

const MANIFEST = 'manifest.json';
const FOLDER_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;
const FILE_RE = /^[a-z0-9][a-z0-9._-]{0,80}$/i;
const DOWNLOAD_TIMEOUT_MS = 60 * 1000;

export const localAssetsRoot = (): string => path.join(app.getPath('documents'), 'Kelana Booth', 'Aset Event');

const folderPath = (folder: string): string => {
  if (!FOLDER_RE.test(folder)) throw new Error(`Nama folder tidak valid: ${folder}`);
  return path.join(localAssetsRoot(), folder);
};

const filePath = (folder: string, name: string): string => {
  if (!FILE_RE.test(name) || name === MANIFEST) throw new Error(`Nama file tidak valid: ${name}`);
  return path.join(folderPath(folder), name);
};

export interface LocalAssetFolderSummary {
  folder: string;
  eventId: string | null;
  eventName: string;
  savedAt: string;
  frameCount: number;
  gifFrameCount: number;
}

/** Every event folder with a readable manifest, newest first. */
export const listLocalAssetFolders = async (): Promise<LocalAssetFolderSummary[]> => {
  const root = localAssetsRoot();
  let entries: { name: string; isDirectory: () => boolean }[] = [];
  try {
    entries = await fs.promises.readdir(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const summaries: LocalAssetFolderSummary[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !FOLDER_RE.test(entry.name)) continue;
    try {
      const manifest = JSON.parse(await fs.promises.readFile(path.join(root, entry.name, MANIFEST), 'utf8'));
      summaries.push({
        folder: entry.name,
        eventId: manifest.eventId ?? null,
        eventName: String(manifest.eventName ?? entry.name),
        savedAt: String(manifest.savedAt ?? ''),
        frameCount: Array.isArray(manifest.frames) ? manifest.frames.length : 0,
        gifFrameCount: Array.isArray(manifest.gifFrames) ? manifest.gifFrames.length : 0,
      });
    } catch {
      // Not a finished snapshot (or edited by hand into invalid JSON): skip it.
    }
  }
  return summaries.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
};

export const readLocalAssetManifest = async (folder: string): Promise<unknown> =>
  JSON.parse(await fs.promises.readFile(path.join(folderPath(folder), MANIFEST), 'utf8'));

export const readLocalAssetFile = async (folder: string, name: string): Promise<Uint8Array> =>
  new Uint8Array(await fs.promises.readFile(filePath(folder, name)));

export interface SaveLocalAssetsPayload {
  folder: string;
  manifest: Record<string, unknown>;
  files: { name: string; url: string }[];
}

export interface SaveLocalAssetsResult {
  folder: string;
  path: string;
  saved: number;
  /** Files that could not be downloaded (the manifest keeps their server URL). */
  failed: string[];
}

const download = async (url: string): Promise<Buffer> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  try {
    const response = await net.fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Downloads every file and writes the manifest into a fresh folder, then swaps
 * it in place of the old one: a failed or interrupted save never leaves the
 * booth with half a snapshot.
 */
export const saveLocalAssets = async (
  payload: SaveLocalAssetsPayload,
  onProgress?: (done: number, total: number) => void,
): Promise<SaveLocalAssetsResult> => {
  const target = folderPath(payload.folder);
  const staging = `${target}.tmp-${Date.now()}`;
  await fs.promises.mkdir(staging, { recursive: true });
  const failed: string[] = [];
  let saved = 0;
  try {
    for (const [index, file] of payload.files.entries()) {
      onProgress?.(index, payload.files.length);
      if (!FILE_RE.test(file.name) || file.name === MANIFEST) throw new Error(`Nama file tidak valid: ${file.name}`);
      try {
        await fs.promises.writeFile(path.join(staging, file.name), await download(file.url));
        saved += 1;
      } catch (error) {
        console.error(`[localAssets] ${file.url}:`, error);
        failed.push(file.name);
      }
    }
    onProgress?.(payload.files.length, payload.files.length);
    const manifest = { ...payload.manifest, missingFiles: failed };
    await fs.promises.writeFile(path.join(staging, MANIFEST), JSON.stringify(manifest, null, 2));

    const backup = `${target}.old-${Date.now()}`;
    const hadOld = fs.existsSync(target);
    if (hadOld) await fs.promises.rename(target, backup);
    await fs.promises.rename(staging, target);
    if (hadOld) await fs.promises.rm(backup, { recursive: true, force: true });
  } catch (error) {
    await fs.promises.rm(staging, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
  return { folder: payload.folder, path: target, saved, failed };
};

export const deleteLocalAssetFolder = async (folder: string): Promise<void> => {
  await fs.promises.rm(folderPath(folder), { recursive: true, force: true });
};

/** Opens the event folder (or the root when no folder is given) in the file manager. */
export const openLocalAssetFolder = async (folder?: string | null): Promise<void> => {
  const target = folder ? folderPath(folder) : localAssetsRoot();
  await fs.promises.mkdir(target, { recursive: true });
  const error = await shell.openPath(target);
  if (error) throw new Error(error);
};
