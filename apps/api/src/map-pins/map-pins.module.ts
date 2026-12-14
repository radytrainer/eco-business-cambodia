import { Controller, Get, Module, Param, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import sharp from 'sharp';
import { Public } from '../common/decorators';
import { PIN_ICONS } from './icons';

const BASE = 28; // pin size in density-independent pixels
const cache = new Map<string, Buffer>(); // a few dozen small PNGs at most (icon × colour × scale)

/** Round pin in the category colour with a white border and the category's white icon (same style as the website markers). */
export function pinSvg(icon: string, color: string, px: number, verified: boolean) {
  const shapes = PIN_ICONS[icon] ?? PIN_ICONS.leaf!;
  const r = px / 2;
  const border = Math.max(2, px * 0.07);
  const iconSize = px * 0.52;
  const offset = (px - iconSize) / 2;
  const dot = verified
    ? `<circle cx="${px * 0.82}" cy="${px * 0.18}" r="${px * 0.15}" fill="#ffffff"/><circle cx="${px * 0.82}" cy="${px * 0.18}" r="${px * 0.1}" fill="#2f7d4f"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}">
  <circle cx="${r}" cy="${r}" r="${r - 1}" fill="#000000" fill-opacity="0.18"/>
  <circle cx="${r}" cy="${r - 0.5}" r="${r - border / 2 - 1.5}" fill="#${color}" stroke="#ffffff" stroke-width="${border}"/>
  <svg x="${offset}" y="${offset - 0.5}" width="${iconSize}" height="${iconSize}" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>
  ${dot}
</svg>`;
}

@ApiTags('map')
@Controller('map-pins')
export class MapPinsController {
  /**
   * GET /map-pins/recycle.png?color=2f7d4f&scale=3&verified=1
   * Public, cacheable PNG used as a native map marker by the mobile app (expo-maps needs an image).
   */
  @Public()
  @SkipThrottle()
  @Get(':file')
  async pin(@Param('file') file: string, @Query('color') color: string | undefined, @Query('scale') scale: string | undefined, @Query('verified') verified: string | undefined, @Res() res: Response) {
    const icon = file.replace(/\.png$/i, '').toLowerCase();
    const hex = /^[0-9a-f]{6}$/i.test(color ?? '') ? color!.toLowerCase() : '2f7d4f';
    const s = Math.min(4, Math.max(1, Math.round(Number(scale) || 3)));
    const v = verified === '1' || verified === 'true';
    const key = `${PIN_ICONS[icon] ? icon : 'leaf'}|${hex}|${s}|${v}`;
    let png = cache.get(key);
    if (!png) {
      png = await sharp(Buffer.from(pinSvg(PIN_ICONS[icon] ? icon : 'leaf', hex, BASE * s, v))).png().toBuffer();
      cache.set(key, png);
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.end(png);
  }
}

@Module({ controllers: [MapPinsController] })
export class MapPinsModule {}
