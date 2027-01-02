/** Shrinks a picture and returns it as a data URL, small enough for the database. */
export const shrinkImage = async (file: File, maxSide: number, type: 'image/jpeg' | 'image/png', maxLength: number) => {
  const bitmap = await createImageBitmap(file);
  for (let side = maxSide; side >= 160; side = Math.round(side * 0.75)) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL(type, 0.82);
    if (url.length < maxLength) return url;
  }
  throw new Error('too large');
};
