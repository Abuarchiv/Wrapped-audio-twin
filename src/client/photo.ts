// A profile photo, made in the browser: cropped to a centred square and drawn anew on a canvas. Drawing it anew keeps
// only the pixels, so EXIF and location data in the file never leave the device. WebP where the browser can write it,
// JPEG otherwise, with the quality lowered until each image fits what the server accepts.
export interface PhotoData { thumb: string; full: string }

/** Sizes in pixels and the longest data URL the server takes for each (src/server/photo.ts). */
export const FULL = { size: 320, max: 22_000 } as const;
export const THUMB = { size: 96, max: 5_000 } as const;

function encode(source: ImageBitmap, { size, max }: { size: number; max: number }): string {
  const side = Math.min(source.width, source.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx || !side) throw new Error('No image');
  ctx.drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, size, size);
  for (const type of ['image/webp', 'image/jpeg']) {
    for (let quality = 0.86; quality >= 0.3; quality -= 0.08) {
      const url = canvas.toDataURL(type, quality);
      if (!url.startsWith(`data:${type};base64,`)) break; // this browser cannot write the type: it fell back to PNG
      if (url.length <= max) return url;
    }
  }
  throw new Error('Image too large');
}

/** Both sizes of a picked image. Throws when the file is no image the browser can read. */
export async function squarePhoto(file: Blob): Promise<PhotoData> {
  const bitmap = await createImageBitmap(file);
  try {
    return { full: encode(bitmap, FULL), thumb: encode(bitmap, THUMB) };
  } finally {
    bitmap.close();
  }
}
