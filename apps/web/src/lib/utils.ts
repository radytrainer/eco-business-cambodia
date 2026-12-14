import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export function formatNumber(n: number, locale: string, opts?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(locale === 'km' ? 'km-KH' : 'en-US', opts).format(n);
}

export function compactNumber(n: number, locale: string) {
  return formatNumber(n, locale, { notation: n >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 1 });
}

export function formatDate(d: string | Date, locale: string, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  return new Intl.DateTimeFormat(locale === 'km' ? 'km-KH' : 'en-GB', { timeZone: 'Asia/Phnom_Penh', ...opts }).format(new Date(d));
}

export function localized<T extends { nameEn: string; nameKm?: string | null }>(x: T | null | undefined, locale: string) {
  if (!x) return '';
  return locale === 'km' && x.nameKm ? x.nameKm : x.nameEn;
}

export const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

/** Is the business open now (Phnom Penh time)? null when hours are unknown. */
export function isOpenNow(hours: { dayOfWeek: number; opensAt: string | null; closesAt: string | null; isClosed: boolean }[]) {
  if (!hours.length) return null;
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Phnom_Penh' }));
  const day = now.getDay();
  const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const today = hours.filter((h) => h.dayOfWeek === day);
  if (!today.length) return null;
  return today.some((h) => !h.isClosed && h.opensAt && h.closesAt && h.opensAt <= hm && hm < h.closesAt);
}

export function directionsUrl(lat: number, lng: number, provider: 'google' | 'apple' | 'osm' = 'google') {
  if (provider === 'apple') return `https://maps.apple.com/?daddr=${lat},${lng}`;
  if (provider === 'osm') return `https://www.openstreetmap.org/directions?to=${lat}%2C${lng}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}
