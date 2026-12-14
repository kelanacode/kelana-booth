/**
 * Rotate / mirror a captured photo by re-encoding its pixels. Baking the
 * change into the image (instead of a display transform) means every output
 * (screen, print, GIF, live photo, gallery upload) gets it for free.
 */
export type PhotoTransform = 'rotate' | 'flip';

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    if (/^https?:/i.test(src)) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load photo'));
    image.src = src;
  });

/**
 * Longest side of the booth's working copy of a photo. The print sheet is
 * 2400 × 3600 px; a landscape photo cover-fitted into a near full-sheet
 * portrait slot needs ~3540 px, and 4800 leaves room to zoom in ~1.35x before
 * anything is enlarged. A DSLR original (6000 × 4000) only makes every
 * re-encode slow. The raw originals are kept separately.
 */
export const MAX_WORKING_EDGE = 4800;

/** JPEG data URL without blocking the UI thread on the encode (toDataURL is synchronous). */
const canvasToJpegDataUrl = (canvas: HTMLCanvasElement, quality: number): Promise<string> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not encode photo'));
          return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error ?? new Error('Could not read photo'));
        reader.readAsDataURL(blob);
      },
      'image/jpeg',
      quality,
    );
  });

/**
 * 'rotate' turns 90° clockwise; 'flip' mirrors left-right. Returns a JPEG data
 * URL. `maxEdge` shrinks photos whose longest side is larger (never enlarges).
 */
export const transformPhotoUrl = async (
  src: string,
  op: PhotoTransform,
  quality = 1,
  maxEdge = Infinity,
): Promise<string> => {
  const image = await loadImage(src);
  const fit = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
  const w = Math.max(1, Math.round(image.naturalWidth * fit));
  const h = Math.max(1, Math.round(image.naturalHeight * fit));
  const canvas = document.createElement('canvas');
  canvas.width = op === 'rotate' ? h : w;
  canvas.height = op === 'rotate' ? w : h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.imageSmoothingQuality = 'high';
  if (op === 'rotate') {
    ctx.translate(h, 0);
    ctx.rotate(Math.PI / 2);
  } else {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(image, 0, 0, w, h);
  return canvasToJpegDataUrl(canvas, quality);
};

/**
 * The working copy of a photo: unchanged when already within `maxEdge`,
 * otherwise a smaller JPEG. Returns `src` itself when nothing had to change.
 */
export const shrinkPhotoUrl = async (src: string, maxEdge = MAX_WORKING_EDGE, quality = 0.95): Promise<string> => {
  const image = await loadImage(src);
  const fit = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
  if (fit >= 1) return src;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * fit));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * fit));
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvasToJpegDataUrl(canvas, quality);
};

/** True when a stored rotate / mirror actually changes the photo. */
export const isIdentityTransform = (t?: { rotate: number; flip: boolean } | null) =>
  !t || (((t.rotate % 360) + 360) % 360 === 0 && !t.flip);

/**
 * Applies a stored rotate / mirror to the original photo: mirror first, then
 * quarter turns clockwise. Used for the organize preview and the final render,
 * so both always agree.
 */
export const applyPhotoTransform = async (
  src: string,
  t: { rotate: number; flip: boolean },
  quality = 1,
): Promise<string> => {
  if (isIdentityTransform(t)) return src;
  let url = t.flip ? await transformPhotoUrl(src, 'flip', quality) : src;
  const turns = (((Math.round(t.rotate / 90) % 4) + 4) % 4);
  for (let i = 0; i < turns; i += 1) url = await transformPhotoUrl(url, 'rotate', quality);
  return url;
};
