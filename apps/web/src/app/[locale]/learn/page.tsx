import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, ArrowUpRight, LayoutGrid, Search, X } from 'lucide-react';
import { ARTICLE_TYPES, type ArticleCardDto, type ArticleType } from '@eco/shared-types';
import { Link } from '@/i18n/navigation';
import { serverApi, safe } from '@/lib/api-server';
import { ArticleCard } from '@/components/site/article-card';
import { LEARN_SECTIONS } from '@/components/site/learn-sections';
import { EmptyState } from '@/components/ui/feedback';
import { Pagination } from '@/components/ui/pagination';
import { cn, formatDate, localized } from '@/lib/utils';
import { videoThumbnail } from '@/lib/video';

type SP = { type?: string; page?: string; q?: string; category?: string };
const PAGE_SIZE = 12;
const emptyPage = { items: [] as ArticleCardDto[], meta: { page: 1, pageSize: PAGE_SIZE, total: 0, totalPages: 1 } };

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }): Promise<Metadata> {
  const { locale } = await params;
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: 'learn' });
  const type = ARTICLE_TYPES.find((x) => x === sp.type);
  const path = type ? `/learn?type=${type}` : '/learn';
  return {
    title: type ? t(`plural.${type}`) : t('title'),
    description: type ? t(`intros.${type}`) : t('intro'),
    alternates: { canonical: `/${locale}${path}`, languages: { en: `/en${path}`, km: `/km${path}` } },
    // Search and filtered pages are not separate documents for search engines.
    robots: sp.q || sp.category || (sp.page && sp.page !== '1') ? { index: false, follow: true } : undefined,
  };
}

