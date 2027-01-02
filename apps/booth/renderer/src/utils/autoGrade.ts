import type { FaceBox } from './faces';
import { skinWeight } from './looks';
import { clamp01, oklabToRgb, rgbToOklab, smoothstep, toGamma, toLinear } from './oklab';

/**
 * Automatic color grading: measures each photo and corrects what is off, where
 * a look applies the same recipe to every photo. Faces are the reference, as a
 * colored backdrop says nothing about the light. In order: white balance from
 * skin, exposure from the faces, softer hard light, haze removed, a little color.
 *
 * Everything is measured on a small copy of the photo, so the preview and the
 * print get the same correction. Skin is only corrected when it falls outside
 * the range of natural skin, and only part of the way: light and dark skin are
 * both right as they are.
 */

/** Longest side of the copy everything is measured on. */
const MEASURE_SIDE = 320;
/** How far a correction goes towards its target. */
const BALANCE_STRENGTH = 0.75;
/** Natural skin under neutral light, in OKLab: hue in degrees, and chroma. */
const SKIN_HUE = [48, 60] as const;
const SKIN_CHROMA = [0.045, 0.076] as const;
/** Brightness (0..1) the middle of the lit faces may have without being corrected. */
const FACE_BRIGHTNESS = [0.56, 0.75] as const;

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
};

const nearest = (v: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, v));

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => toLinear(i / 255));
const GAMMA_STEPS = 4095;
const GAMMA = Float32Array.from({ length: GAMMA_STEPS + 1 }, (_, i) => toGamma(i / GAMMA_STEPS));

const shrink = (image: ImageData): ImageData => {
  const full = document.createElement('canvas');
  full.width = image.width;
  full.height = image.height;
  full.getContext('2d')?.putImageData(image, 0, 0);
  // Halving steps average every pixel, so any input size measures the same.
  let current = full;
  const target = MEASURE_SIDE / Math.max(image.width, image.height);
  let scale = 1;
  while (scale > target) {
    scale = Math.max(target, scale / 2);
    const next = document.createElement('canvas');
    next.width = Math.max(1, Math.round(image.width * scale));
    next.height = Math.max(1, Math.round(image.height * scale));
    const ctx = next.getContext('2d', { willReadFrequently: true });
    if (!ctx) break;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(current, 0, 0, next.width, next.height);
    current = next;
  }
  const ctx = current.getContext('2d') as CanvasRenderingContext2D;
  return ctx.getImageData(0, 0, current.width, current.height);
};

/** Mean over a (2r+1) square, clamped at the borders. */
const blur = (src: Float32Array, w: number, h: number, r: number): Float32Array => {
  const sums = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) {
      row += src[y * w + x];
      sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + row;
    }
  }
  return src.map((_, i) => {
    const x = i % w;
    const y = (i / w) | 0;
    const x0 = Math.max(0, x - r);
    const x1 = Math.min(w, x + r + 1);
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    const total = sums[y1 * (w + 1) + x1] - sums[y0 * (w + 1) + x1] - sums[y1 * (w + 1) + x0] + sums[y0 * (w + 1) + x0];
    return total / ((x1 - x0) * (y1 - y0));
  });
};

/** Smooths within areas but keeps their borders (guided filter), so light corrections leave no halos. */
const smoothAreas = (src: Float32Array, w: number, h: number, r: number, edge: number): Float32Array => {
  const mean = blur(src, w, h, r);
  const square = blur(src.map((v) => v * v), w, h, r);
  const slope = mean.map((m, i) => {
    const variance = Math.max(0, square[i] - m * m);
    return variance / (variance + edge * edge);
  });
  const offset = mean.map((m, i) => m * (1 - slope[i]));
  const slopes = blur(slope, w, h, r);
  const offsets = blur(offset, w, h, r);
  return src.map((v, i) => slopes[i] * v + offsets[i]);
};

interface Measured {
  width: number;
  height: number;
  /** Linear gain per channel. */
  balance: [number, number, number];
  /** Exposure change per area, in stops. */
  light: Float32Array;
  /** Haze level taken off the blacks, 0..1. */
  haze: number;
}

