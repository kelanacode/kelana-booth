import type { FaceOutline, Point } from './faces';
import { rgbToOklab } from './oklab';
import { skinWeight } from './looks';

/** How much of the blemishes and uneven patches goes away. Kept low: skin must still look like skin. */
const STRENGTH = 0.8;
/** How much of the finest texture (pores) is put back. */
const TEXTURE = 0.45;
/** Tone steps (0..255) larger than about this are features, not blemishes, and stay. */
const EDGE = 19;

/** Mean over a (2r+1) square, clamped at the borders; cost does not depend on r. */
const boxBlur = (src: Float32Array, w: number, h: number, r: number): Float32Array => {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const pass = (from: Float32Array, to: Float32Array, lines: number, length: number, line: number, step: number) => {
    for (let l = 0; l < lines; l += 1) {
      const start = l * line;
      let sum = 0;
      let count = 0;
      for (let i = 0; i < Math.min(r, length); i += 1) {
        sum += from[start + i * step];
        count += 1;
      }
      for (let i = 0; i < length; i += 1) {
        if (i + r < length) {
          sum += from[start + (i + r) * step];
          count += 1;
        }
        if (i - r - 1 >= 0) {
          sum -= from[start + (i - r - 1) * step];
          count -= 1;
        }
        to[start + i * step] = sum / count;
      }
    }
  };
  pass(src, tmp, h, w, w, 1);
  pass(tmp, out, w, h, 1, w);
  return out;
};

const fillOutline = (ctx: CanvasRenderingContext2D, points: Point[], toX: (x: number) => number, toY: (y: number) => number, grow: number) => {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(toX(p.x), toY(p.y)) : ctx.moveTo(toX(p.x), toY(p.y))));
  ctx.closePath();
  ctx.fill();
  if (grow > 0) {
    ctx.lineWidth = grow * 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
};

/**
 * Lightly smooths the skin of each face, in place. Eyes, brows, lips, hair,
 * glasses, hijab and background are left alone, and so are strong edges. Sizes
 * follow the face, so a preview and the print get the same result.
 */
export const smoothSkin = (image: ImageData, faces: FaceOutline[]): void => {
  const { data, width, height } = image;
  for (const { oval, features, box } of faces) {
    const faceWidth = box.width * width;
    const r = Math.round(faceWidth * 0.035);
    if (r < 1) continue;
    const pad = r * 2;
    const x0 = Math.max(0, Math.floor(box.x * width) - pad);
    const y0 = Math.max(0, Math.floor(box.y * height) - pad);
    const w = Math.min(width, Math.ceil((box.x + box.width) * width) + pad) - x0;
    const h = Math.min(height, Math.ceil((box.y + box.height) * height) + pad) - y0;
    if (w < 4 || h < 4) continue;

    // Where to smooth: inside the face, outside its features.
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const toX = (x: number) => x * width - x0;
    const toY = (y: number) => y * height - y0;
    ctx.fillStyle = '#fff';
    fillOutline(ctx, oval, toX, toY, 0);
    ctx.globalCompositeOperation = 'destination-out';
    for (const feature of features) fillOutline(ctx, feature, toX, toY, faceWidth * 0.02);
    const shape = ctx.getImageData(0, 0, w, h).data;

    const n = w * h;
    const channels = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    const luma = new Float32Array(n);
    let mask: Float32Array = new Float32Array(n);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = y * w + x;
        const p = ((y + y0) * width + x + x0) * 4;
        const red = data[p];
        const green = data[p + 1];
        const blue = data[p + 2];
        channels[0][i] = red;
        channels[1][i] = green;
        channels[2][i] = blue;
        luma[i] = 0.299 * red + 0.587 * green + 0.114 * blue;
        const inside = shape[i * 4 + 3] / 255;
        if (inside > 0) {
          const [, a, b] = rgbToOklab([red / 255, green / 255, blue / 255]);
          mask[i] = inside * skinWeight(a, b);
        }
      }
    }
    mask = boxBlur(boxBlur(mask, w, h, Math.max(1, r >> 1)), w, h, Math.max(1, r >> 1));

    // Guided filter: an edge-aware blur of each channel, guided by the brightness.
    const mean = boxBlur(luma, w, h, r);
    const variance = boxBlur(luma.map((v) => v * v), w, h, r);
    for (let i = 0; i < n; i += 1) variance[i] = Math.max(0, variance[i] - mean[i] * mean[i]);
    const fine = Math.max(1, Math.round(faceWidth * 0.006));
    channels.forEach((channel, c) => {
      const channelMean = boxBlur(channel, w, h, r);
      const slope = boxBlur(channel.map((v, i) => v * luma[i]), w, h, r);
      const offset = new Float32Array(n);
      for (let i = 0; i < n; i += 1) {
        slope[i] = (slope[i] - mean[i] * channelMean[i]) / (variance[i] + EDGE * EDGE);
        offset[i] = channelMean[i] - slope[i] * mean[i];
      }
      const slopeMean = boxBlur(slope, w, h, r);
      const offsetMean = boxBlur(offset, w, h, r);
      const soft = boxBlur(channel, w, h, fine);
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const i = y * w + x;
          if (mask[i] < 0.004) continue;
          const smooth = slopeMean[i] * luma[i] + offsetMean[i] + TEXTURE * (channel[i] - soft[i]);
          data[((y + y0) * width + x + x0) * 4 + c] = channel[i] + mask[i] * STRENGTH * (smooth - channel[i]);
        }
      }
    });
  }
};
