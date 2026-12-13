import React, { useEffect, useRef, useState } from 'react';
import { FrameConfig } from '@photo-booth/types';
import { MOCK_FRAMES } from '../data/mockData';
import { useFramesWithDrafts } from '../hooks/useFramesWithDrafts';
import { listFrameTemplates } from '../lib/frames';
import { useGlobalBoothSettings } from '../lib/boothSettings';
import { useSessionStore } from '../store/sessionStore';
import { useBoothAppearance } from '../store/appearanceStore';
import { useBoothConfig } from '../store/boothConfigStore';
import FrameSelectionView from '../components/booth/FrameSelectionView';

export const FrameSelectionScreen: React.FC = () => {
  const selectFrame = useSessionStore((state) => state.selectFrame);
  const { copy, theme } = useBoothAppearance((state) => state.appearance);
  const printSize = useBoothConfig((state) => state.printer.printSize);
  const [frames, setFrames] = useState<FrameConfig[]>(MOCK_FRAMES);
  const [isLoading, setIsLoading] = useState(true);
  const framesWithDrafts = useFramesWithDrafts(frames, 3);
  const [selected, setSelected] = useState<FrameConfig | null>(null);

  useEffect(() => {
    let cancelled = false;
    listFrameTemplates()
      .then((remote) => {
        if (!cancelled && remote.length > 0) {
          setFrames(remote);
        }
      })
      .catch(() => {
        // Fall back to local MOCK_FRAMES when Supabase is unreachable/unconfigured.
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Pre-select the admin's default frame once the list is in: the preview
  // opens on it, so confirming is one tap. Closing it shows the full grid.
  const preselected = useRef(false);
  useEffect(() => {
    if (isLoading || preselected.current) return;
    preselected.current = true;
    const defaultId = useGlobalBoothSettings.getState().settings?.defaultFrameId;
    const preset = defaultId ? framesWithDrafts.find((frame) => frame.id === defaultId) : undefined;
    if (preset) setSelected(preset);
  }, [isLoading, framesWithDrafts]);

  const handleConfirm = () => {
    if (selected) {
      selectFrame(selected);
    }
  };

  return (
    // 2R: the clothesline wall spans the whole screen, edge to edge, over the
    // booth background; 4R keeps the framed grid inside the page shell.
    <div className={printSize === '2r' ? 'fixed inset-0 z-40 h-[100dvh] w-full' : 'relative h-[calc(100dvh-3rem)]'}>
      <FrameSelectionView
        copy={copy}
        theme={theme}
        frames={framesWithDrafts}
        isLoading={isLoading}
        selected={selected}
        onSelect={setSelected}
        onClose={() => setSelected(null)}
        onConfirm={handleConfirm}
        fullscreenModal
        printSize={printSize}
      />
    </div>
  );
};

export default FrameSelectionScreen;
