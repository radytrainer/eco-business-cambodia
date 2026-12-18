import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowUpRight, CalendarDays, ChevronRight, Clock, Download, ExternalLink, Globe, Languages } from 'lucide-react';
import type { ArticleDetailDto } from '@eco/shared-types';
import { serverApi, safe } from '@/lib/api-server';
import { Link } from '@/i18n/navigation';
import { Alert } from '@/components/ui/feedback';
import { ArticleCard } from '@/components/site/article-card';
import { ArticleShare } from '@/components/site/article-share';
import { LEARN_SECTIONS } from '@/components/site/learn-sections';
import { cn, formatDate, SITE_URL } from '@/lib/utils';
import { videoEmbed, videoThumbnail } from '@/lib/video';
import { hostOf, isPublicLicence, prepareArticle } from '@/lib/article-content';

type Params = Promise<{ locale: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  const a = await safe(serverApi.articles.bySlug(slug, locale), null);
  if (!a) return {};
  const image = a.coverUrl ?? videoThumbnail(a.mediaUrl) ?? undefined;
  return {
    title: a.seoTitle ?? a.title,
    description: a.seoDescription ?? a.excerpt ?? undefined,
    alternates: { canonical: `/${locale}/learn/${slug}`, languages: Object.fromEntries(a.availableLocales.map((l) => [l, `/${l}/learn/${slug}`])) },
    openGraph: { type: 'article', title: a.title, description: a.excerpt ?? undefined, publishedTime: a.publishedAt ?? undefined, images: image ? [image] : undefined },
    twitter: { card: image ? 'summary_large_image' : 'summary', title: a.title, description: a.excerpt ?? undefined, images: image ? [image] : undefined },
  };
}

function structuredData(a: ArticleDetailDto, locale: string, slug: string, embed: ReturnType<typeof videoEmbed>) {
  const url = `${SITE_URL}/${locale}/learn/${slug}`;
  const publisher = { '@type': 'Organization', name: 'Eco Business Cambodia', url: SITE_URL };
  if (embed) return { '@context': 'https://schema.org', '@type': 'VideoObject', name: a.title, description: a.excerpt ?? a.title, uploadDate: a.publishedAt, thumbnailUrl: a.coverUrl ?? videoThumbnail(a.mediaUrl) ?? undefined, embedUrl: embed.src, contentUrl: a.mediaUrl, publisher };
  return {
    '@context': 'https://schema.org',
    '@type': a.type === 'INFOGRAPHIC' ? 'ImageObject' : a.type === 'NEWS' ? 'NewsArticle' : 'Article',
    headline: a.title,
    description: a.excerpt ?? undefined,
    image: a.coverUrl ?? undefined,
    datePublished: a.publishedAt,
    inLanguage: locale,
    author: a.authorName ? { '@type': 'Person', name: a.authorName } : a.sourceName ? { '@type': 'Organization', name: a.sourceName } : publisher,
    publisher,
    isBasedOn: a.sourceUrl ?? undefined,
    mainEntityOfPage: url,
  };
}

