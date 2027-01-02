import { create } from 'zustand';
import {
  PhotoSlotState,
  PhotoAttempt,
  FrameConfig,
} from '@photo-booth/types';
import { BoothPrintStatus, SessionFileState, normalizePrintStatus, normalizeUploadStatus, updateSessionRecord } from '../lib/sessions';
import { savedPrinterSettings, useBoothConfig } from './boothConfigStore';
import { rememberExtraPrints, takePlannedSession } from '../lib/plannedSessions';
import { GALLERY_URL } from '../config';
import { getSelectedPhotoUrls } from '../utils/photoSlots';
import { MAX_WORKING_EDGE, shrinkPhotoUrl, transformPhotoUrl, type PhotoTransform } from '../utils/photoTransform';
import type { GifAdjust } from '../utils/gifAdjust';
import { markQueueDone, markQueueStarted } from '../lib/queue';
import { getFrameTemplate, listBoothFrames } from '../lib/frames';
import { autoSelectedFrameId } from '../lib/boothSettings';

export type ScreenName =
  | 'CONTEXT_BUMPER'
  | 'UNLOCK'
  | 'TUTORIAL'
  | 'SELECT_FRAME'
  | 'READY'
  | 'PHOTO_CAPTURE'
  | 'PHOTO_REVIEW'
  | 'ARRANGE'
  | 'EFFECTS'
  | 'PRINT_QR'
  | 'COMPLETE';

export interface SessionStore {
  // Screen Router State
  currentScreen: ScreenName;
  setScreen: (screen: ScreenName) => void;

  // Session State Data
  sessionId: string | null;
  frame: FrameConfig | null;
  filterId: string | null;
  currentPhotoSlot: number; // 1-indexed (e.g. slot 1, 2, 3)
  photoSlots: PhotoSlotState[];
  paymentConfirmed: boolean;
  /** Voucher redeemed to start this session (voucher-locked booths only). */
  voucherId: string | null;
  /** Extra copies paid for with that voucher, on top of the usual number. */
  extraPrints: number;
  /** Frame the guest picked for this voucher before coming. */
  voucherFrameId: string | null;
  /**
   * Prints for this session, locked when it starts (the guest taps Start /
   * redeems a voucher): the admin's planned session for this queue number or
   * walk-in (Admin → Sessions), else the Setup default.
   */
  printCopies: number;
  /** Guest-queue number being served (null = walk-in). */
  queueTicketNumber: number | null;
  /**
   * Guest queue ticket this session serves (null = walk-in / queue off). Only
   * completing the whole run advances the queue; cancelling never does.
   */
  queueTicketId: string | null;
  /** Frame that queued guest picked on their phone; skips frame selection. */
  queueFrameId: string | null;
  /**
   * Manual session (admin): the photos picked from a gallery instead of shot at
   * the booth. Null for a normal session. The frame picked fills the slots from
   * this pool, then the session runs the same arrange / effects / upload steps.
   */
  manualPool: string[] | null;
  /** Event a manual session is filed under (null = none). */
  manualEventId: string | null;
  /**
   * The photos exactly as captured (selected shot per slot, capture order),
   * taken before Organize rotates / mirrors / reorders them. The GIF uses these.
   */
  originalPhotos: string[];
  /** Overlay picked for the animated GIF (null = plain GIF). */
  gifFrame: { id: string; url: string } | null;
  setGifFrame: (gifFrame: { id: string; url: string } | null) => void;
  /** Zoom / pan / mirror of the photos inside the GIF (null = as captured). */
  gifAdjust: GifAdjust | null;
  setGifAdjust: (gifAdjust: GifAdjust | null) => void;

  // Print & Sync Simulation States
  printStatus: BoothPrintStatus;
  uploadStatus: 'IDLE' | 'UPLOADING' | 'SUCCESS' | 'ERROR';
  downloadUrl: string | null;

