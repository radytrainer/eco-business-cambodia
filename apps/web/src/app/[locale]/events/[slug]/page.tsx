import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, CalendarDays, ChevronRight, Clock, ExternalLink, Info, MapPin, Navigation } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { serverApi, safe } from '@/lib/api-server';
import { AddToCalendar } from '@/components/site/add-to-calendar';
import { ArticleShare } from '@/components/site/article-share';
import { cn, SITE_URL } from '@/lib/utils';
import { DateTile, EventRow as EventRowCard } from '@/components/site/event-card';
import { dateLine, daysUntil, eventDescription, eventTitle, isMultiDay, mapsUrl, timeLine, type EventRow } from '@/lib/events';

type Params = Promise<{ locale: string; slug: string }>;
const load = (slug: string) => safe(serverApi.get<EventRow>(`/events/${encodeURIComponent(slug)}`), null);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  const e = await load(slug);
  if (!e) return {};
  const description = eventDescription(e, locale).split('\n')[0]?.slice(0, 170);
  return {
    title: eventTitle(e, locale),
    description,
    alternates: { canonical: `/${locale}/events/${slug}`, languages: { en: `/en/events/${slug}`, km: `/km/events/${slug}` } },
    openGraph: { type: 'website', title: eventTitle(e, locale), description, images: e.cover?.url ? [e.cover.url] : undefined },
    // Demonstration events are for previewing only.
    robots: e.isDemo ? { index: false, follow: false } : undefined,
  };
}

