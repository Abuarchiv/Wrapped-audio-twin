// Profile photos arrive as data URLs that the uploader's browser cropped and re-encoded. The server cannot trust that:
// anyone can call the API directly. It keeps no image library, so it walks the container instead: a JPEG must be a
// well-formed run of segments from start to end, a WebP a well-formed run of chunks. Metadata (EXIF with a location,
// XMP) is cut out here rather than refused, because some browsers' encoders write it. Whatever else is wrong is refused.
export const THUMB_MAX = 5_000;
export const FULL_MAX = 22_000;
export type PhotoReason = 'photo' | 'profile';

const DATA_URL = /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;

/** The application segments a decoder may need and that cannot hold more than a few bytes: JFIF without a thumbnail, and Adobe's colour flag. */
const keepApp = (marker: number, b: Buffer, at: number, size: number): boolean =>
  (marker === 0xe0 && size === 16 && b.toString('latin1', at + 4, at + 9) === 'JFIF\0') || (marker === 0xee && size === 14 && b.toString('latin1', at + 4, at + 9) === 'Adobe');

/**
 * A JPEG with only the segments that make up the picture, or null when it is not a whole JPEG. Every application segment
 * other than the two in `keepApp` (EXIF, XMP, ICC, vendor data) and every comment is cut out: each could carry up to 22 KB
 * of anything. A list of what stays is sturdier than a list of what goes.
 */
function cleanJpeg(b: Buffer): Buffer | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const kept: Buffer[] = [b.subarray(0, 2)];
  let at = 2, frame = false;
  for (;;) {
    if (at + 4 > b.length || b[at] !== 0xff) return null;
    const marker = b[at + 1] ?? 0, size = b.readUInt16BE(at + 2);
    // No segment of this kind is a bare marker: standalone markers (RST, TEM, SOI, EOI) do not appear before the scan.
    if (marker === 0xff || marker === 0x00 || marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || size < 2) return null;
    const end = at + 2 + size;
    if (end > b.length) return null;
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      // The frame header carries precision, height and width: both must be there.
      if (size < 8 || b.readUInt16BE(at + 5) === 0 || b.readUInt16BE(at + 7) === 0) return null;
      frame = true;
    }
    // Tables, the frame and the scan are the picture. Anything else is either an application segment or a comment (cut out
    // unless it is one of the two small ones) or a marker no encoder writes (refused).
    const picture = isFrame || marker === 0xc4 || marker === 0xcc || marker === 0xdb || marker === 0xdc || marker === 0xdd || marker === 0xde || marker === 0xdf || marker === 0xda;
    const app = marker >= 0xe0 && marker <= 0xef, metadata = (app && !keepApp(marker, b, at, size)) || marker === 0xfe;
    if (!picture && !app && marker !== 0xfe) return null;
    if (marker === 0xda) {
      // The scan: entropy-coded data up to the end marker, which must be the last two bytes.
      if (!frame || b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9 || end >= b.length - 2) return null;
      kept.push(b.subarray(at));
      return Buffer.concat(kept);
    }
    if (!metadata) kept.push(b.subarray(at, end));
    at = end;
  }
}

/** A WebP without its EXIF and XMP chunks, or null when the RIFF container is not whole and does not start with an image chunk. */
function cleanWebp(b: Buffer): Buffer | null {
  if (b.length < 20 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP' || b.readUInt32LE(4) !== b.length - 8) return null;
  const chunks: Buffer[] = [];
  let at = 12, image = false, first = true;
  while (at < b.length) {
    if (at + 8 > b.length) return null;
    const name = b.toString('latin1', at, at + 4), size = b.readUInt32LE(at + 4), end = at + 8 + size + (size % 2);
    if (end > b.length) return null;
    if (first && !['VP8 ', 'VP8L', 'VP8X'].includes(name)) return null;
    first = false;
    if (name === 'VP8 ' || name === 'VP8L') image = true;
    if (name === 'EXIF' || name === 'XMP ') { at = end; continue; }
    const chunk = Buffer.from(b.subarray(at, end));
    // The extended header lists which chunks follow: take EXIF (bit 3) and XMP (bit 2) off the list.
    if (name === 'VP8X') { if (size < 10) return null; chunk[8] = (chunk[8] ?? 0) & ~0x0c; }
    chunks.push(chunk);
    at = end;
  }
  if (!image) return null;
  const body = Buffer.concat([Buffer.from('WEBP'), ...chunks]);
  const head = Buffer.alloc(8);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

/** The data URL, if it is a WebP or JPEG of at most `max` characters that is whole (metadata removed); otherwise null. */
export function photoData(value: unknown, max: number): string | null {
  if (typeof value !== 'string' || value.length > max) return null;
  const found = DATA_URL.exec(value);
  const kind = found?.[1], b64 = found?.[2];
  if (!kind || !b64 || b64.length % 4 !== 0) return null;
  const bytes = Buffer.from(b64, 'base64');
  const clean = kind === 'webp' ? cleanWebp(bytes) : cleanJpeg(bytes);
  return clean ? `data:image/${kind};base64,${clean.toString('base64')}` : null;
}
