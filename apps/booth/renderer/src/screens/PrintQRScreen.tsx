import React, { useEffect, useMemo, useState } from 'react';
import FrameCanvas from '../components/FrameCanvas';
import { useSessionStore } from '../store/sessionStore';
import { useBoothConfig } from '../store/boothConfigStore';
import { useBoothAppearance, appearanceSurfaceStyle } from '../store/appearanceStore';
import { withAlpha } from '../lib/appearance';
import { getSelectedPhotoUrls } from '../utils/photoSlots';
import { getCanvasFilter } from '../utils/filters';
import { generateQrDataUrl } from '../utils/qr';
import QrResultView, { type ResultsPrintState, type ResultsUploadState } from '../components/booth/QrResultView';
import PixelQrResultView from '../components/booth/PixelQrResultView';
import EmailResultModal from '../components/booth/EmailResultModal';
import { GALLERY_URL } from '../config';

/** Enlarged QR: the window height minus the dialog's title, button and margins, capped by its width. */
const MODAL_QR_SIZE = 'min(calc(100dvh - 15rem), calc(100vw - 6rem), 64rem)';

/**
 * Final booth screen: scan the QR to download. The outputs themselves were
 * previewed on the effects screen; lib/uploadJob renders and uploads every
 * file (framed print, live photo, GIF) in the background, independent of this
 * screen, so finishing early never interrupts it.
 */
