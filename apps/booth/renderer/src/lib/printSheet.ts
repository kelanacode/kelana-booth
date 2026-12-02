/**
 * The booth's print layout: a borderless 4R (4 × 6 in = 101.6 × 152.4 mm)
 * portrait sheet at 600 dpi (2400 × 3600 px), printed on the Epson L8050.
 *
 * The framed photo fills the whole sheet (no white margin, no offset); the
 * printer's borderless mode slightly over-prints the edges, so keep important
 * content ~3 mm inside. The framed photo is rendered straight to 2400 × 3600 px (see
 * renderComposition `targetWidth`) and sent to the printer as lossless PNG.
 *
 * History: this layout was tuned for the Canon SELPHY CP1000 (97 × 140 mm box,
 * 1.5 / 4.5 mm offsets, driver enlarging the page ~5.7%). See git history.
 */

const DPI = 600;
const MM_PER_INCH = 25.4;
const mmToPx = (mm: number) => Math.round((mm / MM_PER_INCH) * DPI);

/** The whole print sheet: 4R, 102 × 152 mm (exactly 4 × 6 in = 101.6 × 152.4) at 600 dpi (2400 × 3600 px). */
export const PRINT_SHEET = { width: 4 * DPI, height: 6 * DPI };

/**
 * Where the frame starts, in mm from the sheet's top. 4.5 mm is the Windows
 * (Canon driver) tuning above. Gutenprint on Ubuntu places the card ~2 mm
 * lower on the printed area — at 4.5 mm the top was cut and ~2 mm of white
 * showed at the bottom (Nov 2026) — so Ubuntu starts at 6.4 mm: 1.9 mm here is
 * 2 mm on the card, since both drivers enlarge the sheet ~5.7% (1181 → 1248 px).
 * Each booth fine-tunes it in Booth Setup → Printer → Frame top.
 */
export const WINDOWS_FRAME_TOP_MM = 0;
export const GUTENPRINT_FRAME_TOP_MM = 0;
/** The frame fills the whole sheet (borderless 4R), so it has no vertical slack. */
export const FRAME_TOP_MAX_MM = 0;

/**
 * What the L8050 driver's borderless mode cuts off at each edge, in mm
 * (calibration print 2026-12-02: first visible ruler mark top 2, bottom ~5,
 * left 2, right ~2.2 (its "0" label sits 3 mm in from the edge and was half cut), plus 0.5 mm safety). The framed photo is fitted inside the rest.
 */
export const BORDERLESS_CROP_MM = { top: 2.5, bottom: 5.5, left: 2.5, right: 2.2 };

/** The frame's place on the sheet: all of it, 4R (2400 × 3600 px). */
export const PRINT_FRAME_BOX = {
  left: 0,
  top: 0,
  width: PRINT_SHEET.width,
  height: PRINT_SHEET.height,
  widthMm: 101.6,
  heightMm: 152.4,
};

/**
 * Composes `artwork` (the framed photo) into the print sheet: resized to the
 * frame box on a white sheet, its top `frameTopMm` from the sheet's top (the
 * booth's printer setting). A landscape frame is turned a quarter turn
 * counter-clockwise onto the portrait sheet first.
 */
export const composePrintSheet = (
  artwork: HTMLCanvasElement | ImageBitmap,
  frameTopMm: number = WINDOWS_FRAME_TOP_MM,
): HTMLCanvasElement => {
  const sheet = document.createElement('canvas');
  sheet.width = PRINT_SHEET.width;
  sheet.height = PRINT_SHEET.height;
  const ctx = sheet.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.imageSmoothingQuality = 'high';

  const { left, width, height } = PRINT_FRAME_BOX;
  const topMm = Number.isFinite(frameTopMm) ? frameTopMm : WINDOWS_FRAME_TOP_MM;
  const top = Math.min(sheet.height - height, Math.max(0, mmToPx(topMm)));

  const drawArt = (x: number, y: number, w: number, h: number) => {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    if (artwork.width > artwork.height) {
      ctx.rotate(-Math.PI / 2);
      ctx.drawImage(artwork, -h / 2, -w / 2, h, w);
    } else {
      ctx.drawImage(artwork, -w / 2, -h / 2, w, h);
    }
    ctx.restore();
  };

  // Layer 1: the artwork over the whole sheet. Only the strips the printer's
  // borderless over-print pushes off the paper show this, so no white edge appears.
  drawArt(left, top, width, height);
  // Layer 2: the artwork scaled into the area that actually lands on the paper.
  const l = mmToPx(BORDERLESS_CROP_MM.left);
  const r = mmToPx(BORDERLESS_CROP_MM.right);
  const t = mmToPx(BORDERLESS_CROP_MM.top);
  const b = mmToPx(BORDERLESS_CROP_MM.bottom);
  drawArt(left + l, top + t, width - l - r, height - t - b);
  return sheet;
};

/** Lossless PNG: no compression artefacts reach the printer (JPEG would add them). */
export const printSheetDataUrl = (sheet: HTMLCanvasElement): string => sheet.toDataURL('image/png');

/** The print sheet (JPEG data URL) for a session's framed photo. */
export const framedToPrintSheet = async (framed: Blob, frameTopMm?: number): Promise<string> => {
  const artwork = await createImageBitmap(framed);
  try {
    return printSheetDataUrl(composePrintSheet(artwork, frameTopMm));
  } finally {
    artwork.close();
  }
};

export interface ArtworkPrintFit {
  /** The frame box, turned to the artwork's orientation, in mm. */
  boxMm: { width: number; height: number };
  /** Artwork size that fills the box exactly at the print resolution (600 dpi). */
  idealPx: { width: number; height: number };
  /** Resolution the artwork prints at (its lower axis). */
  dpi: number;
  /** How much printing stretches one axis against the other, in percent. */
  stretchPct: number;
  /** The axis printing squeezes when the shape differs from the box. */
  squeezed: 'height' | 'width';
}

/** How `width`×`height` artwork (a frame canvas) lands in the print's frame box. */
export const artworkPrintFit = (width: number, height: number): ArtworkPrintFit => {
  const turn = width > height;
  const box = PRINT_FRAME_BOX;
  const boxW = turn ? box.height : box.width;
  const boxH = turn ? box.width : box.height;
  const sx = boxW / width;
  const sy = boxH / height;
  return {
    boxMm: turn
      ? { width: box.heightMm, height: box.widthMm }
      : { width: box.widthMm, height: box.heightMm },
    idealPx: { width: boxW, height: boxH },
    dpi: DPI / Math.max(sx, sy),
    stretchPct: (Math.max(sx, sy) / Math.min(sx, sy) - 1) * 100,
    squeezed: sy < sx ? 'height' : 'width',
  };
};
