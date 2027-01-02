import { applyDevelopPreset, type DevelopPreset } from './developPreset';
import { smoothstep } from './oklab';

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
 * Based on Lightroom presets of Emulsion Presets (MIT, (c) 2026 peva3,
 * https://github.com/peva3/EmulsionPresets; the license ships in
 * public/licenses/emulsion-presets.txt), tuned on real booth photos. Each look
 * turns the dark backdrop its own color (olive, gray, brown), so they are easy
 * to tell apart. Lifting the dark areas would show the camera's noise.
 */
const PRESETS = {
  /** Prohibition Sepia, brighter for darker skin, and keeping the warm colors so faces are not plain sepia. */
  retro: {
    exposure: 0.1, contrast: 15, highlights: -40, shadows: 20, whites: -5, blacks: -10, saturation: -45,
    hue: [0, 0, -5, 0, 0, 0, 0, 0], sat: [0, 15, -12, -55, -50, -60, -40, -45], shadowTone: [58, 24],
    highlightTone: [48, 18],
  },
  /** Kodak Tri-X 400, with less lift on skin and softer highlights so bright faces keep their detail. */
  mono: {
    contrast: 26, highlights: -65, shadows: 25, whites: -15, blacks: -30,
    gray: [10, -5, -5, -15, 0, -20, 0, -5],
  },
  /** Sepia Tone, with a stronger brown so it is not taken for Mono. */
  vintage: {
    contrast: 20, highlights: -30, shadows: 10, whites: 0, blacks: -20, balance: 10,
    gray: [20, 10, 5, -10, -15, -25, -5, 0], shadowTone: [26, 38], highlightTone: [36, 42],
  },
} satisfies Record<string, DevelopPreset>;

export type LookName = keyof typeof PRESETS;

/** The automatic grading (see `autoGrade`), written where a look or a CSS filter would be. */
export const AUTO_GRADE = 'auto-grade';

/**
 * Looks travel through the same `filter` string as CSS filters, written as
 * `look(name)`. Browsers do not know it: draw with `filteredSource` (canvas)
 * or `FilteredImage` (screen).
 */
export const lookFilter = (name: LookName): string => `look(${name})`;

export const parseLook = (filter: string | undefined): LookName | null => {
  const name = /^look\((\w+)\)$/.exec(filter ?? '')?.[1];
  return name && Object.prototype.hasOwnProperty.call(PRESETS, name) ? (name as LookName) : null;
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
        const out = applyDevelopPreset([r / last, g / last, b / last], PRESETS[name]);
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
