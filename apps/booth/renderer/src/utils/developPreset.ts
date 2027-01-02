import { clamp01, oklabToRgb, rgbToOklab, smoothstep, toGamma, toLinear, type Rgb } from './oklab';

/** Red, orange, yellow, green, aqua, blue, purple, magenta: Lightroom's color mixer bands. */
type Bands = [number, number, number, number, number, number, number, number];

/** The color settings of a Lightroom preset, on Lightroom's own scales (-100..100, hues in degrees). */
export interface DevelopPreset {
  exposure?: number;
  contrast?: number;
  highlights?: number;
  shadows?: number;
  whites?: number;
  blacks?: number;
  saturation?: number;
  vibrance?: number;
  hue?: Bands;
  sat?: Bands;
  lum?: Bands;
  /** Black & white, mixed with these band weights. */
  gray?: Bands;
  /** Color grading: [hue, saturation]. */
  shadowTone?: [number, number];
  highlightTone?: [number, number];
  /** Positive gives the highlight tone more of the range. */
  balance?: number;
}

const BAND_HUES = [0, 30, 60, 120, 180, 240, 270, 300, 360];

const hsvHue = ([r, g, b]: Rgb): number => {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

/** A band setting at a hue, blended between its two neighbours. */
const bandAt = (bands: Bands | undefined, hue: number): number => {
  if (!bands) return 0;
  let i = 0;
  while (hue >= BAND_HUES[i + 1]) i += 1;
  const t = smoothstep(BAND_HUES[i], BAND_HUES[i + 1], hue);
  return (bands[i] * (1 - t) + bands[(i + 1) % 8] * t) / 100;
};

/** OKLab direction of a fully saturated hue. */
const hueDirection = (hue: number): [number, number] => {
  const channel = (n: number) => {
    const k = (n + hue / 60) % 6;
    return 1 - Math.max(0, Math.min(k, 4 - k, 1));
  };
  const [, a, b] = rgbToOklab([channel(5), channel(3), channel(1)]);
  const length = Math.hypot(a, b);
  return [a / length, b / length];
};

const peak = (L: number, center: number, width: number) => Math.exp(-(((L - center) / width) ** 2));

/**
 * Applies a preset the way Lightroom would, as far as a color table can: tone,
 * color mixer and color grading. Local effects (grain, clarity, masks) and the
 * camera profile are left out; booth photos already carry the camera's own.
 */
export const applyDevelopPreset = (rgb: Rgb, p: DevelopPreset): Rgb => {
  const gain = 2 ** (p.exposure ?? 0);
  // Brightens like exposure but rolls off into white instead of clipping it.
  const expose = (v: number) => toGamma(1 - (1 - toLinear(v)) ** gain);
  const lit: Rgb = [expose(rgb[0]), expose(rgb[1]), expose(rgb[2])];

  const [L0, a0, b0] = rgbToOklab(lit);
  let L = clamp01(L0);
  let a = a0;
  let b = b0;
  const chroma = Math.hypot(a, b);
  const hue = hsvHue(lit);
  const colored = smoothstep(0.01, 0.09, chroma);

  const ends = 4 * L * (1 - L);
  const k = 1 / 100;
  L +=
    ends * (L - 0.5) * 0.6 * (p.contrast ?? 0) * k +
    0.1 * ends * peak(L, 0.72, 0.22) * (p.highlights ?? 0) * k +
    0.12 * ends * peak(L, 0.36, 0.2) * (p.shadows ?? 0) * k +
    0.1 * peak(L, 1, 0.22) * Math.min(0, p.whites ?? 0) * k +
    0.12 * ends * peak(L, 0.9, 0.2) * Math.max(0, p.whites ?? 0) * k +
    0.3 * peak(L, 0.12, 0.16) * Math.max(0, p.blacks ?? 0) * k +
    0.3 * ends * peak(L, 0.18, 0.16) * Math.min(0, p.blacks ?? 0) * k;

  if (p.gray) {
    L += 0.16 * ends * colored * bandAt(p.gray, hue);
    a = 0;
    b = 0;
  } else {
    L += 0.16 * ends * colored * bandAt(p.lum, hue);
    const turn = ((bandAt(p.hue, hue) * 30 * Math.PI) / 180) * colored;
    const strength =
      Math.max(0, 1 + bandAt(p.sat, hue) * colored) *
      (1 + (p.saturation ?? 0) * k) *
      (1 + (p.vibrance ?? 0) * k * (1 - smoothstep(0.05, 0.22, chroma)));
    [a, b] = [
      (a * Math.cos(turn) - b * Math.sin(turn)) * strength,
      (a * Math.sin(turn) + b * Math.cos(turn)) * strength,
    ];
  }

  L = clamp01(L);
  const pivot = 0.5 - ((p.balance ?? 0) * k) / 4;
  const high = smoothstep(pivot - 0.45, pivot + 0.45, L);
  const fade = Math.min(1, 6 * L * (1 - L) + 0.1);
  for (const [tone, weight] of [[p.shadowTone, 1 - high], [p.highlightTone, high]] as const) {
    if (!tone) continue;
    const [da, db] = hueDirection(tone[0]);
    const amount = (tone[1] / 100) * 0.16 * weight * fade;
    a += da * amount;
    b += db * amount;
  }
  return oklabToRgb(L, a, b);
};
