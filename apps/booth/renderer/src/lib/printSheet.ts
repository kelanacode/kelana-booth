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
 * What the booth prints: `4r` fills the whole 4R sheet. `2r` keeps the sheet
 * (and so the printer's calibration and paper-size check) at 4R, but prints
 * only a 2 × 6 in strip, centred on it, for 2R paper loaded in the tray.
 */
export type PrintSize = '4r' | '2r';

/** The 2R strip's place on the 4R sheet: 2 × 6 in, centred horizontally. */
export const PRINT_FRAME_BOX_2R = {
  left: (PRINT_SHEET.width - 2 * DPI) / 2,
  top: 0,
  width: 2 * DPI,
  height: PRINT_SHEET.height,
  widthMm: 50.8,
  heightMm: 152.4,
};

/**
 * A frame template made for 2R is already a strip (about 1:3). A 4R template
 * is 2:3 (two identical strips side by side, cut in half for 2R).
 */
const NATIVE_2R_MAX_RATIO = 0.55;
export const isNative2rFrame = (width: number, height: number): boolean =>
  Math.min(width, height) / Math.max(width, height) < NATIVE_2R_MAX_RATIO;

/**
 * Composes `artwork` (the framed photo) into the print sheet: resized to the
 * frame box on a white sheet, its top `frameTopMm` from the sheet's top (the
 * booth's printer setting). A landscape frame is turned a quarter turn
 * counter-clockwise onto the portrait sheet first.
 *
 * `printSize` '2r': a 2R-shaped frame is centred on the sheet as is; a 4R
 * frame is cut in half (its left half, one strip) and that half is centred.
 * `shift2rMm` moves the strip sideways (+ right, - left) when the paper does
 * not sit exactly mid-sheet in the tray.
 */
export const composePrintSheet = (
  artwork: HTMLCanvasElement | ImageBitmap,
  frameTopMm: number = WINDOWS_FRAME_TOP_MM,
  printSize: PrintSize = '4r',
  shift2rMm = 0,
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

  const is2r = printSize === '2r';
  const box = is2r ? PRINT_FRAME_BOX_2R : PRINT_FRAME_BOX;
  const { width, height } = box;
  const left = is2r && Number.isFinite(shift2rMm) ? box.left + mmToPx(shift2rMm) : box.left;
  const topMm = Number.isFinite(frameTopMm) ? frameTopMm : WINDOWS_FRAME_TOP_MM;
  const top = Math.min(sheet.height - height, Math.max(0, mmToPx(topMm)));

  // The artwork turned upright (portrait), so the 2R half-cut works on one shape.
  let source: HTMLCanvasElement | ImageBitmap = artwork;
  if (is2r && artwork.width > artwork.height) {
    const upright = document.createElement('canvas');
    upright.width = artwork.height;
    upright.height = artwork.width;
    const uctx = upright.getContext('2d');
    if (!uctx) {
      throw new Error('2D canvas context unavailable');
    }
    uctx.imageSmoothingQuality = 'high';
    uctx.translate(upright.width / 2, upright.height / 2);
    uctx.rotate(-Math.PI / 2);
    uctx.drawImage(artwork, -artwork.width / 2, -artwork.height / 2);
    source = upright;
  }
  // Part of the artwork to print: all of it, or (2R, 4R frame) its left half.
  const halve = is2r && !isNative2rFrame(source.width, source.height);
  const sw = halve ? Math.floor(source.width / 2) : source.width;

  const drawArt = (x: number, y: number, w: number, h: number) => {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    if (is2r) {
      ctx.drawImage(source, 0, 0, sw, source.height, -w / 2, -h / 2, w, h);
    } else if (artwork.width > artwork.height) {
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
  // 2R: the strip sits mid-sheet, away from the left/right edges, so only top/bottom apply.
  const l = is2r ? 0 : mmToPx(BORDERLESS_CROP_MM.left);
  const r = is2r ? 0 : mmToPx(BORDERLESS_CROP_MM.right);
  const t = mmToPx(BORDERLESS_CROP_MM.top);
  const b = mmToPx(BORDERLESS_CROP_MM.bottom);
  drawArt(left + l, top + t, width - l - r, height - t - b);
  return sheet;
};

/** Lossless PNG: no compression artefacts reach the printer (JPEG would add them). */
export const printSheetDataUrl = (sheet: HTMLCanvasElement): string => sheet.toDataURL('image/png');

/** The print sheet (JPEG data URL) for a session's framed photo. */
export const framedToPrintSheet = async (
  framed: Blob,
  frameTopMm?: number,
  printSize?: PrintSize,
  shift2rMm?: number,
): Promise<string> => {
  const artwork = await createImageBitmap(framed);
  try {
    return printSheetDataUrl(composePrintSheet(artwork, frameTopMm, printSize, shift2rMm));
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
