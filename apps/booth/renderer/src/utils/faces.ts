import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import loaderUrl from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmUrl from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import modelUrl from '../assets/face_landmarker.task?url';

export interface Point {
  x: number;
  y: number;
}

/** Outlines of one face, as fractions of the photo. */
export interface FaceOutline {
  oval: Point[];
  /** Eyes with brows, and lips: kept sharp. */
  features: Point[][];
  box: { x: number; y: number; width: number; height: number };
}

// MediaPipe face mesh indices.
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const EYE_A = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const EYE_B = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
const BROW_A = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const BROW_B = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];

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

const overlap = (a: FaceOutline['box'], b: FaceOutline['box']): number => {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / Math.min(a.width * a.height, b.width * b.height);
};

const detect = async (image: HTMLImageElement): Promise<FaceOutline[]> => {
  const model = await getLandmarker();
  const faces: FaceOutline[] = [];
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
      const pick = (indices: number[]) => indices.map((i) => ({ x: vx + marks[i].x * vw, y: vy + marks[i].y * vh }));
      const oval = pick(OVAL);
      const xs = oval.map((p) => p.x);
      const ys = oval.map((p) => p.y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      const box = { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
      // A face cut by the edge of a partial view is found whole in another one.
      const margin = 0.01;
      const cut =
        (vx > 0 && x < vx + margin) || (vy > 0 && y < vy + margin) ||
        (vx + vw < 1 && x + box.width > vx + vw - margin) || (vy + vh < 1 && y + box.height > vy + vh - margin);
      if (cut || faces.some((face) => overlap(face.box, box) > 0.4)) continue;
      faces.push({ oval, features: [LIPS, EYE_A, EYE_B, BROW_A, BROW_B].map(pick), box });
    }
  }
  return faces;
};

const CACHE_SIZE = 12;
const cache = new Map<string, Promise<FaceOutline[]>>();

/** The faces in a photo, searched once per photo. `key` identifies it (its URL). */
export const findFaces = (key: string, image: HTMLImageElement): Promise<FaceOutline[]> => {
  let faces = cache.get(key);
  if (!faces) {
    faces = detect(image);
    faces.catch(() => cache.delete(key));
    cache.set(key, faces);
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string);
  }
  return faces;
};

/** Searches these photos ahead of time, one by one, so smoothing shows at once. */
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
