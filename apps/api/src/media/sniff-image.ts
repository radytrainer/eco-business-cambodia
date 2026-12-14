/**
 * Detects the image type of an upload from its first bytes ("magic numbers"), ignoring the file name
 * and the Content-Type the client sent. Only the formats uploads accept are recognised; anything else
 * returns undefined. sharp then decodes the whole image, which is the real validation.
 *
 * Replaces the `file-type` package (2026-12-14): its fixed versions are ESM-only, and a general parser for
 * dozens of formats is more attack surface than a check for seven image signatures needs.
 */
export type ImageMime = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | 'image/avif' | 'image/heic' | 'image/heif';

const ascii = (b: Uint8Array, start: number, end: number) => String.fromCharCode(...b.subarray(start, end));
const startsWith = (b: Uint8Array, sig: number[]) => sig.every((x, i) => b[i] === x);

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs']);
const AVIF_BRANDS = new Set(['avif', 'avis']);
const HEIF_BRANDS = new Set(['mif1', 'msf1']);

/** ISO base media file (HEIC/HEIF/AVIF): "ftyp" box at offset 4, then the major brand and the compatible brands. */
function isoImage(b: Uint8Array): ImageMime | undefined {
  if (b.length < 16 || ascii(b, 4, 8) !== 'ftyp') return undefined;
  const boxSize = Math.min(((b[0]! << 24) | (b[1]! << 16) | (b[2]! << 8) | b[3]!) >>> 0, b.length, 4096);
  if (boxSize < 16) return undefined;
  const brands = [ascii(b, 8, 12)];
  for (let i = 16; i + 4 <= boxSize; i += 4) brands.push(ascii(b, i, i + 4));
  if (brands.some((x) => AVIF_BRANDS.has(x))) return 'image/avif';
  if (brands.some((x) => HEIC_BRANDS.has(x))) return 'image/heic';
  if (brands.some((x) => HEIF_BRANDS.has(x))) return 'image/heif';
  return undefined; // e.g. an MP4 video
}

export function sniffImage(buf: Uint8Array): ImageMime | undefined {
  if (buf.length < 12) return undefined;
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (ascii(buf, 0, 6) === 'GIF87a' || ascii(buf, 0, 6) === 'GIF89a') return 'image/gif';
  if (ascii(buf, 0, 4) === 'RIFF' && ascii(buf, 8, 12) === 'WEBP') return 'image/webp';
  return isoImage(buf);
}
