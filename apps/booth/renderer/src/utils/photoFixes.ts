import { autoGrade } from './autoGrade';
import type { FaceOutline } from './faces';
import { smoothSkin } from './smoothSkin';

/** Corrections that depend on the photo itself, done before its look. */
export interface PhotoFixes {
  auto: boolean;
  smooth: boolean;
}

/** Applies them in place. If the faces cannot be searched, only the grading is done, without them. */
export const applyPhotoFixes = async (
  pixels: ImageData,
  { auto, smooth }: PhotoFixes,
  searchFaces: () => Promise<FaceOutline[]>,
): Promise<void> => {
  let faces: FaceOutline[] = [];
  try {
    faces = await searchFaces();
  } catch (error) {
    console.error('Searching faces failed:', error);
  }
  if (auto) autoGrade(pixels, faces);
  if (smooth) smoothSkin(pixels, faces);
};