  // When true the booth's print queue owns this session's `print_status`; the
  // store stops writing it so queue transitions (queued → printing →
  // success/error) are never clobbered by upload-status patches.
  printManagedByQueue: boolean;
  printJobId: string | null;

  // Persisted session mirror (kept in the store so status patches survive the
  // PRINT_QR component unmounting when the round advances to COMPLETE).
  sessionToken: string | null;
  // Per-token file state. Keyed by token so a late-finishing background upload
  // can keep patching its own session's files without ever touching a newer,
  // already-started session after a reset.
  sessionFilesByToken: Record<string, SessionFileState[]>;

  // Actions
  startNewSession: () => void;
  confirmPayment: () => void;
  /** Start-screen tap: straight in when the booth is open, else the unlock screen. */
  requestStart: () => void;
  /**
   * Admin: runs a session from photos that already exist (picked from a phone's
   * gallery, or an old session's photos with `token` set to redo its frame).
   * Starts at frame selection; no camera step.
   */
  startManualSession: (photoUrls: string[], options?: { token?: string | null; eventId?: string | null }) => void;
  /** Start-screen tap while the queue has a guest in line: serve that ticket. */
  startForQueueTicket: (ticketId: string, frameId: string | null, queueNumber?: number) => void;
  /** Session unlocked: a queued guest with a frame goes straight to shooting, else past the (skipped) tutorial. */
  _enterSession: () => void;
  /** A voucher was redeemed on the unlock screen: start the session. */
  unlockWithVoucher: (voucherId: string, extraPrints?: number, frameId?: string | null) => void;
  selectFrame: (frame: FrameConfig) => void;
  selectFilter: (filterId: string) => void;
  /** Replaces the frame with one carrying the guest's photo move/zoom edits. */
  updateFrameLayout: (frame: FrameConfig) => void;
  /** After the tutorial: flows 1/3 pick a frame, the timed flow starts shooting. */
  continueAfterTutorial: () => void;
  /** Organize: trade the photos of two slots (indexes into photoSlots). */
  swapPhotos: (a: number, b: number) => void;
  /** Organize: rotate 90° or mirror the photo (and its live clip) of a slot. */
  transformPhoto: (index: number, op: PhotoTransform) => Promise<void>;
  /** Shrinks oversized (DSLR) working copies once, so arranging them stays fast. Raw originals are untouched. */
  prepareArrangePhotos: () => Promise<void>;
  startCaptureFlow: () => void;
  
  // Capture & Review Actions
  addPhotoAttempt: (localPath: string, stayOnCapture?: boolean, liveFrames?: string[]) => void;
  usePhoto: () => void;
  retakePhoto: () => void;
  
  // Final actions
  startPrinting: () => void;
  setPrintStatus: (status: BoothPrintStatus) => void;
  _enqueuePrint: (token: string) => Promise<void>;
  setUploadStatus: (status: 'IDLE' | 'UPLOADING' | 'SUCCESS' | 'ERROR') => void;
  setDownloadUrl: (url: string) => void;
  setSessionToken: (token: string | null) => void;
  setSessionFilesForToken: (token: string, files: SessionFileState[]) => void;
  _syncSessionRow: () => void;
  completeSession: () => void;
  resetSession: () => void;
}

