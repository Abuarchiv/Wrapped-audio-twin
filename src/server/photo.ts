// Profile photos arrive as data URLs that the uploader's browser cropped and re-encoded (which drops EXIF and location
// data). The server keeps no image library: it only checks that what arrives is what it claims to be.
export const THUMB_MAX = 5_000;
export const FULL_MAX = 22_000;
export type PhotoReason = 'photo' | 'profile';

const DATA_URL = /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;

/** The data URL, if it is a WebP or JPEG of at most `max` characters whose bytes match its type; otherwise null. */
export function photoData(value: unknown, max: number): string | null {
  if (typeof value !== 'string' || value.length > max) return null;
  const found = DATA_URL.exec(value);
  const kind = found?.[1], b64 = found?.[2];
  if (!kind || !b64 || b64.length % 4 !== 0) return null;
  const bytes = Buffer.from(b64, 'base64');
  const webp = bytes.length > 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP';
  const jpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return (kind === 'webp' ? webp : jpeg) ? value : null;
}
