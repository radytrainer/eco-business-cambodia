import { CalendarPlus } from 'lucide-react';
import { googleCalendarUrl, icsDataUrl, type EventRow } from '@/lib/events';

/** No-JS dropdown: Google Calendar or a downloadable .ics file. */
export function AddToCalendar({ e, locale, pageUrl, labels }: { e: EventRow; locale: string; pageUrl: string; labels: { add: string; google: string; ics: string } }) {
  return (
    <details className="group/cal relative">
      <summary className="inline-flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink transition hover:border-brand-300 hover:bg-brand-50 [&::-webkit-details-marker]:hidden">
        <CalendarPlus className="size-4 text-brand-700" aria-hidden />{labels.add}
      </summary>
      <div className="absolute left-0 z-20 mt-2 w-56 rounded-lg border border-line bg-white p-1 shadow-pop">
        <a href={googleCalendarUrl(e, locale, pageUrl)} target="_blank" rel="noopener noreferrer" className="block rounded-md px-3 py-2 text-sm text-ink no-underline hover:bg-sand-100">{labels.google}</a>
        <a href={icsDataUrl(e, locale, pageUrl)} download={`${e.slug}.ics`} className="block rounded-md px-3 py-2 text-sm text-ink no-underline hover:bg-sand-100">{labels.ics}</a>
      </div>
    </details>
  );
}
