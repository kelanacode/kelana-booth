import React, { useEffect, useRef, useState } from 'react';
import { findFaces } from '../utils/faces';
import { applyLookToPixels, parseLook, splitSmoothSkin, type LookName } from '../utils/looks';
import { smoothSkin } from '../utils/smoothSkin';

/** The photo's pixels at preview size, decoded (and smoothed) once and shared by every look and slot showing it. */
const PIXEL_CACHE_SIZE = 16;
const pixelCache = new Map<string, Promise<ImageData>>();

const readPixels = async (src: string, maxSide: number, smooth: boolean): Promise<ImageData> => {
  const image = new Image();
  // Reading pixels needs CORS-clean images (gallery photos on the organize page).
  if (/^https?:/i.test(src)) image.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Failed to load the photo for its look'));
    image.src = src;
  });
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas context unavailable');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  if (smooth) {
    try {
      smoothSkin(pixels, await findFaces(image.src, image));
    } catch (error) {
      // Same as the print: the look still applies, without smoothing.
      console.error('Skin smoothing failed:', error);
    }
  }
  return pixels;
};

const loadPixels = (src: string, maxSide: number, smooth: boolean): Promise<ImageData> => {
  const key = `${maxSide}|${smooth}|${src}`;
  const known = pixelCache.get(key);
  const pixels = known ?? readPixels(src, maxSide, smooth);
  if (known) pixelCache.delete(key);
  else pixels.catch(() => pixelCache.delete(key));
  // Most recently used last; the oldest goes first.
  pixelCache.set(key, pixels);
  if (pixelCache.size > PIXEL_CACHE_SIZE) pixelCache.delete(pixelCache.keys().next().value as string);
  return pixels;
};

interface FilteredImageProps {
  src: string;
  alt: string;
  /** A CSS filter or a `look(...)`, with or without skin smoothing, as returned by `getCanvasFilter`. */
  filter?: string;
  /** Longest side of the pixels a look is computed on. */
  maxSide?: number;
  className?: string;
  style?: React.CSSProperties;
}

const LookCanvas: React.FC<Omit<FilteredImageProps, 'filter'> & { look: LookName | null; smooth: boolean; maxSide: number }> = ({
  src, alt, look, smooth, maxSide, className, style,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  // The photo currently painted: a new look keeps the old one visible until it is ready.
  const [painted, setPainted] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadPixels(src, maxSide, smooth)
      .then((pixels) => {
        const canvas = ref.current;
        if (!alive || !canvas) return;
        const out = new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height);
        if (look) applyLookToPixels(out.data, look);
        canvas.width = pixels.width;
        canvas.height = pixels.height;
        canvas.getContext('2d')?.putImageData(out, 0, 0);
        setPainted(src);
      })
      .catch((error) => {
        console.error('Photo look preview failed:', error);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [src, look, smooth, maxSide]);

  return (
    <>
      <canvas
        ref={ref}
        role="img"
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
        className={className}
        style={{ ...style, display: painted === src && !failed ? undefined : 'none' }}
      />
      {(painted !== src || failed) && <img src={src} alt={alt} draggable={false} className={className} style={style} />}
    </>
  );
};

/** An `<img>` that also understands Kelana's looks, with the same colors as the print. */
export const FilteredImage: React.FC<FilteredImageProps> = ({ filter = 'none', maxSide = 1000, ...rest }) => {
  const { filter: plain, smooth } = splitSmoothSkin(filter);
  const look = parseLook(plain);
  const style = look ? rest.style : { ...rest.style, filter: plain };
  if (look || smooth) return <LookCanvas {...rest} style={style} look={look} smooth={smooth} maxSide={maxSide} />;
  return <img src={rest.src} alt={rest.alt} draggable={false} className={rest.className} style={style} />;
};

export default FilteredImage;