export const useSessionStore = create<SessionStore>((set, get) => ({
  currentScreen: 'CONTEXT_BUMPER',
  setScreen: (screen) => set({ currentScreen: screen }),

  sessionId: null,
  frame: null,
  filterId: null,
  currentPhotoSlot: 1,
  photoSlots: [],
  paymentConfirmed: false,
  voucherId: null,
  extraPrints: 0,
  voucherFrameId: null,
  printCopies: 1,
  queueTicketNumber: null,
  queueTicketId: null,
  queueFrameId: null,
  originalPhotos: [],
  gifFrame: null,
  setGifFrame: (gifFrame) => set({ gifFrame }),
  gifAdjust: null,
  setGifAdjust: (gifAdjust) => set({ gifAdjust }),

  printStatus: 'IDLE',
  uploadStatus: 'IDLE',
  downloadUrl: null,
  printManagedByQueue: false,
  printJobId: null,
  sessionToken: null,
  sessionFilesByToken: {},
  manualPool: null,
  manualEventId: null,

  startManualSession: (photoUrls, options = {}) => {
    const token = options.token ?? null;
    set({
      sessionId: 'session_' + Math.random().toString(36).substring(2, 11),
      frame: null,
      filterId: null,
      currentPhotoSlot: 1,
      photoSlots: [],
      paymentConfirmed: true,
      voucherId: null,
  extraPrints: 0,
  voucherFrameId: null,
      queueTicketNumber: null,
      queueTicketId: null,
      queueFrameId: null,
      originalPhotos: [],
      gifFrame: null,
      gifAdjust: null,
      printStatus: 'IDLE',
      uploadStatus: 'IDLE',
      downloadUrl: token && GALLERY_URL ? `${GALLERY_URL}/p/${token}` : null,
      printManagedByQueue: false,
      printJobId: null,
      printCopies: savedPrinterSettings().copies || 1,
      sessionToken: token,
      sessionFilesByToken: {},
      manualPool: photoUrls,
      manualEventId: options.eventId ?? null,
      currentScreen: 'SELECT_FRAME',
    });
  },

  startNewSession: () => {
    const randomId = 'session_' + Math.random().toString(36).substring(2, 11);
    set({
      sessionId: randomId,
      frame: null,
      filterId: null,
      currentPhotoSlot: 1,
      photoSlots: [],
      paymentConfirmed: false,
      voucherId: null,
  extraPrints: 0,
  voucherFrameId: null,
      queueTicketNumber: null,
      queueTicketId: null,
      queueFrameId: null,
      originalPhotos: [],
      gifFrame: null,
      gifAdjust: null,
      printStatus: 'IDLE',
      uploadStatus: 'IDLE',
      downloadUrl: null,
      printManagedByQueue: false,
      printJobId: null,
      sessionToken: null,
      sessionFilesByToken: {},
      manualPool: null,
      manualEventId: null,
      currentScreen: 'CONTEXT_BUMPER',
    });
  },

  confirmPayment: () => {
    set({ paymentConfirmed: true });
    get()._enterSession();
  },

  _enterSession: () => {
    // The session starts here: lock in its print count.
    const planned = takePlannedSession(get().queueTicketNumber);
    set({ printCopies: (planned?.copies ?? (savedPrinterSettings().copies || 1)) + get().extraPrints });
    const { queueFrameId, sessionId } = get();
    // With the admin's auto-selected default frame everyone gets that frame
    // (the queue page stops offering a choice), so a phone pick is ignored.
    // The tutorial screen is skipped: go straight to what follows it. The
    // screen is set to TUTORIAL first because continueAfterTutorial only acts
    // while it is current (its async frame load guards on it).
    const skipTutorial = () => {
      set({ currentScreen: 'TUTORIAL' });
      get().continueAfterTutorial();
    };
    if (!queueFrameId || useBoothConfig.getState().flowMode === 'timed' || autoSelectedFrameId()) {
      skipTutorial();
      return;
    }
    // The queued guest picked their frame on their phone while waiting: skip
    // the tutorial and frame selection, straight to the photo session. If the
    // frame can't be loaded (disabled, offline) fall back to the normal path.
    void getFrameTemplate(queueFrameId)
      .catch(() => null)
      .then((frame) => {
        if (get().sessionId !== sessionId) return;
        if (frame) get().selectFrame(frame);
        else {
          set({ queueFrameId: null });
          skipTutorial();
        }
      });
  },

  requestStart: () => {
    if (useBoothConfig.getState().access.mode === 'voucher') {
      set({ currentScreen: 'UNLOCK' });
      return;
    }
    get().confirmPayment();
  },

  startForQueueTicket: (ticketId, frameId, queueNumber) => {
    set({ queueTicketId: ticketId, queueFrameId: frameId, queueTicketNumber: queueNumber ?? null });
    void markQueueStarted(ticketId);
    get().requestStart();
  },

  unlockWithVoucher: (voucherId, extraPrints = 0, voucherFrameId = null) => {
    set({ voucherId, extraPrints, voucherFrameId, paymentConfirmed: true });
    get()._enterSession();
  },

  selectFrame: (frame) => {
    const config = useBoothConfig.getState();
    const flowMode = config.flowMode;
    const maxAttempts = Math.max(1, config.flow.maxAttempts);

    // Manual session: the slots are filled from the picked photos (in the order
    // they were picked, repeating them when there are fewer photos than slots),
    // then straight to arranging. There is nothing to capture.
    const pool = get().manualPool;
    if (pool && pool.length > 0) {
      const count = Math.max(1, Math.floor(frame.photoSlots ?? 3));
      const manualSlots: PhotoSlotState[] = Array.from({ length: count }, (_, i) => ({
        slotNumber: i + 1,
        maxAttempts,
        selectedAttempt: 1,
        attempts: [{ attemptNumber: 1, localPath: pool[i % pool.length], status: 'SELECTED' as const }],
      }));
      set({
        frame,
        photoSlots: manualSlots,
        currentPhotoSlot: 1,
        originalPhotos: getSelectedPhotoUrls(manualSlots).filter((url): url is string => Boolean(url)),
        currentScreen: 'ARRANGE',
      });
      return;
    }

    if (flowMode === 'timed') {
      // Timed flow: one virtual slot holding every capture taken during the
      // time budget. The frame layout is not locked to a fixed slot count —
      // the customer picks the photos later from the gallery.
      const slots: PhotoSlotState[] = [
        {
          slotNumber: 1,
          maxAttempts: 100000,
          attempts: [],
        },
      ];
      set({
        frame,
        photoSlots: slots,
        currentScreen: 'PHOTO_CAPTURE',
      });
      return;
    }

    const slotCount = Math.max(1, Math.floor(frame.photoSlots ?? 3));
    const slots: PhotoSlotState[] = Array.from({ length: slotCount }, (_, i) => ({
      slotNumber: i + 1,
      maxAttempts,
      attempts: [],
    }));

    set({
      frame,
      photoSlots: slots,
      currentScreen: 'PHOTO_CAPTURE',
    });
  },

  updateFrameLayout: (frame) => set({ frame }),

  continueAfterTutorial: () => {
    if (useBoothConfig.getState().flowMode !== 'timed') {
      const { sessionId, voucherFrameId } = get();
      const defaultFrameId = autoSelectedFrameId();
      if (!voucherFrameId && !defaultFrameId) {
        set({ currentScreen: 'SELECT_FRAME' });
        return;
      }
      // Skip frame selection: the guest picked a frame on the order page, or the
      // admin's default is used for everyone (an event with one frame of its own
      // uses that one). If it can't be loaded (hidden, deleted, offline) the guest
      // picks as usual. Only the first answer counts (double tap, reset).
      const load = voucherFrameId
        ? getFrameTemplate(voucherFrameId, true)
        : listBoothFrames().then((frames) => frames.find((f) => f.id === defaultFrameId) ?? (frames.length === 1 ? frames[0] : null));
      void load
        .catch(() => null)
        .then((frame) => {
          if (get().sessionId !== sessionId || get().currentScreen !== 'TUTORIAL') return;
          if (frame) get().selectFrame(frame);
          else set({ currentScreen: 'SELECT_FRAME' });
        });
      return;
    }
    // Timed flow: no frame at the booth (the guest picks it on the organize
    // page). One virtual slot holds every capture of the time budget.
    set({
      frame: null,
      photoSlots: [{ slotNumber: 1, maxAttempts: 100000, attempts: [] }],
      currentPhotoSlot: 1,
      currentScreen: 'PHOTO_CAPTURE',
    });
  },

  swapPhotos: (a, b) => {
    const { photoSlots } = get();
    if (a === b || !photoSlots[a] || !photoSlots[b]) return;
    // Slots keep their number; only the captured photos trade places.
    const next = photoSlots.slice();
    next[a] = { ...photoSlots[a], attempts: photoSlots[b].attempts, selectedAttempt: photoSlots[b].selectedAttempt };
    next[b] = { ...photoSlots[b], attempts: photoSlots[a].attempts, selectedAttempt: photoSlots[a].selectedAttempt };
    set({ photoSlots: next });
  },

  transformPhoto: async (index, op) => {
    const slot = get().photoSlots[index];
    const selected = slot?.selectedAttempt
      ? slot.attempts.find((attempt) => attempt.attemptNumber === slot.selectedAttempt)
      : slot?.attempts[slot.attempts.length - 1];
    if (!slot || !selected?.localPath) return;
    const [localPath, liveFrames] = await Promise.all([
      transformPhotoUrl(selected.localPath, op, 0.95, MAX_WORKING_EDGE),
      selected.liveFrames ? Promise.all(selected.liveFrames.map((frame) => transformPhotoUrl(frame, op, 0.8))) : undefined,
    ]);
    // Re-read: the guest may have reordered while the image was re-encoding.
    set((state) => ({
      photoSlots: state.photoSlots.map((s) =>
        s.attempts.includes(selected)
          ? {
              ...s,
              attempts: s.attempts.map((attempt) =>
                attempt === selected ? { ...attempt, localPath, ...(liveFrames ? { liveFrames } : {}) } : attempt,
              ),
            }
          : s,
      ),
    }));
  },

  prepareArrangePhotos: async () => {
    const { sessionId, photoSlots } = get();
    const targets = photoSlots.flatMap((slot) => {
      const attempt = slot.selectedAttempt
        ? slot.attempts.find((a) => a.attemptNumber === slot.selectedAttempt)
        : undefined;
      return attempt?.localPath ? [{ slotNumber: slot.slotNumber, attemptNumber: attempt.attemptNumber, src: attempt.localPath }] : [];
    });
    for (const target of targets) {
      let shrunk: string;
      try {
        shrunk = await shrinkPhotoUrl(target.src);
      } catch {
        continue; // keep the full-size copy rather than lose the photo
      }
      if (shrunk === target.src || get().sessionId !== sessionId) continue;
      // Re-read: only replace the very copy that was shrunk.
      set((state) => ({
        photoSlots: state.photoSlots.map((slot) =>
          slot.slotNumber !== target.slotNumber
            ? slot
            : {
                ...slot,
                attempts: slot.attempts.map((a) =>
                  a.attemptNumber === target.attemptNumber && a.localPath === target.src ? { ...a, localPath: shrunk } : a,
                ),
              },
        ),
      }));
    }
  },

  selectFilter: (filterId) => {
    // Extra taps queued while the main thread was busy must not start the
    // print/upload a second time (double enqueue).
    if (get().currentScreen === 'PRINT_QR') return;
    set({ filterId });
    get().startPrinting();
  },

  startCaptureFlow: () => {
    set({
      currentPhotoSlot: 1,
      currentScreen: 'PHOTO_CAPTURE',
    });
  },

  addPhotoAttempt: (localPath, stayOnCapture = false, liveFrames) => {
    const { currentPhotoSlot, photoSlots } = get();
    const updatedSlots = photoSlots.map((slot) => {
      if (slot.slotNumber === currentPhotoSlot) {
        const attemptNumber = slot.attempts.length + 1;
        const newAttempt: PhotoAttempt = {
          attemptNumber,
          localPath,
          status: 'CAPTURED',
          ...(liveFrames && liveFrames.length > 0 ? { liveFrames } : {}),
        };
        return {
          ...slot,
          attempts: [...slot.attempts, newAttempt],
        };
      }
      return slot;
    });

    set({
      photoSlots: updatedSlots,
      currentScreen: stayOnCapture ? 'PHOTO_CAPTURE' : 'PHOTO_REVIEW',
    });
  },

  usePhoto: () => {
    const { currentPhotoSlot, photoSlots } = get();
    const updatedSlots = photoSlots.map((slot) => {
      if (slot.slotNumber === currentPhotoSlot) {
        const selectedAttempt = slot.attempts.length;
        // Retaken shots are dropped here: the attempt stays (so the counter is
        // right) but its image and live clip are released and never uploaded.
        const updatedAttempts = slot.attempts.map((att, idx) =>
          idx + 1 === selectedAttempt
            ? { ...att, status: 'SELECTED' as const }
            : { ...att, localPath: '', liveFrames: undefined, status: 'RETAKEN' as const },
        );
        return {
          ...slot,
          attempts: updatedAttempts,
          selectedAttempt,
        };
      }
      return slot;
    });

    const isLastSlot = currentPhotoSlot >= photoSlots.length;

    if (isLastSlot) {
      // Flows 1 and 3: arrange the photos on the frame, then pick effects.
      set({
        photoSlots: updatedSlots,
        originalPhotos: getSelectedPhotoUrls(updatedSlots).filter((url): url is string => Boolean(url)),
        currentScreen: 'ARRANGE',
      });
    } else {
      set({
        photoSlots: updatedSlots,
        currentPhotoSlot: currentPhotoSlot + 1,
        currentScreen: 'PHOTO_CAPTURE',
      });
    }
  },

  retakePhoto: () => {
    const { currentPhotoSlot, photoSlots } = get();
    const maxAttempts = Math.max(1, useBoothConfig.getState().flow.maxAttempts);

    const currentSlot = photoSlots.find(s => s.slotNumber === currentPhotoSlot);
    if (!currentSlot) return;

    const attemptsCount = currentSlot.attempts.length;

    // Mark current attempt as retaken
    const updatedSlots = photoSlots.map((slot) => {
      if (slot.slotNumber === currentPhotoSlot) {
        const updatedAttempts = slot.attempts.map((att, idx) => ({
          ...att,
          status: (idx + 1 === attemptsCount ? 'RETAKEN' : att.status) as 'CAPTURED' | 'SELECTED' | 'RETAKEN',
        }));
        return {
          ...slot,
          attempts: updatedAttempts,
        };
      }
      return slot;
    });

    // If max attempts reached, we must force selection (should not happen if UI disables retake)
    if (attemptsCount >= maxAttempts) {
      // Force use the last attempt
      set({
        photoSlots: updatedSlots,
      });
      get().usePhoto();
    } else {
      set({
        photoSlots: updatedSlots,
        currentScreen: 'PHOTO_CAPTURE',
      });
    }
  },

  startPrinting: () => {
    const config = useBoothConfig.getState();
    const { printer, outputs } = config;
    // A manual session is never the timed flow, whatever the booth is set to.
    const flowMode = get().manualPool ? 'retake' : config.flowMode;
    const api = window.electronAPI?.printer;
    // Flow 2 (timed) has no booth-side print: the customer arranges the frame
    // on the /organize/:token page and the booth LISTENER regenerates + uploads
    // the framed outputs; the auto-queue sweep then enqueues framed.png.
    const queueReady =
      flowMode !== 'timed' &&
      printer.enabled &&
      Boolean(printer.queueName) &&
      Boolean(GALLERY_URL) &&
      outputs.framed &&
      typeof api?.enqueue === 'function';

    // printManagedByQueue must be decided in THIS set: switching uploadStatus to
    // UPLOADING synchronously starts the upload job (store subscriber), which
    // publishes the session token before its first await. setSessionToken only
    // enqueues when the queue already owns the print, so setting it afterwards
    // would leave the session never enqueued.
    set({
      currentScreen: 'PRINT_QR',
      printStatus: queueReady && printer.printMode === 'manual' ? 'QUEUED' : 'PRINTING',
      uploadStatus: 'UPLOADING',
      printManagedByQueue: queueReady,
      printJobId: null,
    });

    if (flowMode === 'timed') {
      return;
    }

    if (queueReady) {
      get()._syncSessionRow();
      // A session that already has its token (redoing an old session's frame)
      // never passes through the upload job's "token made" step, so queue the print here.
      const presetToken = get().sessionToken;
      if (presetToken) get().setSessionToken(presetToken);
      return;
    }

    // No usable printer/queue: keep the flow unblocked with the simulated print.
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    void sleep(4000).then(() => {
      set({ printStatus: 'SUCCESS' });
      get()._syncSessionRow();
    });
  },

  setPrintStatus: (status) => {
    set({ printStatus: status });
    get()._syncSessionRow();
  },

  _enqueuePrint: async (token) => {
    const { printer } = useBoothConfig.getState();
    const api = window.electronAPI?.printer;
    if (!api?.enqueue) {
      return;
    }
    try {
      const job = await api.enqueue({
        token,
        fileName: 'framed.png',
        queueName: printer.queueName,
        // Locked when the session started (_enterSession).
        copies: get().printCopies,
        paperSize: printer.paperSize,
        mediaType: printer.mediaType,
        quality: printer.quality,
        colorMode: printer.colorMode,
      });
      set({ printJobId: job.id });
      if (printer.printMode === 'auto') {
        await api.startBatch([job.id]);
      }
    } catch (error) {
      console.warn('[sessionStore] enqueue print failed:', error);
      set({ printManagedByQueue: false, printStatus: 'ERROR' });
      get()._syncSessionRow();
    }
  },

  setUploadStatus: (status) => {
    set({ uploadStatus: status });
    get()._syncSessionRow();
  },

  setDownloadUrl: (url) => {
    set({ downloadUrl: url });
    get()._syncSessionRow();
  },

  setSessionToken: (token) => {
    set({ sessionToken: token });
    get()._syncSessionRow();
    if (token && get().extraPrints) rememberExtraPrints(token, get().extraPrints);
    // The framed image is cached/uploaded after the token exists, so the print
    // job is enqueued here (the queue resolves the image just-in-time).
    if (token && get().printManagedByQueue && !get().printJobId) {
      void get()._enqueuePrint(token);
    }
  },

  setSessionFilesForToken: (token, files) => {
    set((state) => ({ sessionFilesByToken: { ...state.sessionFilesByToken, [token]: files } }));
    get()._syncSessionRow();
  },

  // Mirrors current session state to public.sessions. Runs from store actions
  // only, so persistence does not depend on any mounted screen, effect, or
  // subscription.
  _syncSessionRow: () => {
    const state = get();
    if (!state.sessionToken) {
      return;
    }
    if (state.printStatus === 'IDLE' && state.uploadStatus === 'IDLE') {
      return;
    }
    updateSessionRecord(state.sessionToken, {
      ...(state.printManagedByQueue ? {} : { print_status: normalizePrintStatus(state.printStatus) }),
      upload_status: normalizeUploadStatus(state.uploadStatus),
      download_url: state.downloadUrl ?? undefined,
      files: state.sessionFilesByToken[state.sessionToken] ?? [],
    });
  },

  completeSession: () => {
    const { queueTicketId } = get();
    if (queueTicketId) {
      // The numbered guest's whole run is done: this is what advances the queue.
      void markQueueDone(queueTicketId);
      set({ queueTicketId: null });
    }
    set({ currentScreen: 'COMPLETE' });
  },

  resetSession: () => {
    // Reset mid-session (the booth's home button). The queue only moves when
    // the numbered guest actually got their result (printing/upload started,
    // i.e. they reached the QR screen). Cancelled earlier, their number stays
    // at the front and the start screen offers it again; Lewati skips it.
    // Background uploads and queued prints carry on either way.
    const { queueTicketId, currentScreen, uploadStatus, printStatus } = get();
    const finished = currentScreen === 'PRINT_QR' || uploadStatus !== 'IDLE' || printStatus !== 'IDLE';
    if (queueTicketId && finished) void markQueueDone(queueTicketId);
    get().startNewSession();
  },
}));
