import { formatDate } from '@/lib/utils';

export interface EventRow {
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

export const eventTitle = (e: EventRow, locale: string) => (locale === 'km' && e.titleKm) || e.titleEn;
export const eventDescription = (e: EventRow, locale: string) => (locale === 'km' && e.descriptionKm) || e.descriptionEn || '';

const TZ = 'Asia/Phnom_Penh';
const dayKey = (d: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d));

/** Parts for the calendar-style date badge, in Cambodia time. */
export function dateBadge(iso: string, locale: string) {
  return {
    month: formatDate(iso, locale, { month: 'short' }),
    day: formatDate(iso, locale, { day: 'numeric' }),
    weekday: formatDate(iso, locale, { weekday: 'short' }),
  };
}

export const isMultiDay = (e: EventRow) => !!e.endsAt && dayKey(e.startsAt) !== dayKey(e.endsAt);

/** "Sat 20 Dec 2026" / "20–21 Dec 2026" */
export function dateLine(e: EventRow, locale: string) {
  if (isMultiDay(e)) return `${formatDate(e.startsAt, locale, { day: 'numeric', month: 'short' })} – ${formatDate(e.endsAt!, locale, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  return formatDate(e.startsAt, locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** "07:00 – 09:00" (Cambodia time) */
export function timeLine(e: EventRow, locale: string) {
  const t = (d: string) => formatDate(d, locale, { hour: '2-digit', minute: '2-digit', hour12: false });
  return e.endsAt ? `${t(e.startsAt)} – ${t(e.endsAt)}` : t(e.startsAt);
}

/** Days until the start (0 = today), or null once it has started. */
export function daysUntil(e: EventRow, now = new Date()) {
  const diff = Math.round((Date.parse(dayKey(e.startsAt)) - Date.parse(dayKey(now.toISOString()))) / 86400000);
  return diff < 0 ? null : diff;
}

export const mapsUrl = (location: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;

const icsStamp = (d: string | Date) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const end = (e: EventRow) => e.endsAt ?? new Date(Date.parse(e.startsAt) + 2 * 3600000).toISOString();

export function googleCalendarUrl(e: EventRow, locale: string, pageUrl: string) {
  const qs = new URLSearchParams({
    action: 'TEMPLATE',
    text: eventTitle(e, locale),
    dates: `${icsStamp(e.startsAt)}/${icsStamp(end(e))}`,
    details: `${eventDescription(e, locale).slice(0, 800)}\n\n${pageUrl}`,
    location: e.location ?? '',
    ctz: TZ,
  });
  return `https://calendar.google.com/calendar/render?${qs}`;
}

/** A .ics file (Apple Calendar, Outlook…) as a data URL, so no server round-trip is needed. */
export function icsDataUrl(e: EventRow, locale: string, pageUrl: string) {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\;');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eco Business Cambodia//Events//EN', 'BEGIN:VEVENT',
    `UID:${e.id}@eco-business-cambodia`, `DTSTAMP:${icsStamp(new Date())}`, `DTSTART:${icsStamp(e.startsAt)}`, `DTEND:${icsStamp(end(e))}`,
    `SUMMARY:${esc(eventTitle(e, locale))}`, `DESCRIPTION:${esc(`${eventDescription(e, locale)}\n\n${pageUrl}`)}`,
    ...(e.location ? [`LOCATION:${esc(e.location)}`] : []), `URL:${pageUrl}`, 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}
