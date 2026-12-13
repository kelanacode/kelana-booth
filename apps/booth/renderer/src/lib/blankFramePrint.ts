import type { FrameConfig, PhotoSlotState } from '@photo-booth/types';
import { renderComposition } from '../utils/resultExport';
import { resolveFrameTemplate } from '../utils/frameConfig';
import { savedPrinterSettings } from '../store/boothConfigStore';
import { composePrintSheet, printSheetDataUrl, PRINT_SHEET } from './printSheet';

/**
 * Print a frame with no photos: each photo area shows only its slot colour
 * (areas sharing a source photo share a colour), so the layout can be checked
 * on paper. Colours follow the usual key colours of frame artwork.
 */
const SLOT_COLORS = ['#f97316', '#00bd65', '#fd5056', '#3b82f6', '#e11d9a', '#facc15', '#06b6d4', '#8b5cf6'];

const solidDataUrl = (color: string): string => {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 8;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 8, 8);
  }
  return canvas.toDataURL('image/png');
};

export const blankFramePrintSheet = async (frame: FrameConfig): Promise<string> => {
  const slotCount = frame.photoSlots ?? 3;
  const template = resolveFrameTemplate(frame, slotCount);
  const sources = Math.max(1, ...template.photoSlots.map((slot) => slot.sourcePhotoSlot ?? slot.slotNumber));
  const photoSlots: PhotoSlotState[] = Array.from({ length: sources }, (_, index) => ({
    slotNumber: index + 1,
    maxAttempts: 1,
    attempts: [
      {
        attemptNumber: 1,
        localPath: solidDataUrl(SLOT_COLORS[index % SLOT_COLORS.length]),
        status: 'SELECTED' as const,
      },
    ],
    selectedAttempt: 1,
  }));
  const canvas = await renderComposition(frame, photoSlots, null, {
    includeFrame: true,
    template,
    targetWidth: PRINT_SHEET.width,
  });
  const { frameTopMm, printSize, shift2rMm } = savedPrinterSettings();
  return printSheetDataUrl(composePrintSheet(canvas, frameTopMm, printSize, shift2rMm));
};

/** Sends the colour-only frame to the configured printer (a single copy). */
export const printBlankFrame = async (frame: FrameConfig): Promise<{ ok: boolean; error?: string }> => {
  const api = window.electronAPI?.printer;
  if (typeof api?.print !== 'function') {
    return { ok: false, error: 'Printer bridge unavailable — running outside Electron.' };
  }
  const printer = savedPrinterSettings();
  if (!printer.queueName) {
    return { ok: false, error: 'No printer selected in Booth Setup.' };
  }
  const result = await api.print({
    dataUrl: await blankFramePrintSheet(frame),
    fileName: 'frame-slots.png',
    queueName: printer.queueName,
    copies: 1,
    paperSize: printer.paperSize,
    mediaType: printer.mediaType,
    quality: printer.quality,
    colorMode: printer.colorMode,
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error ?? 'unknown error' };
};
