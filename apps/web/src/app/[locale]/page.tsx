import { ArrowRight, Calculator, Leaf, MapPinned, Store } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CATEGORY_GROUP_SLUGS, ECO_ACTION_GROUPS, type ArticleCardDto, type BusinessCardDto } from '@eco/shared-types';
import { Link } from '@/i18n/navigation';
import { serverApi, safe } from '@/lib/api-server';
import { loadGroupCounts } from '@/lib/directory-data';
import { BusinessCard } from '@/components/business/business-card';
import { CategoryIcon } from '@/components/business/category-icon';
import { CATEGORY_GROUP_ICON, CATEGORY_GROUP_TINT, groupCategories } from '@/components/business/category-groups';
import { ECO_GROUP_COLOR, ECO_GROUP_ICON } from '@/components/business/eco-action-groups';
import { HeroSearch } from '@/components/site/search-bar';
import { SectionHeader } from '@/components/site/section';
import { ArticleCard } from '@/components/site/article-card';
import { EcoMap } from '@/components/map';
import { buttonVariants } from '@/components/ui/button';
import { cn, compactNumber, localized } from '@/lib/utils';

/**
 * Home: search first (hero with popular categories and the directory's numbers), then browsing by
 * group and category, what eco-actions mean, new and featured listings, the map, a band for business
 * owners and the latest guides.
 */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const empty = { items: [] as BusinessCardDto[], meta: { page: 1, pageSize: 0, total: 0, totalPages: 0 } };
  const [categories, featured, recent, articles, stats, calculators, groupCounts] = await Promise.all([
    safe(serverApi.taxonomy.categories(), []),
    safe(serverApi.businesses.search({ featured: true, pageSize: 4, locale }), empty),
    safe(serverApi.businesses.search({ sort: 'newest', pageSize: 4, locale }), empty),
    safe(serverApi.articles.list({ pageSize: 3, locale }), { items: [] as ArticleCardDto[], meta: empty.meta }),
    safe(serverApi.get<{ businesses: number; verified: number; categories: number; provinces: number }>('/stats/public'), null),
    safe(serverApi.calculators.list(locale), []),
    loadGroupCounts(),
  ]);
  const labels = { verified: t('common.verified'), featured: t('common.featured') };
  // Categories with no listings yet stay in the directory but are left off the home page.
  const byCount = [...categories].filter((c) => (c.businessCount ?? 0) > 0).sort((a, b) => (b.businessCount ?? 0) - (a.businessCount ?? 0));
  const popular = byCount.slice(0, 4);
  const groups = groupCategories(categories);
  const businessCalc = calculators.find((c) => c.audience === 'BUSINESS');

  return (
    <>
      {/* Hero: search first, popular categories, the directory in numbers */}
      <section className="relative overflow-hidden bg-brand-900 text-white">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 15% 20%, #3a8c5e 0, transparent 45%), radial-gradient(circle at 85% 70%, #25613e 0, transparent 40%)' }} aria-hidden />
        <Leaf className="pointer-events-none absolute -right-16 -bottom-20 size-[26rem] rotate-12 text-white/[0.04]" aria-hidden />
        <div className="container-page relative grid gap-10 py-14 md:py-20 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-medium text-brand-100 ring-1 ring-white/15">
              <Leaf className="size-4" aria-hidden />{t('home.eyebrow')}
            </p>
            <h1 className="mt-5 max-w-3xl text-3xl leading-tight text-white md:text-5xl md:leading-[1.1]">{t('home.heroTitle')}</h1>
            <p className="mt-4 max-w-2xl text-lg text-brand-100">{t('home.heroText')}</p>
            <div className="mt-8"><HeroSearch /></div>
            {popular.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-brand-100">{t('home.popular')}</span>
                {popular.map((c) => (
                  <Link key={c.id} href={`/categories/${c.slug}`} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-medium text-white no-underline ring-1 ring-white/15 transition hover:bg-white/20">
                    <CategoryIcon icon={c.icon} className="size-4" />{localized(c, locale)}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {stats && (
            <div className="rounded-2xl bg-white/10 p-5 ring-1 ring-white/15 backdrop-blur-sm">
              <dl className="grid grid-cols-3 gap-3 text-center">
                {[
                  [t('home.statBusinesses'), stats.businesses],
                  [t('home.statCategories'), stats.categories],
                  [t('home.statProvinces'), stats.provinces],
                ].map(([label, value]) => (
                  <div key={label as string} className="rounded-xl bg-white/5 px-2 py-4">
                    <dd className="text-3xl font-extrabold tabular-nums text-white">{compactNumber(value as number, locale)}</dd>
                    <dt className="mt-1 text-xs leading-snug text-brand-100">{label}</dt>
                  </div>
                ))}
              </dl>
              {recent.items.length > 0 && (
                <div className="mt-4 hidden sm:block">
                  <p className="mb-2 text-xs font-semibold tracking-wide text-brand-100 uppercase">{t('home.newest')}</p>
                  <ul className="space-y-2">
                    {recent.items.slice(0, 3).map((b) => (
                      <li key={b.id}>
                        <Link href={`/business/${b.slug}`} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 text-ink no-underline transition hover:bg-brand-50">
                          <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg text-white" style={{ background: b.primaryCategory.color }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {b.logoUrl ? <img src={b.logoUrl} alt="" className="size-full bg-white object-contain" /> : <CategoryIcon icon={b.primaryCategory.icon} className="size-4" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{b.name}</span>
                            <span className="block truncate text-xs text-ink-muted">{[localized(b.primaryCategory, locale), localized(b.province, locale)].filter(Boolean).join(' · ')}</span>
                          </span>
                          <ArrowRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Browse: the three directory groups, then every category as a tile */}
      <section className="container-page py-14">
        <SectionHeader title={t('home.exploreCategories')} href="/directory" linkLabel={t('common.viewAll')} />
        <div className="grid gap-4 md:grid-cols-3">
          {groups.map(({ group, items }) => {
            const Icon = CATEGORY_GROUP_ICON[group];
            const total = groupCounts[group];
            return (
              <Link key={group} href={`/directory?group=${CATEGORY_GROUP_SLUGS[group]}`} className="group flex items-center gap-4 rounded-2xl border border-line bg-white p-5 text-ink no-underline shadow-card transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-pop">
                <span className={cn('grid size-12 shrink-0 place-items-center rounded-xl', CATEGORY_GROUP_TINT[group])}><Icon className="size-6" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg leading-snug font-semibold group-hover:text-brand-700">{t(`groups.${group}`)}</span>
                  <span className="block text-sm text-ink-muted">{t(`groups.${group}_desc`)}</span>
                </span>
                <span className="shrink-0 rounded-full bg-sand-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-ink-muted">{total}</span>
              </Link>
            );
          })}
        </div>
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {byCount.map((c) => (
            <li key={c.id}>
              <Link href={`/categories/${c.slug}`} className="group flex h-full flex-col items-center gap-3 rounded-xl border border-line bg-white px-3 py-5 text-center text-ink no-underline transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-card">
                <span className="grid size-12 place-items-center rounded-xl" style={{ background: `${c.color}1f`, color: c.color }}><CategoryIcon icon={c.icon} className="size-6" /></span>
                <span className="text-sm leading-snug font-medium group-hover:text-brand-700">{localized(c, locale)}</span>
                <span className="mt-auto text-xs text-ink-muted tabular-nums">{t('home.places', { n: c.businessCount ?? 0 })}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* What eco-actions are */}
      <section className="border-y border-line bg-sand-50">
        <div className="container-page grid gap-8 py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-center">
          <div>
            <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">{t('home.ecoEyebrow')}</p>
            <h2 className="mt-2 text-2xl leading-tight md:text-3xl">{t('home.ecoTitle')}</h2>
            <p className="mt-3 text-ink-muted">{t('home.ecoText')}</p>
            <Link href="/directory" className={cn(buttonVariants({ variant: 'outline' }), 'mt-6 no-underline')}>{t('home.ecoCta')}<ArrowRight aria-hidden /></Link>
          </div>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5">
            {ECO_ACTION_GROUPS.map((g) => {
              const Icon = ECO_GROUP_ICON[g];
              return (
                <li key={g} className="flex flex-col items-center gap-2 rounded-xl bg-white p-3 text-center ring-1 ring-line">
                  <span className="grid size-11 place-items-center rounded-xl" style={{ background: `${ECO_GROUP_COLOR[g]}1f`, color: ECO_GROUP_COLOR[g] }}><Icon className="size-5" aria-hidden /></span>
                  <span className="text-xs leading-tight font-medium text-ink">{t(`ecoActions.group.${g}`)}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Featured (when any) + recently added */}
      {featured.items.length > 0 && (
        <section className="container-page pt-14">
          <SectionHeader title={t('home.featured')} href="/directory?featured=true" linkLabel={t('common.viewAll')} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{featured.items.map((b) => <BusinessCard key={b.id} b={b} locale={locale} labels={labels} />)}</div>
        </section>
      )}
      {recent.items.length > 0 && (
        <section className="container-page pt-14">
          <SectionHeader title={t('home.recent')} href="/directory?sort=newest" linkLabel={t('common.viewAll')} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Two on phones keeps the page short; all four from tablet width. */}
            {recent.items.map((b, i) => <div key={b.id} className={cn(i >= 2 && 'hidden sm:block')}><BusinessCard b={b} locale={locale} labels={labels} /></div>)}
          </div>
        </section>
      )}

      {/* Map */}
      <section className="container-page py-14">
        <div className="grid gap-6 overflow-hidden rounded-2xl border border-line bg-white shadow-card lg:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)]">
          <div className="flex flex-col justify-center p-6 md:p-10">
            <span className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-700"><MapPinned className="size-6" aria-hidden /></span>
            <p className="mt-4 text-sm font-semibold tracking-wide text-brand-700 uppercase">{t('home.mapEyebrow')}</p>
            <h2 className="mt-1 text-2xl leading-tight md:text-3xl">{t('home.mapPreview')}</h2>
            <p className="mt-3 text-ink-muted">{t('home.mapPreviewText')}</p>
            <Link href="/map" className={cn(buttonVariants({ size: 'lg' }), 'mt-6 self-start no-underline')}>{t('home.openMap')}<ArrowRight aria-hidden /></Link>
          </div>
          <EcoMap locale={locale} className="h-[360px] w-full lg:h-[440px]" scrollWheelZoom={false} />
        </div>
      </section>

      {/* For business owners */}
      <section className="container-page pb-14">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 p-8 text-white md:p-12">
          <Store className="pointer-events-none absolute -right-8 -bottom-10 size-64 text-white/[0.06]" aria-hidden />
          <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-center">
            <div>
              <p className="text-sm font-semibold tracking-wide text-brand-100 uppercase">{t('home.bizEyebrow')}</p>
              <h2 className="mt-2 text-2xl leading-tight text-white md:text-3xl">{t('home.joinTitle')}</h2>
              <p className="mt-3 max-w-xl text-brand-50/90">{t('home.joinText')}</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <Link href="/dashboard/businesses/new" className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-white px-6 font-semibold text-brand-800 no-underline transition hover:bg-brand-50">
                {t('home.joinCta')}<ArrowRight className="size-4" aria-hidden />
              </Link>
              {businessCalc && (
                <Link href="/calculators#for-business" className="inline-flex h-12 items-center justify-center gap-2 rounded-lg px-6 font-medium text-white no-underline ring-1 ring-white/30 transition hover:bg-white/10">
                  <Calculator className="size-4" aria-hidden />{t('home.calcCta')}
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Guides & articles */}
      {articles.items.length > 0 && (
        <section className="container-page pb-6">
          <SectionHeader title={t('home.learnTitle')} href="/learn" linkLabel={t('common.viewAll')} />
          <div className="grid gap-4 md:grid-cols-3">{articles.items.map((a) => <ArticleCard key={a.id} a={a} locale={locale} typeLabel={t(`learn.types.${a.type}`)} />)}</div>
        </section>
      )}
    </>
  );
}
