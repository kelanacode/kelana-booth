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

/** Starts a manual session from picked files and opens the booth's frame screen. */
export const startManualFromFiles = (files: File[], eventId: string | null): void => {
  const urls = files.slice(0, MANUAL_MAX_PHOTOS).map((file) => URL.createObjectURL(file));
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
  const urls: string[] = [];
  try {
    for (const name of names) {
      const source = sessionFileUrl(session.token, name);
      if (!source) throw new Error('Galeri belum dikonfigurasi.');
      const response = await fetch(source);
      if (!response.ok) throw new Error(`Foto ${name} gagal dimuat (HTTP ${response.status}).`);
      urls.push(URL.createObjectURL(await response.blob()));
    }
  } catch (error) {
    urls.forEach((url) => URL.revokeObjectURL(url));
    throw error;
  }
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
