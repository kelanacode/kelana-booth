/**
 * Kelana's own photo looks, as 3D color tables (LUTs).
 *
 * A CSS filter moves every color of the photo at once, so a look that suits
 * the clothes turns faces orange, green or blue. These looks are graded in
 * OKLab instead, where skin can be told apart from the rest: saturation and
 * tints apply fully to everything else and only lightly to skin.
 *
 * Each look is baked once into a small table and applied per pixel by the same
 * code for the preview and the print, on every browser.
 */

type Rgb = [number, number, number];

interface Grade {
  /** Brightens the midtones (negative darkens); black and white stay put. */
  mid: number;
  /** S-curve strength: positive adds contrast, negative softens. */
  contrast: number;
  /** Output lightness of pure black / pure white (faded film look). */
  black: number;
  white: number;
  /** Color strength outside skin, and on skin. */
  saturation: number;
  skinSaturation: number;
  /** Extra midtone light on skin only. Evens the light; never bleaches. */
  skinLight: number;
  /** OKLab [a, b] tint of shadows and highlights (a: green to red, b: blue to yellow). */
  shadowTint: [number, number];
  highlightTint: [number, number];
  /** Black & white first; the tints then tone it. */
  mono?: boolean;
}

const GRADES = {
  cerah: {
    mid: 0.075, contrast: 0, black: 0, white: 0.99, saturation: 1.1, skinSaturation: 0.88, skinLight: 0.02,
    shadowTint: [0, 0], highlightTint: [0, 0],
  },
  kelana: {
    mid: 0.03, contrast: 0.1, black: 0.06, white: 0.97, saturation: 0.98, skinSaturation: 0.92, skinLight: 0.02,
    shadowTint: [0.01, 0.014], highlightTint: [0.007, 0.036],
  },
  film: {
    mid: 0.025, contrast: 0.05, black: 0.14, white: 0.96, saturation: 0.74, skinSaturation: 0.84, skinLight: 0.015,
    shadowTint: [-0.007, -0.006], highlightTint: [0.002, 0.018],
  },
  rose: {
    mid: 0.045, contrast: 0, black: 0.07, white: 0.98, saturation: 0.86, skinSaturation: 0.9, skinLight: 0.02,
    shadowTint: [0.013, -0.002], highlightTint: [0.014, 0.002],
  },
  mono: {
    mid: 0.035, contrast: 0.55, black: 0.01, white: 0.98, saturation: 0, skinSaturation: 0, skinLight: 0,
    shadowTint: [0, 0], highlightTint: [0, 0], mono: true,
  },
  booth: {
    mid: 0.015, contrast: 1.1, black: 0.1, white: 0.95, saturation: 0, skinSaturation: 0, skinLight: 0,
    shadowTint: [0.01, 0.016], highlightTint: [0.007, 0.034], mono: true,
  },
} satisfies Record<string, Grade>;

export type LookName = keyof typeof GRADES;

/**
 * Looks travel through the same `filter` string as CSS filters, written as
 * `look(name)`. Browsers do not know it: draw with `filteredSource` (canvas)
 * or `FilteredImage` (screen).
 */
export const lookFilter = (name: LookName): string => `look(${name})`;

export const parseLook = (filter: string | undefined): LookName | null => {
  const name = /^look\((\w+)\)$/.exec(filter ?? '')?.[1];
  return name && Object.prototype.hasOwnProperty.call(GRADES, name) ? (name as LookName) : null;
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** OKLab, https://bottosson.github.io/posts/oklab/ */
const rgbToOklab = ([red, green, blue]: Rgb): Rgb => {
  const r = toLinear(red);
  const g = toLinear(green);
  const b = toLinear(blue);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

const oklabToLinear = (L: number, a: number, b: number): Rgb => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
};

/** Out-of-range colors lose saturation, not hue (plain clipping shifts skin to yellow). */
const oklabToRgb = (L: number, a: number, b: number): Rgb => {
  const fits = (c: Rgb) => c.every((v) => v >= -0.0005 && v <= 1.0005);
  let linear = oklabToLinear(L, a, b);
  if (!fits(linear)) {
    let low = 0;
    let high = 1;
    for (let i = 0; i < 10; i += 1) {
      const k = (low + high) / 2;
      if (fits(oklabToLinear(L, a * k, b * k))) low = k;
      else high = k;
    }
    linear = oklabToLinear(L, a * low, b * low);
  }
  return [toGamma(clamp01(linear[0])), toGamma(clamp01(linear[1])), toGamma(clamp01(linear[2]))];
};

const smoothstep = (from: number, to: number, v: number) => {
  const t = clamp01((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** 0..1: how much a color looks like skin. Every skin tone shares this hue band; only lightness differs. */
const skinWeight = (a: number, b: number): number => {
  const chroma = Math.hypot(a, b);
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  return (
    smoothstep(10, 32, hue) * (1 - smoothstep(78, 98, hue)) *
    smoothstep(0.012, 0.035, chroma) * (1 - smoothstep(0.14, 0.2, chroma))
  );
};

const applyGrade = (rgb: Rgb, grade: Grade): Rgb => {
  let [L, a, b] = rgbToOklab(rgb);
  L = clamp01(L);
  const skin = grade.mono ? 0 : skinWeight(a, b);
  const bump = 4 * L * (1 - L);
  // Each term is zero at black and white, and the sum keeps rising in between.
  // The lift leans to the darker half, so faces already lit hard keep their detail.
  let tone = L + (grade.mid + grade.skinLight * skin) * bump * (1.6 - L);
  tone += grade.contrast * 0.5 * (L - 0.55) * bump * 0.5;
  tone = grade.black + clamp01(tone) * (grade.white - grade.black);

  const saturation = grade.mono ? 0 : grade.saturation + (grade.skinSaturation - grade.saturation) * skin;
  // Tints fade out at pure black / white, and are held back on skin.
  const tint = (1 - 0.6 * skin) * Math.min(1, 6 * L * (1 - L) + 0.15);
  const shadow = (1 - L) ** 1.5;
  const highlight = L ** 1.5;
  a = a * saturation + tint * (grade.shadowTint[0] * shadow + grade.highlightTint[0] * highlight);
  b = b * saturation + tint * (grade.shadowTint[1] * shadow + grade.highlightTint[1] * highlight);
  return oklabToRgb(tone, a, b);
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
        const out = applyGrade([r / last, g / last, b / last], GRADES[name]);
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
