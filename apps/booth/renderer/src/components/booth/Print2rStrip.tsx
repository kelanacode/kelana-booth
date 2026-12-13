import React from 'react';
import type { FrameConfig } from '@photo-booth/types';
import FrameCanvas from '../FrameCanvas';
import { resolveFrameTemplate } from '../../utils/frameConfig';
import { isNative2rFrame } from '../../lib/printSheet';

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
  className?: string;
  style?: React.CSSProperties;
}> = ({ frame, className, style }) => {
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
          photoSlotCount={frame.photoSlots ?? 3}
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
          photoSlotCount={frame.photoSlots ?? 3}
          className={`${canvasClass} !absolute left-0 top-0`}
          style={{ width: halved ? '200cqw' : '100cqw' }}
        />
      )}
    </div>
  );
};

export default Print2rStrip;