export default async function ArticlePage({ params }: { params: Params }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const a = await safe(serverApi.articles.bySlug(slug, locale), null);
  if (!a) notFound();
  const t = await getTranslations();

  const embed = a.type === 'VIDEO' ? videoEmbed(a.mediaUrl) : null;
  const isLinked = a.type === 'ARTICLE' || a.type === 'NEWS' || a.type === 'RESOURCE';
  const sourceHost = hostOf(a.sourceUrl);
  const hasSourceCard = !!a.sourceUrl && a.type !== 'VIDEO';
  const content = prepareArticle(a.body, a.excerpt, hasSourceCard);
  const section = LEARN_SECTIONS.find((s) => s.type === a.type);
  const SectionIcon = section?.icon;
  const related = (
    await safe(serverApi.articles.list({ type: a.type, category: a.categorySlug ?? undefined, pageSize: 4, locale }), { items: [], meta: { page: 1, pageSize: 4, total: 0, totalPages: 1 } })
  ).items.filter((x) => x.id !== a.id).slice(0, 3);
  const wideMedia = a.type === 'VIDEO' || a.type === 'INFOGRAPHIC';
  const sourceLabel = a.sourceName ?? sourceHost;
  const ctaLabel = a.type === 'RESOURCE' ? t('learn.visitWebsite') : t('learn.readOriginal');

  return (
    <article className="pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData(a, locale, slug, embed)).replace(/</g, '\\u003c') }} />

      {/* Header */}
      <header className="border-b border-line bg-gradient-to-b from-brand-50/70 to-white">
        <div className="container-page max-w-5xl pt-8 pb-8 md:pt-10">
          <nav aria-label={t('learn.breadcrumb')} className="flex flex-wrap items-center gap-1 text-sm text-ink-muted">
            <Link href="/learn" className="text-ink-muted no-underline hover:text-brand-700">{t('nav.environmentalInfo')}</Link>
            <ChevronRight className="size-3.5" aria-hidden />
            <Link href={`/learn?type=${a.type}`} className="text-ink-muted no-underline hover:text-brand-700">{t(`learn.plural.${a.type}`)}</Link>
          </nav>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', section?.tint ?? 'bg-brand-100 text-brand-800')}>
              {SectionIcon && <SectionIcon className="size-3.5" aria-hidden />}{t(`learn.types.${a.type}`)}
            </span>
            {a.categoryName && a.categorySlug && (
              <Link href={`/learn?type=${a.type}&category=${a.categorySlug}`} className="rounded-full border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink-muted no-underline hover:border-brand-300 hover:text-brand-800">
                {a.categoryName}
              </Link>
            )}
          </div>

          <h1 className="mt-4 max-w-4xl text-3xl leading-tight font-bold tracking-tight text-balance md:text-[2.75rem]">{a.title}</h1>
          {content.showExcerpt && !wideMedia && a.excerpt && <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink-muted md:text-xl">{a.excerpt}</p>}

          <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-muted">
              {a.publishedAt && (
                <div className="flex items-center gap-1.5"><dt className="sr-only">{t('learn.published')}</dt><CalendarDays className="size-4" aria-hidden /><dd><time dateTime={a.publishedAt}>{formatDate(a.publishedAt, locale, { dateStyle: 'long' })}</time></dd></div>
              )}
              {sourceLabel && (
                <div className="flex items-center gap-1.5"><dt className="sr-only">{t('learn.source')}</dt><Globe className="size-4" aria-hidden /><dd>{sourceLabel}</dd></div>
              )}
              {a.language && (
                <div className="flex items-center gap-1.5"><dt className="sr-only">{t('learn.language')}</dt><Languages className="size-4" aria-hidden /><dd>{a.language}</dd></div>
              )}
              {!isLinked && !wideMedia && !content.isEmpty && (
                <div className="flex items-center gap-1.5"><dt className="sr-only">{t('learn.readingTime')}</dt><Clock className="size-4" aria-hidden /><dd>{t('learn.minRead', { n: content.readingMinutes })}</dd></div>
              )}
              {a.authorName && <div><dt className="sr-only">{t('learn.author')}</dt><dd>{t('learn.by', { name: a.authorName })}</dd></div>}
            </dl>
            <ArticleShare title={a.title} />
          </div>
        </div>
      </header>

      <div className="container-page max-w-5xl">
        {!a.availableLocales.includes(locale as 'en' | 'km') && <Alert className="mt-8">{t('learn.noTranslation')}</Alert>}

        {/* Media */}
        {a.type === 'VIDEO' && embed ? (
          <div className="mt-8 aspect-video overflow-hidden rounded-xl bg-ink shadow-card">
            <iframe src={embed.src} title={a.title} className="h-full w-full" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          </div>
        ) : a.type === 'INFOGRAPHIC' && a.coverUrl ? (
          <figure className="mt-8">
            <a href={a.coverUrl} target="_blank" rel="noopener" className="block overflow-hidden rounded-xl border border-line bg-sand-50 p-2 md:p-4" title={t('learn.openFull')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.coverUrl} alt={a.title} className="mx-auto max-h-[85vh] w-auto rounded-md" />
            </a>
            <figcaption className="mt-3 flex flex-wrap items-center gap-4 text-sm">
              <a href={a.coverUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 font-medium text-brand-700 no-underline hover:underline"><ExternalLink className="size-4" aria-hidden />{t('learn.openFull')}</a>
              <a href={a.coverUrl} download className="inline-flex items-center gap-1.5 font-medium text-brand-700 no-underline hover:underline"><Download className="size-4" aria-hidden />{t('learn.download')}</a>
            </figcaption>
          </figure>
        ) : a.coverUrl ? (
          <figure className="mt-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.coverUrl} alt="" className="aspect-[16/9] w-full rounded-xl border border-line object-cover shadow-card" />
            {sourceLabel && <figcaption className="mt-2 text-xs text-ink-muted">{t('learn.imageVia', { source: sourceLabel })}</figcaption>}
          </figure>
        ) : null}

        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
          {/* Body */}
          <div className="min-w-0">
            {!content.isEmpty && (
              // Body HTML is sanitised by the API on write (allow-listed tags/attributes only).
              <div
                className="max-w-[68ch] space-y-5 text-[1.0625rem] leading-8 text-ink [&_a]:font-medium [&_a]:text-brand-700 [&_a]:underline-offset-2 [&_a:hover]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-brand-200 [&_blockquote]:pl-4 [&_blockquote]:text-ink-muted [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:font-semibold [&_h3]:mt-8 [&_h3]:text-xl [&_h3]:font-semibold [&_img]:rounded-lg [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_.article-table]:overflow-x-auto [&_table]:w-full [&_table]:border-collapse [&_table]:text-base [&_table]:leading-6 [&_td]:min-w-28 [&_td]:border [&_td]:border-line [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:min-w-28 [&_th]:border [&_th]:border-line [&_th]:bg-brand-50 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:align-top [&_th]:font-semibold [&_ul]:list-disc [&_ul]:pl-6"
                dangerouslySetInnerHTML={{ __html: content.body }}
              />
            )}

            {/* Source call-to-action for linked content */}
            {hasSourceCard && (
              <a
                href={a.sourceUrl!}
                target="_blank"
                rel="noopener noreferrer"
                className="group mt-8 flex max-w-[68ch] items-center gap-4 rounded-xl border border-brand-200 bg-brand-50 p-4 text-ink no-underline transition hover:border-brand-400 hover:bg-brand-100 md:p-5"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-white text-brand-700 shadow-card"><Globe className="size-5" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{ctaLabel}</span>
                  <span className="block truncate text-sm text-ink-muted">{t('learn.onSite', { site: sourceHost ?? sourceLabel ?? '' })}</span>
                </span>
                <ArrowUpRight className="size-5 shrink-0 text-brand-700 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
              </a>
            )}
            {a.type === 'VIDEO' && a.mediaUrl && (
              <a href={a.mediaUrl} target="_blank" rel="noopener noreferrer" className="mt-8 inline-flex items-center gap-1.5 font-medium text-brand-700 no-underline hover:underline">
                {t('learn.watchOn', { site: embed?.provider === 'youtube' ? 'YouTube' : embed?.provider === 'vimeo' ? 'Vimeo' : embed?.provider === 'facebook' ? 'Facebook' : (sourceLabel ?? 'source') })}<ExternalLink className="size-4" aria-hidden />
              </a>
            )}

            {content.topics.length > 0 && (
              <div className="mt-10 max-w-[68ch] border-t border-line pt-6">
                <h2 className="mb-3 text-sm font-semibold text-ink">{t('learn.topics')}</h2>
                <ul className="flex flex-wrap gap-2">
                  {content.topics.map((topic) => (
                    <li key={topic}>
                      <Link href={`/learn?q=${encodeURIComponent(topic)}`} className="inline-block rounded-full bg-sand-100 px-3 py-1 text-sm text-ink-muted no-underline transition hover:bg-brand-100 hover:text-brand-800">{topic}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
            {(sourceLabel || isPublicLicence(a.license) || a.sourceAuthor) && (
              <div className="rounded-xl border border-line bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">{t('learn.aboutSource')}</h2>
                <dl className="mt-3 space-y-2.5 text-sm">
                  {sourceLabel && (
                    <div>
                      <dt className="text-xs text-ink-muted">{t('learn.source')}</dt>
                      <dd className="font-medium">{a.sourceUrl ? <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-brand-700 no-underline hover:underline">{sourceLabel}</a> : sourceLabel}</dd>
                    </div>
                  )}
                  {a.sourceAuthor && <div><dt className="text-xs text-ink-muted">{t('learn.originalAuthor')}</dt><dd className="font-medium">{a.sourceAuthor}</dd></div>}
                  {isPublicLicence(a.license) && <div><dt className="text-xs text-ink-muted">{t('learn.license')}</dt><dd className="font-medium">{a.license}</dd></div>}
                </dl>
                {isLinked && a.sourceUrl && <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-ink-muted">{t('learn.summaryNote')}</p>}
                {(a.type === 'VIDEO' || a.type === 'INFOGRAPHIC') && <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-ink-muted">{t('learn.creditNote')}</p>}
              </div>
            )}
            <div className="rounded-xl border border-line bg-sand-50 p-5">
              <h2 className="text-sm font-semibold text-ink">{t('learn.shareTitle')}</h2>
              <p className="mt-1 text-xs text-ink-muted">{t('learn.shareHint')}</p>
              <ArticleShare title={a.title} className="mt-3" />
            </div>
          </aside>
        </div>

        {/* Related */}
        {related.length > 0 && (
          <section className="mt-16 border-t border-line pt-10" aria-labelledby="related-heading">
            <div className="mb-5 flex items-end justify-between gap-4">
              <h2 id="related-heading" className="text-2xl font-semibold">{t('learn.related')}</h2>
              <Link href={`/learn?type=${a.type}${a.categorySlug ? `&category=${a.categorySlug}` : ''}`} className="shrink-0 text-sm font-medium text-brand-700 no-underline hover:underline">{t('common.viewAll')}</Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((r) => <ArticleCard key={r.id} a={r} locale={locale} typeLabel={t(`learn.types.${r.type}`)} />)}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}