/** Environmental Info: the old site's articles, videos, infographics, DIY projects and eco-organisations. */
export default async function LearnPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations();
  const type = ARTICLE_TYPES.find((x) => x === sp.type);
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const q = sp.q?.trim() || undefined;
  const category = sp.category || undefined;
  const isLanding = !type && !q && !category && page === 1;

  const list = (extra: Record<string, unknown>) => safe(serverApi.articles.list({ locale, ...extra }), emptyPage);
  // Totals per type respect the current search and topic, so the tabs tell you where the matches are.
  const [categories, totals, results, latest, videos, infographics] = await Promise.all([
    safe(serverApi.articles.categories(), []),
    Promise.all(ARTICLE_TYPES.map(async (ty) => [ty, (await list({ type: ty, q, category, pageSize: 1 })).meta.total] as const)),
    isLanding ? Promise.resolve(emptyPage) : list({ type, q, category, page, pageSize: PAGE_SIZE }),
    isLanding ? list({ type: 'ARTICLE', pageSize: 5 }) : Promise.resolve(emptyPage),
    isLanding ? list({ type: 'VIDEO', pageSize: 3 }) : Promise.resolve(emptyPage),
    isLanding ? list({ type: 'INFOGRAPHIC', pageSize: 4 }) : Promise.resolve(emptyPage),
  ]);
  const totalOf = Object.fromEntries(totals) as Record<ArticleType, number>;
  const allTotal = totals.reduce((n, [, c]) => n + c, 0);
  const tabTypes = [...LEARN_SECTIONS.map((s) => s.type), ...ARTICLE_TYPES.filter((x) => !LEARN_SECTIONS.some((s) => s.type === x))].filter((ty) => totalOf[ty] > 0 || ty === type);
  const topics = categories.filter((c) => !['diy-home', 'eco-organisations'].includes(c.slug));
  const activeTopic = topics.find((c) => c.slug === category);
  const showTopics = topics.length > 0 && (!type || type === 'ARTICLE' || type === 'VIDEO' || type === 'INFOGRAPHIC');

  const href = (patch: Partial<SP>) => {
    const next: SP = { type, q, category, ...patch };
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
    return `/learn${qs.size ? `?${qs}` : ''}`;
  };
  const tab = (active: boolean) =>
    cn('inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-2 text-sm no-underline transition', active ? 'border-brand-600 bg-brand-600 text-white shadow-card' : 'border-line bg-white text-ink hover:border-brand-300 hover:bg-brand-50');
  const count = (active: boolean) => cn('rounded-full px-1.5 text-xs tabular-nums', active ? 'bg-brand-900/40 text-white' : 'bg-sand-100 text-ink-muted');

  const [featured, ...moreArticles] = latest.items;

  return (
    <div className="pb-16">
      {/* Header with search */}
      <section className="border-b border-line bg-gradient-to-b from-brand-50/80 to-white">
        <div className="container-page pt-10 pb-8 md:pt-14">
          <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">{t('nav.environmentalInfo')}</p>
          <h1 className="mt-2 max-w-3xl text-3xl leading-tight font-bold tracking-tight md:text-5xl">{type ? t(`learn.plural.${type}`) : t('learn.heroTitle')}</h1>
          <p className="mt-3 max-w-2xl text-lg text-ink-muted">{type ? t(`learn.intros.${type}`) : t('learn.intro')}</p>

          <form role="search" action={`/${locale}/learn`} className="mt-7 flex max-w-2xl gap-2">
            {type && <input type="hidden" name="type" value={type} />}
            {category && <input type="hidden" name="category" value={category} />}
            <label htmlFor="learn-q" className="sr-only">{t('common.search')}</label>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-muted" aria-hidden />
              <input
                id="learn-q"
                name="q"
                type="search"
                defaultValue={q}
                placeholder={type ? t('learn.searchIn', { section: t(`learn.plural.${type}`) }) : t('learn.searchPlaceholder')}
                className="h-12 w-full rounded-xl border border-line bg-white pr-4 pl-12 text-base shadow-card outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
              />
            </div>
            <button type="submit" className="h-12 rounded-xl bg-brand-600 px-5 font-medium text-white transition hover:bg-brand-700 focus-visible:ring-4 focus-visible:ring-brand-500/30 focus-visible:outline-none">{t('common.search')}</button>
          </form>
        </div>

        {/* Type tabs */}
        <div className="container-page pb-4">
          <nav aria-label={t('learn.sections')} className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
            <ul className="flex min-w-max gap-2">
              <li>
                <Link href={href({ type: undefined, page: undefined })} aria-current={!type ? 'page' : undefined} className={tab(!type)}>
                  <LayoutGrid className="size-4" aria-hidden />{t('learn.allTypes')}<span className={count(!type)}>{allTotal}</span>
                </Link>
              </li>
              {tabTypes.map((ty) => {
                const Icon = LEARN_SECTIONS.find((s) => s.type === ty)?.icon;
                const on = type === ty;
                return (
                  <li key={ty}>
                    <Link href={href({ type: ty, page: undefined })} aria-current={on ? 'page' : undefined} className={tab(on)}>
                      {Icon && <Icon className="size-4" aria-hidden />}{t(`learn.plural.${ty}`)}<span className={count(on)}>{totalOf[ty]}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </section>

      <div className="container-page">
        {/* Topics */}
        {showTopics && (
          <div className="mt-6 flex items-center gap-3">
            <span className="shrink-0 text-xs font-semibold tracking-wide text-ink-muted uppercase">{t('learn.topics')}</span>
            <div className="-mr-4 overflow-x-auto pr-4 [scrollbar-width:none] md:mr-0 md:pr-0">
              <ul className="flex min-w-max gap-1.5 md:min-w-0 md:flex-wrap">
                <li><Link href={href({ category: undefined, page: undefined })} className={cn('inline-block rounded-md px-2.5 py-1 text-sm no-underline', !category ? 'bg-brand-100 font-medium text-brand-800' : 'text-ink-muted hover:bg-sand-100 hover:text-ink')}>{t('learn.allTopics')}</Link></li>
                {topics.map((c) => (
                  <li key={c.slug}>
                    <Link href={href({ category: c.slug, page: undefined })} className={cn('inline-block whitespace-nowrap rounded-md px-2.5 py-1 text-sm no-underline', category === c.slug ? 'bg-brand-100 font-medium text-brand-800' : 'text-ink-muted hover:bg-sand-100 hover:text-ink')}>{localized(c, locale)}</Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {isLanding ? (
          <>
            {/* Featured + latest articles */}
            {featured && (
              <section className="mt-10" aria-labelledby="latest-heading">
                <SectionTitle id="latest-heading" title={t('learn.latest')} href="/learn?type=ARTICLE" link={t('learn.viewAllIn', { section: t('learn.plural.ARTICLE') })} />
                <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                  <FeaturedCard a={featured} locale={locale} typeLabel={t(`learn.types.${featured.type}`)} readLabel={t('learn.readMore')} />
                  <ul className="flex flex-col justify-between divide-y divide-line rounded-xl border border-line bg-white">
                    {moreArticles.map((a) => (
                      <li key={a.id} className="group relative flex gap-4 p-4">
                        {a.coverUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={a.coverUrl} alt="" className="size-20 shrink-0 rounded-lg object-cover" loading="lazy" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs text-ink-muted">{[a.categoryName, a.publishedAt && formatDate(a.publishedAt, locale)].filter(Boolean).join(' · ')}</p>
                          <h3 className="mt-1 line-clamp-2 text-base leading-snug font-semibold">
                            <Link href={`/learn/${a.slug}`} className="text-ink no-underline after:absolute after:inset-0 group-hover:text-brand-700">{a.title}</Link>
                          </h3>
                          {a.sourceName && <p className="mt-1 text-xs text-ink-muted">{a.sourceName}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}

            {/* Sections */}
            <section className="mt-14" aria-labelledby="sections-heading">
              <SectionTitle id="sections-heading" title={t('learn.browseSections')} />
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {LEARN_SECTIONS.map(({ type: ty, icon: Icon, tint }) => (
                  <li key={ty}>
                    <Link href={`/learn?type=${ty}`} className="group flex h-full flex-col rounded-xl border border-line bg-white p-5 text-ink no-underline transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-pop">
                      <span className={cn('grid size-11 place-items-center rounded-lg', tint)}><Icon className="size-5" aria-hidden /></span>
                      <span className="mt-4 font-semibold">{t(`learn.plural.${ty}`)}</span>
                      <span className="mt-1 flex-1 text-sm text-ink-muted">{t(`learn.menu.${ty}`)}</span>
                      <span className="mt-4 flex items-center justify-between text-sm">
                        <span className="text-ink-muted">{t('learn.itemCount', { count: totalOf[ty] ?? 0 })}</span>
                        <ArrowRight className="size-4 text-brand-700 transition group-hover:translate-x-0.5" aria-hidden />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            {videos.items.length > 0 && (
              <section className="mt-14" aria-labelledby="videos-heading">
                <SectionTitle id="videos-heading" title={t('learn.plural.VIDEO')} href="/learn?type=VIDEO" link={t('learn.viewAllIn', { section: t('learn.plural.VIDEO') })} />
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{videos.items.map((a) => <ArticleCard key={a.id} a={a} locale={locale} typeLabel={t('learn.types.VIDEO')} />)}</div>
              </section>
            )}

            {infographics.items.length > 0 && (
              <section className="mt-14" aria-labelledby="info-heading">
                <SectionTitle id="info-heading" title={t('learn.plural.INFOGRAPHIC')} href="/learn?type=INFOGRAPHIC" link={t('learn.viewAllIn', { section: t('learn.plural.INFOGRAPHIC') })} />
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{infographics.items.map((a) => <ArticleCard key={a.id} a={a} locale={locale} typeLabel={t('learn.types.INFOGRAPHIC')} />)}</div>
              </section>
            )}
          </>
        ) : (
          <section className="mt-8" aria-labelledby="results-heading">
            <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 id="results-heading" className="text-base font-normal text-ink-muted" aria-live="polite">
                {q ? t('learn.resultsFor', { count: results.meta.total, q }) : t('common.results', { count: results.meta.total })}
                {activeTopic && <> · <span className="font-medium text-ink">{localized(activeTopic, locale)}</span></>}
              </h2>
              {(q || category) && (
                <Link href={href({ q: undefined, category: undefined, page: undefined })} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-0.5 text-sm text-ink-muted no-underline hover:border-brand-300 hover:text-brand-800">
                  <X className="size-3.5" aria-hidden />{t('learn.clearFilters')}
                </Link>
              )}
            </div>
            {results.items.length === 0 ? (
              <EmptyState
                title={t('learn.noResults')}
                description={q || category ? t('learn.noResultsHint') : undefined}
                action={q || category ? <Link href={href({ q: undefined, category: undefined, page: undefined })} className="font-medium text-brand-700">{t('learn.clearFilters')}</Link> : undefined}
              />
            ) : (
              <div className={cn('grid gap-4 sm:grid-cols-2', type === 'INFOGRAPHIC' ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
                {results.items.map((a) => <ArticleCard key={a.id} a={a} locale={locale} typeLabel={t(`learn.types.${a.type}`)} />)}
              </div>
            )}
            <Pagination page={results.meta.page} totalPages={results.meta.totalPages} hrefFor={(p) => `/${locale}${href({ page: String(p) })}`} labels={{ prev: t('common.prev'), next: t('common.next'), page: (p, n) => t('common.pageOf', { page: p, total: n }) }} />
          </section>
        )}
      </div>
    </div>
  );
}

function SectionTitle({ id, title, href, link }: { id: string; title: string; href?: string; link?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <h2 id={id} className="text-2xl font-semibold tracking-tight">{title}</h2>
      {href && link && (
        <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand-700 no-underline hover:underline">
          {link}<ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}

/** Large lead story for the landing view. */
function FeaturedCard({ a, locale, typeLabel, readLabel }: { a: ArticleCardDto; locale: string; typeLabel: string; readLabel: string }) {
  const image = a.coverUrl ?? videoThumbnail(a.mediaUrl);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-white shadow-card transition hover:shadow-pop">
      <div className="aspect-[16/9] overflow-hidden bg-brand-50">
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]" />
        )}
      </div>
      <div className="flex flex-1 flex-col p-5 md:p-6">
        <p className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <span className="rounded-full bg-brand-100 px-2 py-0.5 font-semibold text-brand-800">{typeLabel}</span>
          {a.categoryName && <span className="font-medium">{a.categoryName}</span>}
          {a.publishedAt && <span>· {formatDate(a.publishedAt, locale)}</span>}
        </p>
        <h3 className="mt-3 text-xl leading-snug font-bold tracking-tight md:text-2xl">
          <Link href={`/learn/${a.slug}`} className="text-ink no-underline after:absolute after:inset-0 group-hover:text-brand-700">{a.title}</Link>
        </h3>
        {a.excerpt && <p className="mt-2 line-clamp-3 text-ink-muted">{a.excerpt}</p>}
        <p className="mt-auto flex items-center justify-between pt-4 text-sm">
          <span className="text-ink-muted">{a.sourceName}</span>
          <span className="inline-flex items-center gap-1 font-medium text-brand-700">{readLabel}<ArrowUpRight className="size-4" aria-hidden /></span>
        </p>
      </div>
    </article>
  );
}
