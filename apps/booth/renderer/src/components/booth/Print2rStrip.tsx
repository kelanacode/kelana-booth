import React from 'react';
import type { FrameConfig } from '@photo-booth/types';
import FrameCanvas from '../FrameCanvas';
import { resolveFrameTemplate } from '../../utils/frameConfig';
import { isNative2rFrame, type PrintSize } from '../../lib/printSheet';

/**
 * How a frame lands on 2R paper, mirroring `composePrintSheet` (printSize '2r'):
 * a landscape frame is turned a quarter turn counter-clockwise first, then a
 * native 2R frame prints whole and a 4R frame prints its left half.
 */
export interface Print2rGeometry {
  /** Width / height of the printed strip. */
  ratio: number;
  /** The frame is landscape and turned upright first. */
  rotated: boolean;
  /** Only the (upright) left half prints. */
  halved: boolean;
}

export const print2rGeometry = (frame: FrameConfig): Print2rGeometry => {
  const template = resolveFrameTemplate(frame, frame.photoSlots ?? 3);
  const rotated = template.width > template.height;
  const uprightW = rotated ? template.height : template.width;
  const uprightH = rotated ? template.width : template.height;
  const halved = !isNative2rFrame(uprightW, uprightH);
  return { ratio: (halved ? uprightW / 2 : uprightW) / uprightH, rotated, halved };
};

/**
 * The part of a frame that prints on 2R paper. The strip is a size container,
 * so the frame inside is placed in strip units: halved frames are drawn twice
 * as wide and cropped; landscape frames are drawn turned and centred so their
 * upright left half (or all of it) fills the strip.
 */
export const Print2rStrip: React.FC<{
  frame: FrameConfig;
  /** The guest's photos (the result screen); omitted, the frame's placeholders show. */
  photos?: Array<string | undefined>;
  photoSlotCount?: number;
  filter?: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ frame, photos, photoSlotCount, filter, className, style }) => {
  const { ratio, rotated, halved } = print2rGeometry(frame);
  const canvasClass = '!border-0 !shadow-none';

  return (
    <div
      className={`relative overflow-hidden bg-white ${className ?? ''}`}
      style={{ aspectRatio: String(ratio), containerType: 'size', ...style }}
    >
      {rotated ? (
        // Upright, the frame is (strip width × 2 when halved) wide and the strip's height tall.
        // Drawn in its own orientation (strip height wide), turned −90° about its centre, which
        // sits on the strip's right edge when halved (so its left half shows) or mid-strip.
        <FrameCanvas
          frame={frame}
          photos={photos}
          photoSlotCount={photoSlotCount ?? frame.photoSlots ?? 3}
          filter={filter}
          className={`${canvasClass} !absolute`}
          style={{
            width: '100cqh',
            left: halved ? '100%' : '50%',
            top: '50%',
            transform: 'translate(-50%, -50%) rotate(-90deg)',
          }}
        />
      ) : (
        <FrameCanvas
          frame={frame}
          photos={photos}
          photoSlotCount={photoSlotCount ?? frame.photoSlots ?? 3}
          filter={filter}
          className={`${canvasClass} !absolute left-0 top-0`}
          style={{ width: halved ? '200cqw' : '100cqw' }}
        />
      )}
    </div>
  );
};

export default Print2rStrip;

/**
 * Width / height of what actually prints for `frame` at the booth's print
 * size: the 2R strip, or the whole 4R sheet (2:3, or 3:2 for a landscape
 * frame, which prints turned on the portrait sheet).
 */
export const printPreviewRatio = (frame: FrameConfig, photoSlotCount: number, printSize: PrintSize): number => {
  if (printSize === '2r') return print2rGeometry(frame).ratio;
  const template = resolveFrameTemplate(frame, photoSlotCount);
  return template.width > template.height ? 3 / 2 : 2 / 3;
};

/**
 * The guest's framed result, shaped like the paper it prints on: a 2R strip
 * (Print2rStrip, with the photos) or the full 4R sheet, the frame stretched to
 * it exactly as composePrintSheet does.
 */
export const PrintResultPreview: React.FC<{
  frame: FrameConfig;
  photos: Array<string | undefined>;
  photoSlotCount: number;
  filter?: string;
  printSize: PrintSize;
  className?: string;
}> = ({ frame, photos, photoSlotCount, filter, printSize, className }) => {
  if (printSize === '2r') {
    return <Print2rStrip frame={frame} photos={photos} photoSlotCount={photoSlotCount} filter={filter} className={className} style={{ width: '100%' }} />;
  }
  const template = resolveFrameTemplate(frame, photoSlotCount);
  const frameRatio = template.width / template.height;
  const boxRatio = printPreviewRatio(frame, photoSlotCount, printSize);
  return (
    <div className={`relative w-full overflow-hidden bg-white ${className ?? ''}`} style={{ aspectRatio: String(boxRatio), containerType: 'size' }}>
      <FrameCanvas
        frame={frame}
        photos={photos}
        photoSlotCount={photoSlotCount}
        filter={filter}
        className="!absolute left-0 top-0 !border-0 !shadow-none"
        style={{ width: '100cqw', transformOrigin: '0 0', transform: `scaleY(${frameRatio / boxRatio})` }}
      />
    </div>
  );
};
