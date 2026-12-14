import { ChevronRight, Clock, MapPin, Repeat } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { dateBadge, dateLine, eventTitle, isMultiDay, timeLine, type EventRow } from '@/lib/events';

/** Calendar-page style date tile: month strip, big day number, weekday. */
export function DateTile({ iso, locale, muted, size = 'md', className }: { iso: string; locale: string; muted?: boolean; size?: 'md' | 'lg'; className?: string }) {
  const d = dateBadge(iso, locale);
  return (
    <div className={cn('flex shrink-0 flex-col items-center overflow-hidden rounded-xl border bg-white text-center', size === 'lg' ? 'w-24 shadow-card' : 'w-16', muted ? 'border-line' : 'border-brand-200', className)}>
      <span className={cn('w-full font-semibold tracking-wider uppercase', size === 'lg' ? 'py-1 text-xs' : 'py-0.5 text-[11px]', muted ? 'bg-sand-100 text-ink-muted' : 'bg-brand-600 text-white')}>{d.month}</span>
      <span className={cn('leading-none font-bold text-ink tabular-nums', size === 'lg' ? 'pt-2 text-4xl' : 'pt-1.5 text-2xl', muted && 'text-ink-muted')}>{d.day}</span>
      <span className={cn('text-ink-muted', size === 'lg' ? 'pt-1 pb-2 text-xs' : 'pt-0.5 pb-1.5 text-[11px]')}>{d.weekday}</span>
    </div>
  );
}

/** One event as a row: date tile, status, title, time and place. The whole card is the link. */
export function EventRow({ e, locale, badge, muted, multiDayLabel }: { e: EventRow; locale: string; badge: string; muted?: boolean; multiDayLabel: string }) {
  const multi = isMultiDay(e);
  return (
    <article className={cn('group relative flex h-full items-start gap-4 rounded-2xl border border-line p-4 transition hover:border-brand-300 hover:shadow-card md:p-5', muted ? 'bg-sand-50' : 'bg-white')}>
      <DateTile iso={e.startsAt} locale={locale} muted={muted} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', muted ? 'bg-sand-100 text-ink-muted' : 'bg-brand-50 text-brand-800')}>{badge}</span>
          {multi && <span className="inline-flex items-center gap-1 rounded-full bg-sand-100 px-2 py-0.5 text-xs font-medium text-ink-muted"><Repeat className="size-3" aria-hidden />{multiDayLabel}</span>}
        </div>
        <h3 className="mt-1.5 text-lg leading-snug font-semibold">
          <Link href={`/events/${e.slug}`} className={cn('no-underline after:absolute after:inset-0 group-hover:text-brand-700', muted ? 'text-ink-muted' : 'text-ink')}>{eventTitle(e, locale)}</Link>
        </h3>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
          <span className="inline-flex items-center gap-1.5"><Clock className="size-3.5 shrink-0" aria-hidden />{multi ? dateLine(e, locale) : timeLine(e, locale)}</span>
          {e.location && <span className="inline-flex min-w-0 items-center gap-1.5"><MapPin className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{e.location}</span></span>}
        </p>
      </div>
      <ChevronRight className="mt-1 hidden size-5 shrink-0 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-brand-700 sm:block" aria-hidden />
    </article>
  );
}