export default async function EventPage({ params }: { params: Params }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const e = await load(slug);
  if (!e) notFound();
  const t = await getTranslations();
  const others = (await safe(serverApi.getPaged<EventRow>('/events', { pageSize: 4 }), { items: [] as EventRow[], meta: { page: 1, pageSize: 4, total: 0, totalPages: 1 } })).items.filter((o) => o.id !== e.id).slice(0, 3);
  const countdown = (o: EventRow) => { const d = daysUntil(o); return d === null ? t('events.happeningNow') : d === 0 ? t('events.today') : d === 1 ? t('events.tomorrow') : t('events.inDays', { n: d }); };
  const pageUrl = `${SITE_URL}/${locale}/events/${slug}`;
  const ended = Date.parse(e.endsAt ?? e.startsAt) < Date.now();
  const until = daysUntil(e);
  const status = ended ? t('events.ended') : until === null ? t('events.happeningNow') : until === 0 ? t('events.today') : until === 1 ? t('events.tomorrow') : t('events.inDays', { n: until });
  const paragraphs = eventDescription(e, locale).split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: eventTitle(e, locale),
    description: paragraphs[0],
    startDate: e.startsAt,
    endDate: e.endsAt ?? undefined,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: e.location ? { '@type': 'Place', name: e.location, address: e.location } : undefined,
    image: e.cover?.url ?? undefined,
    url: pageUrl,
    organizer: { '@type': 'Organization', name: 'Eco Business Cambodia', url: SITE_URL },
  };

  const calLabels = { add: t('events.addToCalendar'), google: t('events.googleCalendar'), ics: t('events.appleOutlook') };
  const chip = 'inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-sm ring-1 ring-white/15';

  return (
    <article className="pb-16">
      {!e.isDemo && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />}

      {/* Header band */}
      <header className="relative overflow-hidden bg-brand-900 text-white">
        {e.cover?.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={e.cover.url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20" />
        ) : (
          <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 10% 30%, #3a8c5e 0, transparent 45%), radial-gradient(circle at 90% 60%, #25613e 0, transparent 40%)' }} aria-hidden />
        )}
        <CalendarDays className="pointer-events-none absolute -right-8 -bottom-14 size-72 -rotate-12 text-white/[0.05]" aria-hidden />
        <div className="container-page relative max-w-5xl pt-6 pb-10 md:pb-12">
          <nav aria-label={t('learn.breadcrumb')} className="flex items-center gap-1 text-sm text-brand-100">
            <Link href="/events" className="text-brand-100 no-underline hover:text-white">{t('events.title')}</Link>
            <ChevronRight className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate text-white/80">{eventTitle(e, locale)}</span>
          </nav>
          <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start">
            <DateTile iso={e.startsAt} locale={locale} size="lg" muted={ended} className="border-white/20" />
            <div className="min-w-0 flex-1">
              <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', ended ? 'bg-white/15 text-white' : 'bg-white text-brand-800')}>
                {!ended && <span className="size-1.5 animate-pulse rounded-full bg-brand-600" aria-hidden />}{status}
              </span>
              <h1 className="mt-3 text-3xl leading-tight text-balance text-white md:text-[2.5rem]">{eventTitle(e, locale)}</h1>
              <ul className="mt-4 flex flex-wrap gap-2">
                <li className={chip}><CalendarDays className="size-4 text-brand-100" aria-hidden /><time dateTime={e.startsAt}>{dateLine(e, locale)}</time></li>
                <li className={chip}><Clock className="size-4 text-brand-100" aria-hidden />{timeLine(e, locale)}</li>
                {e.location && <li className={chip}><MapPin className="size-4 text-brand-100" aria-hidden />{e.location}</li>}
              </ul>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                {!ended && <AddToCalendar e={e} locale={locale} pageUrl={pageUrl} labels={calLabels} />}
                {e.url && (
                  <a href={e.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white no-underline ring-1 ring-white/20 transition hover:bg-brand-600">
                    {t('events.moreInfo')}<ExternalLink className="size-4" aria-hidden />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="container-page max-w-5xl">
        {ended && (
          <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-line bg-sand-50 p-4 sm:flex-row sm:items-center sm:justify-between" role="status">
            <p className="flex items-center gap-2 text-sm text-ink"><Info className="size-4 shrink-0 text-ink-muted" aria-hidden />{t('events.endedNotice')}</p>
            <Link href="/events" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 no-underline hover:underline">{t('events.seeUpcoming')}<ArrowRight className="size-4" aria-hidden /></Link>
          </div>
        )}

        {e.cover?.url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={e.cover.url} alt="" className="mt-8 aspect-[16/7] w-full rounded-2xl border border-line object-cover shadow-card" />
        )}

        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold">{t('events.about')}</h2>
            <div className="mt-4 max-w-[68ch] space-y-4 text-[1.0625rem] leading-8 text-ink">
              {paragraphs.length ? paragraphs.map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>) : <p className="text-ink-muted">{t('events.noDescription')}</p>}
            </div>
          </div>

          <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
            <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
              <h2 className="border-b border-line bg-sand-50 px-5 py-3 text-sm font-semibold">{t('events.whenWhere')}</h2>
              <dl className="space-y-4 p-5 text-sm">
                <Row icon={CalendarDays} label={t('events.date')}><time dateTime={e.startsAt}>{dateLine(e, locale)}</time></Row>
                <Row icon={Clock} label={t('events.time')} sub={t('events.cambodiaTime')}>
                  {timeLine(e, locale)}{isMultiDay(e) && <span className="font-normal text-ink-muted"> · {t('events.daily')}</span>}
                </Row>
                {e.location && (
                  <Row icon={MapPin} label={t('events.location')}>
                    {e.location}
                    <a href={mapsUrl(e.location)} target="_blank" rel="noopener noreferrer" className="mt-1 flex items-center gap-1 text-sm font-medium text-brand-700 no-underline hover:underline"><Navigation className="size-3.5" aria-hidden />{t('events.openMap')}</a>
                  </Row>
                )}
              </dl>
            </div>
            <div className="rounded-2xl border border-line bg-sand-50 p-5">
              <h2 className="text-sm font-semibold">{t('events.shareTitle')}</h2>
              <p className="mt-1 text-xs text-ink-muted">{t('events.shareHint')}</p>
              <ArticleShare title={eventTitle(e, locale)} className="mt-3" />
            </div>
          </aside>
        </div>

        {others.length > 0 && (
          <section className="mt-14 border-t border-line pt-10" aria-labelledby="others-heading">
            <div className="mb-4 flex items-end justify-between gap-4">
              <h2 id="others-heading" className="text-2xl font-semibold tracking-tight">{t('events.otherEvents')}</h2>
              <Link href="/events" className="shrink-0 text-sm font-medium text-brand-700 no-underline hover:underline">{t('events.allEvents')} →</Link>
            </div>
            <ul className="grid gap-3 md:grid-cols-2">
              {others.map((o) => <li key={o.id}><EventRowCard e={o} locale={locale} badge={countdown(o)} multiDayLabel={t('events.multiDay')} /></li>)}
            </ul>
          </section>
        )}

        {others.length === 0 && (
          <div className="mt-12 border-t border-line pt-6">
            <Link href="/events" className="text-sm font-medium text-brand-700 no-underline hover:underline">← {t('events.allEvents')}</Link>
          </div>
        )}
      </div>
    </article>
  );
}

function Row({ icon: Icon, label, sub, children }: { icon: typeof Clock; label: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700"><Icon className="size-4" aria-hidden /></span>
      <div className="min-w-0">
        <dt className="text-xs text-ink-muted">{label}</dt>
        <dd className="font-medium text-ink">{children}</dd>
        {sub && <dd className="text-xs text-ink-muted">{sub}</dd>}
      </div>
    </div>
  );
}
