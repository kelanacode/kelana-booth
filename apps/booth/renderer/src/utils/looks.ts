import { applyDevelopPreset, type DevelopPreset } from './developPreset';
import { clamp01, oklabToRgb, rgbToOklab, smoothstep, type Rgb } from './oklab';

/**
 * Kelana's photo looks, as 3D color tables (LUTs).
 *
 * A CSS filter moves every color of the photo at once, so a look that suits
 * the clothes turns faces orange, green or blue. These looks are graded in
 * OKLab and by hue instead, so skin can be treated apart from the rest.
 *
 * Each look is baked once into a small table and applied per pixel by the same
 * code for the preview and the print, on every browser.
 */

/**
 * Lightroom presets from Emulsion Presets (MIT, (c) 2026 peva3,
 * https://github.com/peva3/EmulsionPresets); the license ships in
 * public/licenses/emulsion-presets.txt. Picked on real booth photos: presets
 * that push orange (Gold 200, Golden Glow) do not suit the booth's light.
 */
const PRESETS = {
  /** Kodak Portra 400, a little less bright and golden: the booth's light is already warm. */
  kelana: {
    exposure: 0.35, contrast: -7.5, highlights: -55, shadows: 32, whites: -2, blacks: 12,
    hue: [0, -8, -12, -15, 0, -5, 0, 0], sat: [0, -14, -8, -22.5, -10, -15, 0, 0],
    lum: [0, 15, 0, 0, 0, -10, 0, 0], shadowTone: [210, 8], highlightTone: [40, 7],
  },
  /** Fujifilm Classic Negative, with softer highlights for faces under the booth's hard light. */
  film: {
    exposure: 0, contrast: 18, highlights: -75, whites: -15, shadows: 15, blacks: -5, saturation: 5, balance: -19,
    hue: [24, 0, 0, -19, 10, -19, 0, 0], sat: [-29, -14, -34, -19, -15, -14, 0, 0],
    lum: [5, 5, 0, -14, 0, 0, 0, 0], shadowTone: [160, 19], highlightTone: [330, 9.5],
  },
  /** Prohibition Sepia, brighter for darker skin, and keeping the warm colors so faces are not plain sepia. */
  retro: {
    exposure: 0.1, contrast: 15, highlights: -40, shadows: 20, whites: -5, blacks: -10, saturation: -45,
    hue: [0, 0, -5, 0, 0, 0, 0, 0], sat: [0, 15, -12, -55, -50, -60, -40, -45], shadowTone: [35, 18],
    highlightTone: [38, 15],
  },
  /** Kodak Tri-X 400, with less lift on skin and softer highlights so bright faces keep their detail. */
  mono: {
    contrast: 26, highlights: -65, shadows: 25, whites: -15, blacks: -30,
    gray: [10, -5, -5, -25, 0, -40, 0, -5],
  },
  /** Sepia Tone. */
  booth: {
    contrast: 20, highlights: -15, shadows: 15, whites: 10, blacks: -20, balance: 25,
    gray: [20, 15, 5, -10, -15, -25, -5, 0], shadowTone: [25, 12], highlightTone: [35, 18],
  },
} satisfies Record<string, DevelopPreset>;

export type LookName = 'cerah' | keyof typeof PRESETS;

const SMOOTH = ' smooth-skin';

/** Adds (or not) the skin smoothing to a filter; it combines with every look. */
export const withSmoothSkin = (filter: string, smooth: boolean): string => (smooth ? filter + SMOOTH : filter);

/** The automatic grading, on its own or before a look: `auto-grade look(film)`. */
export const AUTO_GRADE = 'auto-grade';

/** Takes the per-photo corrections (see `photoFixes`) off a filter string. */
export const splitFilter = (filter: string | undefined): { filter: string; smooth: boolean; auto: boolean } => {
  let value = filter || 'none';
  const smooth = value.endsWith(SMOOTH);
  if (smooth) value = value.slice(0, -SMOOTH.length);
  const auto = value.startsWith(AUTO_GRADE);
  if (auto) value = value.slice(AUTO_GRADE.length).trim() || 'none';
  return { filter: value, smooth, auto };
};

