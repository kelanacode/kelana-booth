/** Shared color math of the photo looks. Channels are 0..1. */

export type Rgb = [number, number, number];

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** OKLab, https://bottosson.github.io/posts/oklab/ */
export const rgbToOklab = ([red, green, blue]: Rgb): Rgb => {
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
export const oklabToRgb = (L: number, a: number, b: number): Rgb => {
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

export const smoothstep = (from: number, to: number, v: number) => {
  const t = clamp01((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
