// Reads the character map of a WOFF2 font with nothing but node:zlib, so a test can say which letters a font draws.
// Only the 'cmap' table is needed, and WOFF2 never transforms it: after the table directory comes one Brotli stream
// holding the tables in directory order.
import { brotliDecompressSync } from 'node:zlib';

// The WOFF2 spec's table of known tags: the flags byte names one of these, or 63 for "a four-letter tag follows".
const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

function varint(buf: Buffer, at: number): [value: number, next: number] {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    const byte = buf[at++] ?? 0;
    value = value * 128 + (byte & 0x7f);
    if (!(byte & 0x80)) break;
  }
  return [value, at];
}

/** Every code point the font has a glyph for. */
export function woff2Codepoints(file: Buffer): Set<number> {
  if (file.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file');
  const count = file.readUInt16BE(12), compressed = file.readUInt32BE(20);
  let at = 48;
  const tables: { tag: string; length: number }[] = [];
  for (let i = 0; i < count; i++) {
    const flags = file[at++] ?? 0, index = flags & 0x3f;
    const tag = index === 63 ? file.toString('latin1', at, (at += 4)) : KNOWN[index] ?? '';
    const [length, afterLength] = varint(file, at);
    at = afterLength;
    // glyf and loca are the only transformed tables (version 0); a transformed table lists its own, shorter length too.
    const transformed = (tag === 'glyf' || tag === 'loca') ? ((flags >> 6) & 3) === 0 : ((flags >> 6) & 3) !== 0;
    tables.push({ tag, length: transformed ? varint(file, at)[0] : length });
    if (transformed) at = varint(file, at)[1];
  }
  const data = brotliDecompressSync(file.subarray(at, at + compressed));
  let offset = 0;
  for (const table of tables) {
    if (table.tag === 'cmap') return cmapCodepoints(data.subarray(offset, offset + table.length));
    offset += table.length;
  }
  throw new Error('no cmap table');
}

function cmapCodepoints(cmap: Buffer): Set<number> {
  const found = new Set<number>();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const at = cmap.readUInt32BE(4 + i * 8 + 4), format = cmap.readUInt16BE(at);
    if (format === 4) {
      const segments = cmap.readUInt16BE(at + 6) / 2;
      for (let s = 0; s < segments; s++) {
        const end = cmap.readUInt16BE(at + 14 + s * 2), start = cmap.readUInt16BE(at + 16 + segments * 2 + s * 2);
        for (let c = start; c <= end && c < 0xffff; c++) found.add(c);
      }
    } else if (format === 12) {
      for (let g = 0; g < cmap.readUInt32BE(at + 12); g++) {
        const group = at + 16 + g * 12;
        for (let c = cmap.readUInt32BE(group); c <= cmap.readUInt32BE(group + 4); c++) found.add(c);
      }
    }
  }
  return found;
}