/**
 * Looks travel through the same `filter` string as CSS filters, written as
 * `look(name)`. Browsers do not know it: draw with `filteredSource` (canvas)
 * or `FilteredImage` (screen).
 */
export const lookFilter = (name: LookName): string => `look(${name})`;

export const parseLook = (filter: string | undefined): LookName | null => {
  const name = /^look\((\w+)\)$/.exec(filter ?? '')?.[1];
  return name && (name === 'cerah' || Object.prototype.hasOwnProperty.call(PRESETS, name)) ? (name as LookName) : null;
};

/** 0..1: how much a color looks like skin. Every skin tone shares this hue band; only lightness differs. */
export const skinWeight = (a: number, b: number): number => {
  const chroma = Math.hypot(a, b);
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  return (
    smoothstep(10, 32, hue) * (1 - smoothstep(78, 98, hue)) *
    smoothstep(0.012, 0.035, chroma) * (1 - smoothstep(0.14, 0.2, chroma))
  );
};

/** Kelana's own bright look: lifts faces and calms orange skin, everything else stays natural. */
const applyCerah = (rgb: Rgb): Rgb => {
  const [L0, a, b] = rgbToOklab(rgb);
  const L = clamp01(L0);
  const skin = skinWeight(a, b);
  // The lift leans to the darker half, so faces already lit hard keep their detail.
  const tone = L + (0.075 + 0.02 * skin) * 4 * L * (1 - L) * (1.6 - L);
  const saturation = 1.1 - 0.22 * skin;
  return oklabToRgb(clamp01(tone) * 0.99, a * saturation, b * saturation);
};

const applyLook = (rgb: Rgb, name: LookName): Rgb =>
  name === 'cerah' ? applyCerah(rgb) : applyDevelopPreset(rgb, PRESETS[name]);

const SIZE = 33;
const tables = new Map<LookName, Float32Array>();

/** The look's color table (r fastest, like a .cube file), values 0..255. */
const getTable = (name: LookName): Float32Array => {
  const known = tables.get(name);
  if (known) return known;
  const table = new Float32Array(SIZE * SIZE * SIZE * 3);
  const last = SIZE - 1;
  let i = 0;
  for (let b = 0; b < SIZE; b += 1) {
    for (let g = 0; g < SIZE; g += 1) {
      for (let r = 0; r < SIZE; r += 1) {
        const out = applyLook([r / last, g / last, b / last], name);
        table[i] = out[0] * 255;
        table[i + 1] = out[1] * 255;
        table[i + 2] = out[2] * 255;
        i += 3;
      }
    }
  }
  tables.set(name, table);
  return table;
};

/** Applies a look to RGBA pixels in place (trilinear lookup). */
export const applyLookToPixels = (d: Uint8ClampedArray, name: LookName): void => {
  const t = getTable(name);
  const scale = (SIZE - 1) / 255;
  const stepG = SIZE * 3;
  const stepB = SIZE * SIZE * 3;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] * scale;
    const g = d[i + 1] * scale;
    const b = d[i + 2] * scale;
    // The top cell is SIZE - 2, so a full 255 interpolates to its far corner.
    const r0 = Math.min(r | 0, SIZE - 2);
    const g0 = Math.min(g | 0, SIZE - 2);
    const b0 = Math.min(b | 0, SIZE - 2);
    const fr = r - r0;
    const fg = g - g0;
    const fb = b - b0;
    const base = r0 * 3 + g0 * stepG + b0 * stepB;
    for (let c = 0; c < 3; c += 1) {
      const p = base + c;
      const c00 = t[p] + (t[p + 3] - t[p]) * fr;
      const c10 = t[p + stepG] + (t[p + stepG + 3] - t[p + stepG]) * fr;
      const c01 = t[p + stepB] + (t[p + stepB + 3] - t[p + stepB]) * fr;
      const c11 = t[p + stepB + stepG] + (t[p + stepB + stepG + 3] - t[p + stepB + stepG]) * fr;
      const c0 = c00 + (c10 - c00) * fg;
      const c1 = c01 + (c11 - c01) * fg;
      d[i + c] = c0 + (c1 - c0) * fb;
    }
  }
};
