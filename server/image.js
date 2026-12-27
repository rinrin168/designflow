// Reads the real type and size of an image from its bytes. File names and claimed types are not trusted.
import { ReviewError } from './errors.js';

export const MAX_BYTES = 7 * 1024 * 1024;
export const MAX_EDGE = 2576;
export const MAX_PATCHES = 4784; // 28 px squares, the unit the AI reads and bills
export const MIN_EDGE = 200;

function png(b) {
  if (b.length < 45 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a) return null;
  if (b.toString('latin1', 12, 16) !== 'IHDR') return {};
  return { type: 'image/png', width: b.readUInt32BE(16), height: b.readUInt32BE(20), complete: b.includes('IEND', -16, 'latin1') };
}

function jpeg(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return {};
    const marker = b[i + 1];
    if (marker === 0xff) { i++; continue; }
    const frame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (frame) return { type: 'image/jpeg', width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5), complete: b.lastIndexOf(Buffer.from([0xff, 0xd9])) > i };
    const length = b.readUInt16BE(i + 2);
    if (length < 2) return {};
    i += 2 + length;
  }
  return {};
}

function webp(b) {
  if (b.length < 30 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
  const complete = b.length >= b.readUInt32LE(4) + 8, type = 'image/webp', kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return { type, complete, width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return { type, complete, width: (n & 0x3fff) + 1, height: ((n >>> 14) & 0x3fff) + 1 }; }
  if (kind === 'VP8 ') return { type, complete, width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  return {};
}

export function readImage(bytes) {
  const found = png(bytes) ?? jpeg(bytes) ?? webp(bytes);
  if (!found) throw new ReviewError('image_type');
  const { type, width, height, complete } = found;
  if (!width || !height || !complete) throw new ReviewError('image_broken');
  if (bytes.length > MAX_BYTES || Math.max(width, height) > MAX_EDGE || Math.ceil(width / 28) * Math.ceil(height / 28) > MAX_PATCHES) throw new ReviewError('image_large');
  if (Math.min(width, height) < MIN_EDGE) throw new ReviewError('image_small');
  return { type, width, height };
}
