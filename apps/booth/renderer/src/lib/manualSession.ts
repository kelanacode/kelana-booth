import { navigateToAdmin, navigateToBooth } from './navigation';
import { sessionFileUrl, type SessionRecord } from './sessions';
import { useSessionStore } from '../store/sessionStore';

/**
 * Admin-started sessions that run through the booth's own screens (frame,
 * arrange, effects, upload, print) with photos that already exist instead of a
 * camera step. See `startManualSession` in the session store.
 */

/** More than a frame ever has slots; the extras would only slow the upload down. */
export const MANUAL_MAX_PHOTOS = 12;

const PHOTO_FILE = /^photo-\d+\.jpe?g$/i;

/**
 * Longest side of a prepared photo. Phone photos are 12 MP and several MB each;
 * the frame slots, GIF and the uploaded originals never need more than this,
 * and every canvas pass and upload gets proportionally cheaper.
 */
const MANUAL_PHOTO_MAX_SIDE = 2400;
const MANUAL_PHOTO_QUALITY = 0.9;

const nextFrame = (): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, 0));

/**
 * Turns a picked/downloaded image into a downscaled JPEG **data URL**, the same
 * shape the booth's own camera shots have. The rest of the pipeline (upload,
 * IndexedDB cache, GIF) reads photos as data URLs, so a blob: URL would upload
 * as an empty file.
 */
export const prepareManualPhoto = async (source: Blob): Promise<string> => {
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, MANUAL_PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia.');
    ctx.fillStyle = '#ffffff'; // PNG/GIF transparency would turn black in a JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', MANUAL_PHOTO_QUALITY);
  } finally {
    bitmap.close();
  }
};

/** Prepares photos one at a time (yielding between them so the UI keeps painting). */
const prepareManualPhotos = async (
  sources: Blob[],
  onProgress?: (done: number, total: number) => void,
): Promise<string[]> => {
  const urls: string[] = [];
  for (const source of sources) {
    onProgress?.(urls.length, sources.length);
    await nextFrame();
    urls.push(await prepareManualPhoto(source));
  }
  onProgress?.(urls.length, sources.length);
  return urls;
};

/** Starts a manual session from picked files and opens the booth's frame screen. */
export const startManualFromFiles = async (
  files: File[],
  eventId: string | null,
  onProgress?: (done: number, total: number) => void,
): Promise<void> => {
  const urls = await prepareManualPhotos(files.slice(0, MANUAL_MAX_PHOTOS), onProgress);
  useSessionStore.getState().startManualSession(urls, { eventId });
  navigateToBooth();
};

/** Photo files of a session that can be framed again (the originals, in capture order). */
export const redoablePhotoNames = (session: Pick<SessionRecord, 'files'>): string[] =>
  session.files
    .filter((file) => file.uploaded && PHOTO_FILE.test(file.name))
    .map((file) => file.name)
    .sort()
    .slice(0, MANUAL_MAX_PHOTOS);

/**
 * Opens the frame screen for an existing session, with its own photos: the new
 * framed result replaces the old one under the same token, so the guest's link
 * and QR stay valid. Throws when the photos cannot be loaded.
 */
export const redoSessionFrame = async (session: SessionRecord): Promise<void> => {
  const names = redoablePhotoNames(session);
  if (names.length === 0) throw new Error('Sesi ini tidak punya foto asli untuk disusun ulang.');
  const blobs: Blob[] = [];
  for (const name of names) {
    const source = sessionFileUrl(session.token, name);
    if (!source) throw new Error('Galeri belum dikonfigurasi.');
    const response = await fetch(source);
    if (!response.ok) throw new Error(`Foto ${name} gagal dimuat (HTTP ${response.status}).`);
    blobs.push(await response.blob());
  }
  const urls = await prepareManualPhotos(blobs);
  useSessionStore.getState().startManualSession(urls, { token: session.token, eventId: session.event_id });
  navigateToBooth();
};

/**
 * Back to the start screen with a fresh session; a manual session goes back to
 * the admin's session list instead, where it was started from.
 */
export const resetSessionAndReturn = (): void => {
  const store = useSessionStore.getState();
  const manual = store.manualPool !== null;
  store.resetSession();
  if (manual) navigateToAdmin('sesi');
};
