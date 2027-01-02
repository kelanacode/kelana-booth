import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import loaderUrl from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmUrl from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import modelUrl from '../assets/face_landmarker.task?url';

/** Where a face is, as fractions of the photo. */
export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

// The face's outline in MediaPipe's face mesh.
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

let landmarker: Promise<FaceLandmarker> | null = null;

/** Loads the face model (bundled with the app, so it works offline). */
const getLandmarker = (): Promise<FaceLandmarker> => {
  if (!landmarker) {
    landmarker = (async () => {
      const { FaceLandmarker: Landmarker } = await import('@mediapipe/tasks-vision');
      return Landmarker.createFromOptions(
        { wasmLoaderPath: loaderUrl, wasmBinaryPath: wasmUrl },
        { baseOptions: { modelAssetPath: modelUrl, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 12 },
      );
    })();
    landmarker.catch(() => {
      landmarker = null;
    });
  }
  return landmarker;
};

/**
 * Areas searched for faces, as fractions of the photo. The model only finds
 * faces that are large in its view, so group photos are also searched in parts.
 */
const VIEWS = [
  [0, 0, 1, 1],
  [0, 0, 0.5, 0.6], [0.25, 0, 0.5, 0.6], [0.5, 0, 0.5, 0.6],
  [0, 0.4, 0.5, 0.6], [0.25, 0.4, 0.5, 0.6], [0.5, 0.4, 0.5, 0.6],
] as const;
const VIEW_SIDE = 640;

const overlap = (a: FaceBox, b: FaceBox): number => {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / Math.min(a.width * a.height, b.width * b.height);
};

const detect = async (image: HTMLImageElement): Promise<FaceBox[]> => {
  const model = await getLandmarker();
  const faces: FaceBox[] = [];
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return faces;
  for (const [vx, vy, vw, vh] of VIEWS) {
    const sw = image.naturalWidth * vw;
    const sh = image.naturalHeight * vh;
    const scale = VIEW_SIDE / Math.max(sw, sh);
    // Each search takes a moment: let taps and animations through in between.
    await new Promise((resolve) => window.setTimeout(resolve));
    canvas.width = Math.round(sw * scale);
    canvas.height = Math.round(sh * scale);
    ctx.drawImage(image, image.naturalWidth * vx, image.naturalHeight * vy, sw, sh, 0, 0, canvas.width, canvas.height);
    for (const marks of model.detect(canvas).faceLandmarks) {
      const xs = OVAL.map((i) => vx + marks[i].x * vw);
      const ys = OVAL.map((i) => vy + marks[i].y * vh);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      const box = { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
      // A face cut by the edge of a partial view is found whole in another one.
      const margin = 0.01;
      const cut =
        (vx > 0 && x < vx + margin) || (vy > 0 && y < vy + margin) ||
        (vx + vw < 1 && x + box.width > vx + vw - margin) || (vy + vh < 1 && y + box.height > vy + vh - margin);
      if (cut || faces.some((face) => overlap(face, box) > 0.4)) continue;
      faces.push(box);
    }
  }
  return faces;
};

const CACHE_SIZE = 12;
const cache = new Map<string, Promise<FaceBox[]>>();

/** The faces in a photo, searched once per photo. `key` identifies it (its URL). */
export const findFaces = (key: string, image: HTMLImageElement): Promise<FaceBox[]> => {
  let faces = cache.get(key);
  if (!faces) {
    faces = detect(image);
    faces.catch(() => cache.delete(key));
    cache.set(key, faces);
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string);
  }
  return faces;
};

/** Searches these photos ahead of time, one by one, so the automatic grading shows at once. */
export const warmFaces = async (urls: string[], isCancelled: () => boolean): Promise<void> => {
  for (const url of urls) {
    if (isCancelled()) return;
    try {
      const image = new Image();
      if (/^https?:/i.test(url)) image.crossOrigin = 'anonymous';
      image.src = url;
      await image.decode();
      await findFaces(image.src, image);
    } catch (error) {
      console.error('Searching faces failed:', error);
    }
  }
};
