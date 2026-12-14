import sharp from 'sharp';
import { sniffImage } from './sniff-image';

const ftyp = (major: string, ...compatible: string[]) => {
  const size = 16 + compatible.length * 4;
  const b = Buffer.alloc(size + 8);
  b.writeUInt32BE(size, 0);
  b.write('ftyp', 4, 'ascii');
  b.write(major, 8, 'ascii');
  compatible.forEach((c, i) => b.write(c, 16 + i * 4, 'ascii'));
  return b;
};

describe('sniffImage', () => {
  it('recognises real JPEG, PNG, WebP, GIF and AVIF files made by sharp', async () => {
    const img = sharp({ create: { width: 4, height: 4, channels: 3, background: '#2f7d4f' } });
    expect(sniffImage(await img.clone().jpeg().toBuffer())).toBe('image/jpeg');
    expect(sniffImage(await img.clone().png().toBuffer())).toBe('image/png');
    expect(sniffImage(await img.clone().webp().toBuffer())).toBe('image/webp');
    expect(sniffImage(await img.clone().gif().toBuffer())).toBe('image/gif');
    expect(sniffImage(await img.clone().avif().toBuffer())).toBe('image/avif');
  });

  it('tells HEIC, HEIF and AVIF apart by their brands, and refuses a video in the same container', () => {
    expect(sniffImage(ftyp('heic', 'mif1', 'heic'))).toBe('image/heic');
    expect(sniffImage(ftyp('mif1', 'mif1', 'heic'))).toBe('image/heic'); // iPhone photos often use mif1 + heic
    expect(sniffImage(ftyp('mif1', 'mif1', 'avif'))).toBe('image/avif');
    expect(sniffImage(ftyp('mif1', 'mif1'))).toBe('image/heif');
    expect(sniffImage(ftyp('isom', 'isom', 'mp41'))).toBeUndefined();
  });

  it('refuses everything else, whatever the file is called', () => {
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeUndefined();
    expect(sniffImage(Buffer.from('%PDF-1.7\n%âãÏÓ\n'))).toBeUndefined();
    expect(sniffImage(Buffer.from('<?php echo 1; ?>   '))).toBeUndefined();
    expect(sniffImage(Buffer.from([0xff, 0xd8]))).toBeUndefined(); // too short
    expect(sniffImage(Buffer.alloc(0))).toBeUndefined();
    const lying = Buffer.alloc(32);
    lying.write('RIFF', 0, 'ascii');
    lying.write('AVI ', 8, 'ascii');
    expect(sniffImage(lying)).toBeUndefined();
  });
});