const measure = (image: ImageData, faces: FaceBox[]): Measured => {
  const { data, width, height } = shrink(image);
  const n = width * height;

  // Skin: inside the faces, or wherever it looks like skin if none was found.
  const skin: number[] = [];
  const as: number[] = [];
  const bs: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const x = ((i % width) + 0.5) / width;
    const y = (((i / width) | 0) + 0.5) / height;
    // The middle of the face box is skin, without hair or hijab around it.
    const inFace = faces.some(
      (box) => Math.abs(x - box.x - box.width / 2) < box.width * 0.35 && Math.abs(y - box.y - box.height / 2) < box.height * 0.35,
    );
    if (faces.length > 0 && !inFace) continue;
    const lab = rgbToOklab([data[i * 4] / 255, data[i * 4 + 1] / 255, data[i * 4 + 2] / 255]);
    // Shadows and burnt spots have lost their color.
    if (lab[0] < 0.35 || lab[0] > 0.93 || skinWeight(lab[1], lab[2]) < 0.5) continue;
    skin.push(i);
    as.push(lab[1]);
    bs.push(lab[2]);
  }
  const hasSkin = skin.length >= n * 0.002;

  const balance: [number, number, number] = [1, 1, 1];
  if (hasSkin) {
    const a = median(as);
    const b = median(bs);
    const hue = (Math.atan2(b, a) * 180) / Math.PI;
    const chroma = Math.hypot(a, b);
    const wantedHue = (nearest(hue, SKIN_HUE) * Math.PI) / 180;
    const wantedChroma = nearest(chroma, SKIN_CHROMA);
    const from = oklabToRgb(0.7, a, b).map(toLinear);
    const to = oklabToRgb(0.7, wantedChroma * Math.cos(wantedHue), wantedChroma * Math.sin(wantedHue)).map(toLinear);
    const gains = from.map((v, c) => Math.min(1.5, Math.max(0.7, (to[c] / v) ** BALANCE_STRENGTH)));
    // Green carries most of the brightness: keep the gray level where it was.
    const level = 0.2126 * gains[0] + 0.7152 * gains[1] + 0.0722 * gains[2];
    gains.forEach((gain, c) => {
      balance[c] = gain / level;
    });
  }

  const bright = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    bright[i] =
      0.2126 * LINEAR[data[i * 4]] * balance[0] +
      0.7152 * LINEAR[data[i * 4 + 1]] * balance[1] +
      0.0722 * LINEAR[data[i * 4 + 2]] * balance[2];
  }
  const stops = bright.map((v) => Math.log2(v + 0.002));

  let exposure = 0;
  // Areas as bright as the faces are left alone; the others move towards them.
  let middle = Math.log2(0.22);
  if (hasSkin) {
    const level = median(skin.map((i) => bright[i]));
    const wanted = toLinear(nearest(toGamma(level), FACE_BRIGHTNESS));
    exposure = Math.max(-0.4, Math.min(0.5, 0.6 * Math.log2(wanted / level)));
    middle = Math.log2(level);
  }

  const areas = smoothAreas(stops, width, height, Math.round(MEASURE_SIDE / 20), 0.6);
  const light = areas.map((v) => {
    const away = middle - v;
    // Lit side down; shade up, but the darkest areas stay dark (backdrop, black clothes).
    const change = away < 0 ? Math.max(-0.55, away * 0.35) : Math.min(0.35, away * 0.2) * (1 - smoothstep(2, 4.5, away));
    return exposure + change;
  });

  const luma = [...bright].map((v) => toGamma(clamp01(v))).sort((x, y) => x - y);
  // Hazy photos have no real black. A little is left, as film does.
  const haze = Math.min(0.07, Math.max(0, 0.75 * luma[Math.floor(n * 0.01)] - 0.03));
  return { width, height, balance, light, haze };
};

/** Corrects the photo's color and light, in place. If the faces cannot be searched, it does without them. */
export const autoGrade = async (image: ImageData, searchFaces: () => Promise<FaceBox[]>): Promise<void> => {
  let faces: FaceBox[] = [];
  try {
    faces = await searchFaces();
  } catch (error) {
    console.error('Searching faces failed:', error);
  }
  const { balance, light, haze, width: mw, height: mh } = measure(image, faces);
  const { data, width, height } = image;
  const stretch = 1 / (1 - haze);
  const out = [0, 0, 0];
  for (let y = 0; y < height; y += 1) {
    const fy = Math.min(mh - 1, Math.max(0, ((y + 0.5) * mh) / height - 0.5));
    const y0 = Math.min(mh - 2, fy | 0);
    const ty = fy - y0;
    for (let x = 0; x < width; x += 1) {
      const fx = Math.min(mw - 1, Math.max(0, ((x + 0.5) * mw) / width - 0.5));
      const x0 = Math.min(mw - 2, fx | 0);
      const tx = fx - x0;
      const m = y0 * mw + x0;
      const top = light[m] + (light[m + 1] - light[m]) * tx;
      const bottom = light[m + mw] + (light[m + mw + 1] - light[m + mw]) * tx;
      const gain = 2 ** (top + (bottom - top) * ty);
      const p = (y * width + x) * 4;
      const red = LINEAR[data[p]];
      const green = LINEAR[data[p + 1]];
      const blue = LINEAR[data[p + 2]];
      // Burnt spots have lost their true color: balancing them would turn them blue, so they fade to white instead.
      const trust = 1 - smoothstep(0.7, 1, Math.max(red, green, blue));
      out[0] = red * (1 + (balance[0] - 1) * trust) * gain;
      out[1] = green * (1 + (balance[1] - 1) * trust) * gain;
      out[2] = blue * (1 + (balance[2] - 1) * trust) * gain;
      // Rolls off into white instead of clipping, all channels alike to keep the hue.
      const peak = Math.max(out[0], out[1], out[2]);
      const roll = peak > 0.8 ? (0.8 + 0.2 * (1 - Math.exp((0.8 - peak) / 0.2))) / peak : 1;
      for (let c = 0; c < 3; c += 1) out[c] = GAMMA[(out[c] * roll * GAMMA_STEPS + 0.5) | 0];
      const luma = 0.299 * out[0] + 0.587 * out[1] + 0.114 * out[2];
      const spread = Math.max(out[0], out[1], out[2]) - Math.min(out[0], out[1], out[2]);
      // Dull colors gain most; strong ones and skin hardly change.
      const color = (1 + 0.12 * (1 - smoothstep(0.1, 0.4, spread))) * (1 - 0.18 * (1 - trust));
      // A soft S-curve gives back the contrast the light correction took.
      const clear = (luma - haze) * stretch;
      const level = clear + 0.22 * clear * (1 - clear) * (clear - 0.35);
      // Only the brightness is stretched: doing it per channel would make skin more orange again.
      for (let c = 0; c < 3; c += 1) data[p + c] = (level + (out[c] - luma) * color) * 255;
    }
  }
};