export const PrintQRScreen: React.FC = () => {
  const { frame, filterId, photoSlots, printStatus, uploadStatus, downloadUrl, completeSession, sessionToken } = useSessionStore(
    (state) => ({
      frame: state.frame,
      filterId: state.filterId,
      photoSlots: state.photoSlots,
      printStatus: state.printStatus,
      uploadStatus: state.uploadStatus,
      downloadUrl: state.downloadUrl,
      completeSession: state.completeSession,
      sessionToken: state.sessionToken,
    }),
  );
  const flowMode = useBoothConfig((state) => state.flowMode);
  const printMode = useBoothConfig((state) => state.printer.printMode);
  const printerEnabled = useBoothConfig((state) => state.printer.enabled);
  const active = useBoothAppearance((state) => state.appearance);
  const { copy, theme } = active;
  const ResultView = active.startScreen.style === 'arcade' ? PixelQrResultView : QrResultView;
  // A manual (admin) session always runs the retake flow, whatever the booth is set to.
  const isManualSession = useSessionStore((state) => state.manualPool !== null);
  const isTimedFlow = flowMode === 'timed' && !isManualSession;
  // Manual mode queues the print for the operator; the customer never waits on
  // a physical print, so the screen finishes as soon as the upload/QR is ready.
  const manualPrint = printerEnabled && printMode === 'manual';

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [modalQr, setModalQr] = useState<string | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  // Email sends the /p/ gallery link, so it is offered only when that link is what the QR holds.
  const canEmail = !isTimedFlow && Boolean(GALLERY_URL) && Boolean(sessionToken) && Boolean(downloadUrl);

  // Cloud failure must never block the local experience: once the QR exists
  // (downloadUrl is set) the guest can leave while files still upload.
  // Flow 2 (timed) prints later from the dashboard, so it never waits on print.
  const uploadReady = uploadStatus === 'SUCCESS' || uploadStatus === 'ERROR' || Boolean(downloadUrl);
  const printReady =
    !printerEnabled ||
    manualPrint ||
    printStatus === 'SUCCESS' ||
    printStatus === 'ERROR' ||
    printStatus === 'READY_TO_PRINT';
  const isDone = uploadReady && (isTimedFlow || printReady);
  const canFinishSession = !isTimedFlow || isDone;

  const printState: ResultsPrintState =
    isTimedFlow || !printerEnabled
      ? 'off'
      : manualPrint || printStatus === 'QUEUED' || printStatus === 'READY_TO_PRINT'
        ? 'queued'
        : printStatus === 'SUCCESS'
          ? 'ready'
          : printStatus === 'ERROR'
            ? 'error'
            : 'printing';
  const uploadState: ResultsUploadState =
    uploadStatus === 'SUCCESS' ? 'done' : uploadStatus === 'ERROR' ? 'error' : 'uploading';
  const selectedPhotos = useMemo(() => getSelectedPhotoUrls(photoSlots), [photoSlots]);
  const frameFilter = getCanvasFilter(filterId);

  // QR as soon as the gallery session is reserved (before uploads finish).
  useEffect(() => {
    let cancelled = false;
    if (!downloadUrl) {
      setQrDataUrl(null);
      return;
    }
    generateQrDataUrl(downloadUrl, 320)
      .then((url) => !cancelled && setQrDataUrl(url))
      .catch(() => !cancelled && setQrDataUrl(null));
    return () => {
      cancelled = true;
    };
  }, [downloadUrl]);

  // Bigger QR for the enlarge modal.
  useEffect(() => {
    if (!qrOpen || !downloadUrl) {
      setModalQr(null);
      return;
    }
    let cancelled = false;
    // Rendered up to most of the screen height, so encode it large enough to stay sharp.
    generateQrDataUrl(downloadUrl, 1024)
      .then((url) => !cancelled && setModalQr(url))
      .catch(() => !cancelled && setModalQr(null));
    return () => {
      cancelled = true;
    };
  }, [qrOpen, downloadUrl]);

  useEffect(() => {
    if (!qrOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setQrOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [qrOpen]);

  return (
    <div className="print-qrpage fixed inset-0 z-40 flex select-none flex-col overflow-hidden" style={{ animation: 'pb-modal-fade 0.25s ease-out both' }}>
      <style>{`
        @media print {
          body { background: white !important; margin: 0; }
          .print-no-show { display: none !important; }
          .print-only { display: block !important; }
          .print-qrpage { position: static !important; height: auto !important; background: white !important; }
          .print-sheet-inner { width: 4in !important; height: 6in !important; margin: 0 auto !important; }
        }
      `}</style>

      {/* Print-only framed sheet (physical print safety net) */}
      {!isTimedFlow && (
        <div className="print-sheet print-only" style={{ display: 'none' }}>
          <div className="print-sheet-inner">
            <FrameCanvas
              frame={frame}
              photos={selectedPhotos}
              photoSlotCount={photoSlots.length}
              filter={frameFilter}
              photoMaxSide={2400}
              qrCodeUrl={qrDataUrl ?? undefined}
              className="h-full w-full bg-white"
              style={{ height: '100%' }}
            />
          </div>
        </div>
      )}

      <div className="print-no-show h-full w-full">
        {/* The pixel arcade style gets its football result screen; every other style the standard one. */}
        <ResultView
          copy={copy}
          theme={theme}
          isTimedFlow={isTimedFlow}
          frame={frame}
          photoUrls={selectedPhotos}
          photoSlotCount={photoSlots.length}
          filterStyle={frameFilter}
          qrDataUrl={qrDataUrl}
          printState={printState}
          uploadState={uploadState}
          isDone={isDone}
          canFinish={canFinishSession}
          surfaceStyle={appearanceSurfaceStyle(active, theme.background)}
          onFinish={completeSession}
          onOpenQr={() => setQrOpen(true)}
          onOpenEmail={canEmail ? () => setEmailOpen(true) : undefined}
        />
      </div>

      {emailOpen && sessionToken && (
        <EmailResultModal copy={copy} theme={theme} token={sessionToken} onClose={() => setEmailOpen(false)} />
      )}

      {qrOpen && (
        <div
          className="print-no-show fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: withAlpha(theme.deep, 0.9) }}
          onClick={() => setQrOpen(false)}
        >
          <div
            className="flex flex-col items-center gap-4 rounded-[18px] border-[4px] bg-white p-6"
            style={{ borderColor: theme.primary }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              className="text-center text-[clamp(0.9rem,2.4dvh,1.6rem)] font-black uppercase tracking-[0.14em]"
              style={{ color: theme.deep }}
            >
              {copy.resultsQrModalTitle}
            </h2>
            {/* As large as the window allows (title, button and margins
                take ~15rem of the height), so it is always bigger than the
                QR on the result screen behind it. */}
            {modalQr ? (
              <img
                src={modalQr}
                alt={copy.resultsQrModalTitle}
                className="rounded-[12px]"
                style={{ width: MODAL_QR_SIZE, height: MODAL_QR_SIZE, imageRendering: 'pixelated' }}
              />
            ) : (
              <div
                className="animate-pulse rounded-[12px]"
                style={{ width: MODAL_QR_SIZE, height: MODAL_QR_SIZE, backgroundColor: withAlpha(theme.deep, 0.15) }}
              />
            )}
            <button
              onClick={() => setQrOpen(false)}
              data-remote="qr-close"
              data-remote-label="Tutup QR"
              data-remote-kind="primary"
              className="rounded-full px-8 py-2.5 text-[clamp(0.7rem,1.8dvh,1.1rem)] font-black uppercase tracking-[0.14em] text-white"
              style={{ backgroundColor: theme.primary, boxShadow: '0 3px 0 rgba(0,0,0,0.15)' }}
            >
              {copy.resultsClose}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PrintQRScreen;
