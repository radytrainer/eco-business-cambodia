import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, ArrowUpRight, BadgeCheck, BookOpen, Calculator, CalendarDays, ClipboardCheck, Flag, Leaf, Mail, MapPinned, MessageSquareText, Store, UserCheck } from 'lucide-react';
import { serverApi, safe } from '@/lib/api-server';
import { Link } from '@/i18n/navigation';
import { cn, compactNumber } from '@/lib/utils';


/** Square versions of partner logos for the About page cards (supplied by the project lead, 2026-12-14). */
const SQUARE_LOGOS: Record<string, string> = {
  '/attribution/impact-hub-phnom-penh.png': '/attribution/impact-hub-phnom-penh-square.png',
  '/attribution/passerelles-numeriques.png': '/attribution/passerelles-numeriques-square.png',
};
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'about' });
  return { title: t('title'), description: t('lead'), alternates: { canonical: `/${locale}/about`, languages: { en: '/en/about', km: '/km/about' } } };
}

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('about');
  const tn = await getTranslations('nav');
  const [s, stats, learn] = await Promise.all([
    safe(serverApi.settings.public(), null),
    safe(serverApi.get<{ businesses: number; verified: number; categories: number; provinces: number }>('/stats/public'), null),
    safe(serverApi.articles.list({ pageSize: 1, locale }), null),
  ]);

  const numbers = [
    stats && { value: stats.businesses, label: t('statBusinesses') },
    stats && { value: stats.provinces, label: t('statProvinces') },
    stats && { value: stats.categories, label: t('statCategories') },
    learn && { value: learn.meta.total, label: t('statLearn') },
  ].filter((x): x is { value: number; label: string } => !!x && x.value > 0);

  const offers = [
    { icon: Store, title: tn('ecoBizDirectory'), text: t('offerDirectory'), href: '/directory', tone: 'bg-brand-100 text-brand-800' },
    { icon: BookOpen, title: tn('environmentalInfo'), text: t('offerLearn'), href: '/learn', tone: 'bg-sky-100 text-sky-800' },
    { icon: Calculator, title: tn('calculators'), text: t('offerCalculators'), href: '/calculators', tone: 'bg-amber-100 text-amber-800' },
    { icon: CalendarDays, title: tn('events'), text: t('offerEvents'), href: '/events', tone: 'bg-violet-100 text-violet-800' },
  ];
  // The original owner's credit always comes first (Decision D3), then partners in admin order.
  const people = s ? [...s.attributionLogos, ...s.partners].filter((p) => p.logoUrl) : [];
  // This section shows square logos; the footer keeps the wide ones stored in Admin → Attribution.
  const squareLogo = (url: string) => SQUARE_LOGOS[url] ?? url;

  const steps = [
    { icon: ClipboardCheck, title: t('step1Title'), text: t('step1') },
    { icon: UserCheck, title: t('step2Title'), text: t('step2') },
    { icon: BadgeCheck, title: t('step3Title'), text: t('step3') },
    { icon: Flag, title: t('step4Title'), text: t('step4') },
  ];

  const ways = [
    { icon: Store, title: tn('addBusiness'), text: t('wayAdd'), href: '/dashboard/businesses/new' },
    { icon: MessageSquareText, title: t('wayReportTitle'), text: t('wayReport'), href: '/directory' },
    { icon: CalendarDays, title: t('wayEventTitle'), text: t('wayEvent'), href: '/contact?topic=event' },
    { icon: Mail, title: tn('contact'), text: t('wayContact'), href: '/contact' },
  ];

  return (
    <div className="pb-16">
      {/* Header band (same style as the directory and events) */}
      <section className="relative overflow-hidden bg-brand-900 text-white">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 10% 30%, #3a8c5e 0, transparent 45%), radial-gradient(circle at 90% 60%, #25613e 0, transparent 40%)' }} aria-hidden />
        <Leaf className="pointer-events-none absolute -right-10 -bottom-16 size-80 rotate-12 text-white/[0.05]" aria-hidden />
        <div className="container-page relative grid gap-10 py-12 md:py-16 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center">
          <div>
            <p className="text-sm font-semibold tracking-wide text-brand-100 uppercase">{t('eyebrow')}</p>
            <h1 className="mt-2 text-3xl leading-tight text-balance text-white md:text-5xl">{t('heroTitle')}</h1>
            <p className="mt-4 max-w-2xl text-lg text-brand-100">{t('lead')}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/directory" className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-white px-5 font-semibold text-brand-800 no-underline shadow-card transition hover:bg-brand-50">{t('ctaExplore')}<ArrowRight className="size-4" aria-hidden /></Link>
              <Link href="/dashboard/businesses/new" className="inline-flex h-11 items-center rounded-xl px-5 font-semibold text-white no-underline ring-1 ring-white/30 transition hover:bg-white/10">{tn('addBusiness')}</Link>
            </div>
          </div>
          {numbers.length > 0 && (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/15 ring-1 ring-white/15">
              {numbers.map((n) => (
                <div key={n.label} className="bg-brand-900/60 p-5 backdrop-blur md:p-6">
                  <dd className="text-3xl font-bold tracking-tight text-white tabular-nums md:text-4xl">{compactNumber(n.value, locale)}</dd>
                  <dt className="mt-1 text-sm text-brand-100">{n.label}</dt>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      <div className="container-page">
        {/* What we do */}
        <section className="mt-14" aria-labelledby="offer-heading">
          <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">{t('offerEyebrow')}</p>
          <h2 id="offer-heading" className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">{t('missionTitle')}</h2>
          <p className="mt-2 max-w-3xl text-ink-muted">{t('mission')}</p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {offers.map(({ icon: Icon, title, text, href, tone }) => (
              <li key={href}>
                <Link href={href} className="group flex h-full flex-col rounded-2xl border border-line bg-white p-5 text-ink no-underline transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-pop">
                  <span className={cn('grid size-12 place-items-center rounded-xl', tone)}><Icon className="size-6" aria-hidden /></span>
                  <span className="mt-4 text-lg font-semibold">{title}</span>
                  <span className="mt-1 flex-1 text-sm text-ink-muted">{text}</span>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-700">{t('open')}<ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Our story + the organisations behind the platform (the original owner's credit must stay visible) */}
        <section className="mt-16 overflow-hidden rounded-3xl border border-line bg-sand-50" aria-labelledby="heritage-heading">
          <div className="grid gap-8 p-6 md:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12">
            <div>
              <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">{t('heritageEyebrow')}</p>
              <h2 id="heritage-heading" className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">{t('heritageTitle')}</h2>
              <p className="mt-4 text-lg leading-relaxed text-ink">{t('heritage')}</p>
              <p className="mt-3 leading-relaxed text-ink-muted">{t('heritageMore')}</p>
              {s?.attributionNote && <p className="mt-5 border-l-4 border-brand-300 pl-4 text-sm text-ink-muted italic">{s.attributionNote}</p>}
            </div>
            {people.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold tracking-wide text-ink-muted uppercase">{t('behindTitle')}</h3>
                {/* One card per organisation, joined by a thin line: square logo, role, name, link to its website. */}
                <ol className="relative mt-4 space-y-3 before:absolute before:top-10 before:bottom-10 before:left-[2.75rem] before:w-px before:bg-line sm:before:left-[3.75rem]">
                  {people.map((p, i) => {
                    const role = locale === 'km' ? p.roleKm ?? p.roleEn : p.roleEn;
                    return (
                      <li key={p.id} className={cn('relative flex items-center gap-3 rounded-2xl border bg-white p-3 pr-3 shadow-sm sm:gap-4 sm:pr-4 transition hover:shadow-md', i === 0 ? 'border-brand-200' : 'border-line')}>
                        <span className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white p-1 ring-1 ring-line sm:size-24 sm:p-1.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={squareLogo(p.logoUrl!)} alt="" className="size-full rounded-xl object-contain" loading="lazy" />
                        </span>
                        <div className="min-w-0 flex-1">
                          {role && (
                            <p className={cn('inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide whitespace-nowrap uppercase sm:px-2.5 sm:text-[11px]', i === 0 ? 'bg-brand-50 text-brand-700' : 'bg-sand-50 text-ink-muted ring-1 ring-line')}>{role}</p>
                          )}
                          <p className="mt-1.5 text-[15px] leading-snug font-semibold text-ink sm:text-lg">{p.name}</p>
                        </div>
                        {p.url && (
                          <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`${p.name} – ${t('visitSite')}`} className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-ink-muted transition hover:border-brand-300 hover:text-brand-700">
                            <ArrowUpRight className="size-4" aria-hidden />
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}
          </div>
        </section>

        {/* How listings work: a numbered path */}
        <section className="mt-16" aria-labelledby="how-heading">
          <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">{t('howEyebrow')}</p>
          <h2 id="how-heading" className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">{t('howTitle')}</h2>
          <p className="mt-2 max-w-3xl text-ink-muted">{t('howIntro')}</p>
          <ol className="relative mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
            <span className="absolute top-6 right-[12.5%] left-[12.5%] hidden h-0.5 bg-gradient-to-r from-brand-200 via-brand-400 to-brand-200 lg:block" aria-hidden />
            {steps.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative flex flex-col items-start lg:items-center lg:text-center">
                <span className="relative grid size-12 place-items-center rounded-full bg-brand-600 text-white shadow-card ring-4 ring-white">
                  <Icon className="size-5" aria-hidden />
                  <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-white text-[11px] font-bold text-brand-800 ring-1 ring-brand-200 tabular-nums">{i + 1}</span>
                </span>
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1 max-w-xs text-sm text-ink-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Get involved */}
        <section className="relative mt-16 overflow-hidden rounded-3xl bg-brand-900 p-6 text-white md:p-10" aria-labelledby="involved-heading">
          <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 85% 20%, #3a8c5e 0, transparent 40%)' }} aria-hidden />
          <div className="relative">
            <p className="text-sm font-semibold tracking-wide text-brand-100 uppercase">{t('helpEyebrow')}</p>
            <h2 id="involved-heading" className="mt-1 text-2xl font-semibold tracking-tight text-white md:text-3xl">{t('helpTitle')}</h2>
            <p className="mt-2 max-w-2xl text-brand-100">{t('helpText')}</p>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ways.map(({ icon: Icon, title, text, href }) => (
                <li key={title}>
                  <Link href={href} className="group flex h-full flex-col rounded-2xl bg-white/10 p-5 text-white no-underline ring-1 ring-white/15 transition hover:-translate-y-0.5 hover:bg-white/15">
                    <span className="grid size-10 place-items-center rounded-xl bg-white/15"><Icon className="size-5" aria-hidden /></span>
                    <span className="mt-3 font-semibold">{title}</span>
                    <span className="mt-1 flex-1 text-sm text-brand-100">{text}</span>
                    <ArrowRight className="mt-3 size-4 transition group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <p className="mt-8 flex items-center gap-2 text-sm text-ink-muted"><MapPinned className="size-4" aria-hidden />{t('footnote')}</p>
      </div>
    </div>
  );
}
