import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, CalendarDays, CalendarPlus, Clock, History, Leaf, MapPin, Recycle, Sparkles, Store, Users, Wrench } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { serverApi, safe } from '@/lib/api-server';
import { cn, formatDate, SITE_URL } from '@/lib/utils';
import { AddToCalendar } from '@/components/site/add-to-calendar';
import { DateTile, EventRow as EventRowCard } from '@/components/site/event-card';
import { dateBadge, dateLine, daysUntil, eventDescription, eventTitle, isMultiDay, timeLine, type EventRow } from '@/lib/events';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'events' });
  return { title: t('title'), description: t('intro'), alternates: { canonical: `/${locale}/events`, languages: { en: '/en/events', km: '/km/events' } } };
}

const empty = { items: [] as EventRow[], meta: { page: 1, pageSize: 20, total: 0, totalPages: 1 } };

export default async function EventsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ show?: string }> }) {
  const { locale } = await params;
  const showPast = (await searchParams).show === 'past';
  setRequestLocale(locale);
  const t = await getTranslations('events');
  const [upcoming, past] = await Promise.all([
    safe(serverApi.getPaged<EventRow>('/events', { pageSize: 30 }), empty),
    safe(serverApi.getPaged<EventRow>('/events', { pageSize: showPast ? 30 : 1, past: true }), empty),
  ]);
  const [next, ...later] = upcoming.items;
  const pageUrl = (e: EventRow) => `${SITE_URL}/${locale}/events/${e.slug}`;
  const countdown = (e: EventRow) => {
    const d = daysUntil(e);
    return d === null ? t('happeningNow') : d === 0 ? t('today') : d === 1 ? t('tomorrow') : t('inDays', { n: d });
  };
  const calLabels = { add: t('addToCalendar'), google: t('googleCalendar'), ics: t('appleOutlook') };

  // "Also coming up", grouped under month headings so the list reads like a calendar.
  const months: { key: string; label: string; items: EventRow[] }[] = [];
  for (const e of later) {
    const label = formatDate(e.startsAt, locale, { month: 'long', year: 'numeric' });
    const last = months.at(-1);
    if (last?.label === label) last.items.push(e);
    else months.push({ key: e.id, label, items: [e] });
  }

  const tabs = [
    { href: '/events', on: !showPast, icon: CalendarDays, label: t('upcoming'), n: upcoming.meta.total },
    { href: '/events?show=past', on: showPast, icon: History, label: t('past'), n: past.meta.total },
  ];
  const ideas = [
    { icon: Users, label: t('ideaCleanups') },
    { icon: Leaf, label: t('ideaWorkshops') },
    { icon: Wrench, label: t('ideaRepair') },
    { icon: Store, label: t('ideaMarkets') },
  ];

  return (
    <div className="pb-16">
      {/* Header band (same style as the directory) */}
      <section className="relative overflow-hidden bg-brand-900 text-white">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 10% 30%, #3a8c5e 0, transparent 45%), radial-gradient(circle at 90% 60%, #25613e 0, transparent 40%)' }} aria-hidden />
        <CalendarDays className="pointer-events-none absolute -right-8 -bottom-14 size-72 -rotate-12 text-white/[0.05]" aria-hidden />
        <div className="container-page relative flex flex-col gap-6 py-10 md:flex-row md:items-end md:justify-between md:py-12">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold tracking-wide text-brand-100 uppercase">{t('eyebrow')}</p>
            <h1 className="mt-1 text-3xl text-white md:text-4xl">{t('title')}</h1>
            <p className="mt-2 text-brand-100">{t('intro')}</p>
          </div>
          <Link href="/contact?topic=event" className="inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-xl bg-white px-4 text-sm font-semibold text-brand-800 no-underline shadow-card transition hover:bg-brand-50 md:self-auto">
            <CalendarPlus className="size-4" aria-hidden />{t('suggestEvent')}
          </Link>
        </div>
      </section>

      <div className="container-page">
        {/* Upcoming / Past tabs */}
        <nav aria-label={t('title')} className="mt-8 flex gap-2 border-b border-line">
          {tabs.map((tab) => (
            <Link key={tab.href} href={tab.href} aria-current={tab.on ? 'page' : undefined} scroll={false}
              className={cn('-mb-px inline-flex items-center gap-2 border-b-2 px-3 pb-3 text-sm font-semibold no-underline transition', tab.on ? 'border-brand-600 text-brand-800' : 'border-transparent text-ink-muted hover:text-ink')}>
              <tab.icon className="size-4" aria-hidden />{tab.label}
              <span className={cn('rounded-full px-2 py-0.5 text-xs tabular-nums', tab.on ? 'bg-brand-600 text-white' : 'bg-sand-100 text-ink-muted')}>{tab.n}</span>
            </Link>
          ))}
        </nav>

        {!showPast && (next ? (
          <>
            {/* Next up: the one event people should not miss */}
            <section className="mt-8" aria-labelledby="next-heading">
              <h2 id="next-heading" className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-wide text-brand-700 uppercase"><Sparkles className="size-4" aria-hidden />{t('nextUp')}</h2>
              <article className="group relative grid overflow-hidden rounded-3xl border border-line bg-white shadow-card transition hover:shadow-pop md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                <div className="relative min-h-56 overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900">
                  {next.cover?.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={next.cover.url} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                  ) : (
                    <>
                      <div className="absolute inset-0 opacity-40" style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, #5aa87a 0, transparent 40%), radial-gradient(circle at 80% 90%, #1d4f33 0, transparent 45%)' }} aria-hidden />
                      <Recycle className="absolute -right-6 -bottom-8 size-56 text-white/10" aria-hidden />
                      <div className="relative flex h-full flex-col items-center justify-center py-10 text-white">
                        <span className="text-sm font-semibold tracking-[0.2em] uppercase opacity-90">{dateBadge(next.startsAt, locale).month}</span>
                        <span className="text-8xl leading-none font-bold tabular-nums">{dateBadge(next.startsAt, locale).day}</span>
                        <span className="mt-1 text-sm opacity-90">{dateBadge(next.startsAt, locale).weekday}</span>
                      </div>
                    </>
                  )}
                  <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-800 shadow-card">
                    <span className="size-1.5 animate-pulse rounded-full bg-brand-600" aria-hidden />{countdown(next)}
                  </span>
                </div>
                <div className="flex flex-col p-6 md:p-8">
                  <div className="flex items-start gap-4">
                    {next.cover?.url && <DateTile iso={next.startsAt} locale={locale} />}
                    <h3 className="text-2xl leading-snug font-bold tracking-tight text-balance md:text-3xl">
                      <Link href={`/events/${next.slug}`} className="text-ink no-underline after:absolute after:inset-0 group-hover:text-brand-700">{eventTitle(next, locale)}</Link>
                    </h3>
                  </div>
                  <ul className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                    <Fact icon={CalendarDays}><time dateTime={next.startsAt}>{dateLine(next, locale)}</time></Fact>
                    <Fact icon={Clock}>{timeLine(next, locale)}{isMultiDay(next) && <span className="text-ink-muted"> · {t('daily')}</span>}</Fact>
                    {next.location && <Fact icon={MapPin} wide>{next.location}</Fact>}
                  </ul>
                  {eventDescription(next, locale) && <p className="mt-5 line-clamp-3 text-ink-muted">{eventDescription(next, locale).split('\n')[0]}</p>}
                  <div className="relative z-10 mt-auto flex flex-wrap items-center gap-3 pt-6">
                    <Link href={`/events/${next.slug}`} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white no-underline transition hover:bg-brand-700">{t('details')}<ArrowRight className="size-4" aria-hidden /></Link>
                    <AddToCalendar e={next} locale={locale} pageUrl={pageUrl(next)} labels={calLabels} />
                  </div>
                </div>
              </article>
            </section>

            {/* The rest, as a month-by-month timeline */}
            {months.length > 0 && (
              <section className="mt-12" aria-labelledby="upcoming-heading">
                <h2 id="upcoming-heading" className="text-2xl font-semibold tracking-tight">{t('alsoComing')}</h2>
                <div className="mt-5 space-y-8">
                  {months.map((m) => (
                    <div key={m.key}>
                      <h3 className="mb-3 flex items-center gap-3 text-sm font-semibold tracking-wide text-ink-muted uppercase">
                        {m.label}<span className="h-px flex-1 bg-line" aria-hidden />
                      </h3>
                      <ul className="grid gap-3 lg:grid-cols-2">
                        {m.items.map((e) => <li key={e.id}><EventRowCard e={e} locale={locale} badge={countdown(e)} multiDayLabel={t('multiDay')} /></li>)}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <Empty icon={CalendarDays} title={t('none')} text={t('noneHint')} action={past.meta.total > 0 ? { href: '/events?show=past', label: t('seePast') } : undefined} />
        ))}

        {showPast && (past.items.length ? (
          <section className="mt-8" aria-label={t('past')}>
            <p className="mb-4 text-sm text-ink-muted">{t('pastHint')}</p>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {past.items.map((e) => <li key={e.id}><EventRowCard e={e} locale={locale} muted badge={t('ended')} multiDayLabel={t('multiDay')} /></li>)}
            </ul>
          </section>
        ) : (
          <Empty icon={History} title={t('noPast')} text={t('noneHint')} action={{ href: '/events', label: t('seeUpcoming') }} />
        ))}

        {/* Call to action for organisers */}
        <section className="relative mt-14 overflow-hidden rounded-3xl bg-brand-50 p-6 ring-1 ring-brand-100 md:p-10">
          <CalendarPlus className="pointer-events-none absolute -top-6 -right-6 size-40 text-brand-100" aria-hidden />
          <div className="relative grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div>
              <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">{t('ctaEyebrow')}</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">{t('ctaTitle')}</h2>
              <p className="mt-2 max-w-2xl text-ink-muted">{t('ctaText')}</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {ideas.map((i) => (
                  <li key={i.label} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm text-ink ring-1 ring-line"><i.icon className="size-4 text-brand-700" aria-hidden />{i.label}</li>
                ))}
              </ul>
            </div>
            <Link href="/contact?topic=event" className="inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white no-underline transition hover:bg-brand-700 md:self-auto">
              {t('suggestEvent')}<ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

function Fact({ icon: Icon, children, wide }: { icon: typeof Clock; children: React.ReactNode; wide?: boolean }) {
  return (
    <li className={cn('flex items-center gap-2.5 text-ink', wide && 'sm:col-span-2')}>
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700"><Icon className="size-4" aria-hidden /></span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

function Empty({ icon: Icon, title, text, action }: { icon: typeof Clock; title: string; text: string; action?: { href: string; label: string } }) {
  return (
    <section className="mt-8 rounded-3xl border border-dashed border-line bg-sand-50 px-6 py-14 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-white text-ink-muted ring-1 ring-line"><Icon className="size-7" aria-hidden /></span>
      <h2 className="mt-4 text-xl font-semibold">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-ink-muted">{text}</p>
      {action && <Link href={action.href} className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink no-underline hover:border-brand-300">{action.label}<ArrowRight className="size-4" aria-hidden /></Link>}
    </section>
  );
}
