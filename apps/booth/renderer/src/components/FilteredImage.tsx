import React, { useEffect, useRef, useState } from 'react';
import { findFaces } from '../utils/faces';
import { applyLookToPixels, parseLook, splitFilter, type LookName } from '../utils/looks';
import { applyPhotoFixes, type PhotoFixes } from '../utils/photoFixes';

interface PreviewFixes extends PhotoFixes {
  searchFaces: boolean;
}

/** The photo's pixels at preview size, decoded and corrected once and shared by every look and slot showing it. */
const PIXEL_CACHE_SIZE = 16;
const pixelCache = new Map<string, Promise<ImageData>>();

const readPixels = async (src: string, maxSide: number, fixes: PreviewFixes): Promise<ImageData> => {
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
  if (fixes.smooth || fixes.auto) {
    await applyPhotoFixes(pixels, fixes, async () => (fixes.searchFaces ? findFaces(image.src, image) : []));
  }
  return pixels;
};

const loadPixels = (src: string, maxSide: number, fixes: PreviewFixes): Promise<ImageData> => {
  const key = `${maxSide}|${fixes.auto}|${fixes.smooth}|${fixes.searchFaces}|${src}`;
  const known = pixelCache.get(key);
  const pixels = known ?? readPixels(src, maxSide, fixes);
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
  /** A CSS filter or a `look(...)`, with or without per-photo corrections, as returned by `getCanvasFilter`. */
  filter?: string;
  /** Longest side of the pixels a look is computed on. */
  maxSide?: number;
  /** Off for thumbnails: they must not load the face model before the guest asks for it. */
  searchFaces?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

const LookCanvas: React.FC<Omit<FilteredImageProps, 'filter'> & PreviewFixes & { look: LookName | null; maxSide: number }> = ({
  src, alt, look, auto, smooth, searchFaces, maxSide, className, style,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  // The photo currently painted: a new look keeps the old one visible until it is ready.
  const [painted, setPainted] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadPixels(src, maxSide, { auto, smooth, searchFaces })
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
  }, [src, look, auto, smooth, searchFaces, maxSide]);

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
export const FilteredImage: React.FC<FilteredImageProps> = ({ filter = 'none', maxSide = 1000, searchFaces = true, ...rest }) => {
  const { filter: plain, smooth, auto } = splitFilter(filter);
  const look = parseLook(plain);
  const style = look ? rest.style : { ...rest.style, filter: plain };
  if (look || smooth || auto) {
    return <LookCanvas {...rest} style={style} look={look} auto={auto} smooth={smooth} searchFaces={searchFaces} maxSide={maxSide} />;
  }
  return <img src={rest.src} alt={rest.alt} draggable={false} className={rest.className} style={style} />;
};

export default FilteredImage;
