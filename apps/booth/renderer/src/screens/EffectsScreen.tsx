import React, { useEffect, useState } from 'react';
import { useSessionStore } from '../store/sessionStore';
import { useBoothConfig } from '../store/boothConfigStore';
import { useBoothAppearance, appearanceSurfaceStyle } from '../store/appearanceStore';
import { getSelectedPhotoUrls } from '../utils/photoSlots';
import { createResultLiveFramed } from '../utils/resultExport';
import { listActiveGifFrames, resolveGifFrameChoice } from '../lib/gifFrames';
import { useGlobalBoothSettings } from '../lib/boothSettings';
import EffectsView, { type EffectsGifFrame } from '../components/booth/EffectsView';
import { warmFaces } from '../utils/faces';
import { useDeferredAction } from '../lib/useDeferredAction';
import { DEFAULT_GIF_ADJUST, isDefaultGifAdjust, type GifAdjust } from '../utils/gifAdjust';

/** Flows 1 and 3, step 2: pick the photo filter and the GIF frame, then the QR. */
export const EffectsScreen: React.FC = () => {
  const { photoSlots, originalPhotos, frame, selectFilter, setGifFrame, setGifAdjust } = useSessionStore((state) => ({
    photoSlots: state.photoSlots,
    originalPhotos: state.originalPhotos,
    frame: state.frame,
    selectFilter: state.selectFilter,
    setGifFrame: state.setGifFrame,
    setGifAdjust: state.setGifAdjust,
  }));
  const outputs = useBoothConfig((state) => state.outputs);
  const active = useBoothAppearance((state) => state.appearance);

  const [nextPending, runDeferred] = useDeferredAction();
  const boothSettings = useGlobalBoothSettings((state) => state.settings);

  const [filterId, setFilterId] = useState('original');
  // undefined until the guest taps a GIF frame: the admin's default applies.
  const [pickedGifFrameId, setGifFrameId] = useState<string | null | undefined>(undefined);
  const [gifAdjust, setGifAdjustLocal] = useState<GifAdjust>(DEFAULT_GIF_ADJUST);
  const [gifFrames, setGifFrames] = useState<EffectsGifFrame[]>([]);
  const [liveUrl, setLiveUrl] = useState<string | null>(null);
  const gifChoice = resolveGifFrameChoice(gifFrames, boothSettings, pickedGifFrameId);

  // GIF frames the admin enabled (offline: none, the plain GIF still works).
  useEffect(() => {
    let alive = true;
    listActiveGifFrames()
      .then((rows) => {
        if (alive) setGifFrames(rows.map((r) => ({ id: r.id, name: r.name, url: r.image_url, width: r.width, height: r.height, slot: r.photo_slot })));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // Find the faces once the screen has settled, so the automatic grading shows at once.
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const urls = getSelectedPhotoUrls(photoSlots).filter((url): url is string => Boolean(url));
      void warmFaces(urls, () => cancelled);
    }, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [photoSlots]);

  // The live photo is never filtered, so it is rendered once for this screen.
  useEffect(() => {
    if (!outputs.framedLive || !frame || photoSlots.length === 0) return;
    let url: string | null = null;
    let alive = true;
    // Start after the screen has painted so the first taps are not queued behind the render.
    const timer = window.setTimeout(() => {
      createResultLiveFramed(frame, photoSlots)
        .then((blob) => {
          if (!alive) return;
          url = URL.createObjectURL(blob);
          setLiveUrl(url);
        })
        .catch((error) => console.error('Live photo preview failed:', error));
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [frame, photoSlots, outputs.framedLive]);

  return (
    <div className="fixed inset-0 z-40 h-[100dvh] w-full select-none">
      <EffectsView
        copy={active.copy}
        theme={active.theme}
        frame={frame}
        photoUrls={getSelectedPhotoUrls(photoSlots)}
        gifPhotoUrls={originalPhotos}
        photoSlotCount={photoSlots.length}
        surfaceStyle={appearanceSurfaceStyle(active, active.theme.background)}
        liveUrl={liveUrl}
        showLive={outputs.framedLive}
        showGif={outputs.gif}
        gifFrames={gifFrames}
        filterId={filterId}
        gifFrameId={gifChoice.id}
        gifFrameLocked={gifChoice.locked}
        onFilterChange={setFilterId}
        onGifFrameChange={setGifFrameId}
        gifAdjust={gifAdjust}
        onGifAdjustChange={setGifAdjustLocal}
        nextPending={nextPending}
        onNext={() =>
          runDeferred(() => {
            const chosen = gifFrames.find((f) => f.id === gifChoice.id);
            setGifFrame(chosen ? { id: chosen.id, url: chosen.url } : null);
            setGifAdjust(isDefaultGifAdjust(gifAdjust) ? null : gifAdjust);
            // Starts printing + upload and moves on to the QR screen.
            selectFilter(filterId);
          })
        }
      />
    </div>
  );
};

export default EffectsScreen;
