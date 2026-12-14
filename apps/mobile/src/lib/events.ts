import * as Calendar from 'expo-calendar/legacy';
import { Linking, Platform } from 'react-native';
import type { Locale } from './i18n';

/** An event as the public API returns it (GET /events, GET /events/:slug). */
export interface EventItem {
  id: string;
  slug: string;
  titleEn: string;
  titleKm: string | null;
  descriptionEn: string | null;
  descriptionKm: string | null;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  url: string | null;
  isDemo?: boolean;
  cover?: { url: string } | null;
}

export const eventTitle = (e: EventItem, locale: Locale) => (locale === 'km' && e.titleKm) || e.titleEn;
export const eventText = (e: EventItem, locale: Locale) => (locale === 'km' && e.descriptionKm) || e.descriptionEn || '';

// Events happen in Cambodia: always show Cambodia time, whatever the phone's own time zone is.
const TZ = 'Asia/Phnom_Penh';
const fmt = (iso: string, locale: Locale, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale === 'km' ? 'km-KH' : 'en-GB', { timeZone: TZ, ...o }).format(new Date(iso));
const dayKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

export const dateParts = (iso: string, locale: Locale) => ({
  month: fmt(iso, locale, { month: 'short' }),
  day: fmt(iso, locale, { day: 'numeric' }),
  weekday: fmt(iso, locale, { weekday: 'short' }),
});
export const monthLabel = (iso: string, locale: Locale) => fmt(iso, locale, { month: 'long', year: 'numeric' });
export const isMultiDay = (e: EventItem) => !!e.endsAt && dayKey(e.startsAt) !== dayKey(e.endsAt);

/** "Monday, 21 December 2026" or "4 Jan – 5 Jan 2027" */
export function dateLine(e: EventItem, locale: Locale) {
  if (isMultiDay(e)) return `${fmt(e.startsAt, locale, { day: 'numeric', month: 'short' })} – ${fmt(e.endsAt!, locale, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  return fmt(e.startsAt, locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
/** "07:00 – 09:00" */
export function timeLine(e: EventItem, locale: Locale) {
  const t = (d: string) => fmt(d, locale, { hour: '2-digit', minute: '2-digit', hour12: false });
  return e.endsAt ? `${t(e.startsAt)} – ${t(e.endsAt)}` : t(e.startsAt);
}

/** Whole days until the start in Cambodia (0 = today), or null once it has started. */
export function daysUntil(e: EventItem, now = new Date()) {
  const diff = Math.round((Date.parse(dayKey(e.startsAt)) - Date.parse(dayKey(now.toISOString()))) / 86_400_000);
  return diff < 0 ? null : diff;
}
export const hasEnded = (e: EventItem, now = Date.now()) => Date.parse(e.endsAt ?? e.startsAt) < now;

export const mapsUrl = (location: string) =>
  Platform.OS === 'ios' ? `http://maps.apple.com/?q=${encodeURIComponent(location)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;

const stamp = (d: string) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const endOf = (e: EventItem) => e.endsAt ?? new Date(Date.parse(e.startsAt) + 2 * 3_600_000).toISOString();

/**
 * Opens the phone's own "new event" screen with everything filled in; the person saves it
 * themselves, so no calendar permission is needed. Falls back to Google Calendar in the browser.
 */
export async function addToCalendar(e: EventItem, locale: Locale, pageUrl: string) {
  const title = eventTitle(e, locale);
  const notes = `${eventText(e, locale).slice(0, 800)}\n\n${pageUrl}`.trim();
  try {
    await Calendar.createEventInCalendarAsync({
      title, notes, location: e.location ?? undefined, url: pageUrl,
      startDate: new Date(e.startsAt), endDate: new Date(endOf(e)), timeZone: TZ,
    });
  } catch {
    const qs = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${stamp(e.startsAt)}/${stamp(endOf(e))}`, details: notes, location: e.location ?? '', ctz: TZ });
    await Linking.openURL(`https://calendar.google.com/calendar/render?${qs.toString()}`);
  }
}
