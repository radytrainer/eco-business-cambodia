import { Leaf, Store } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { categoryGroupFromSlug } from '@eco/shared-types';
import { serverApi, safe } from '@/lib/api-server';
import { DirectoryView, toApiQuery, type SearchParams } from '@/components/business/directory-view';
import { loadFilterData } from '@/lib/directory-data';

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> }): Promise<Metadata> {
  const { locale } = await params;
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: 'directory' });
  const tg = await getTranslations({ locale, namespace: 'groups' });
  const slug = typeof sp.group === 'string' ? sp.group : undefined;
  const group = categoryGroupFromSlug(slug);
  const path = group ? `/directory?group=${slug}` : '/directory';
  return {
    title: group ? tg(group) : t('title'),
    description: group ? tg(`${group}_desc`) : t('intro'),
    alternates: { canonical: `/${locale}${path}`, languages: { en: `/en${path}`, km: `/km${path}` } },
  };
}

export default async function DirectoryPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations('directory');
  const tg = await getTranslations('groups');
  const group = categoryGroupFromSlug(typeof sp.group === 'string' ? sp.group : undefined);
  const [data, results] = await Promise.all([
    loadFilterData(),
    safe(serverApi.businesses.search(toApiQuery(sp, locale)), { items: [], meta: { page: 1, pageSize: 24, total: 0, totalPages: 1 } }),
  ]);
  return (
    <>
      {/* Header band: what this page is and how big the directory is */}
      <section className="relative overflow-hidden bg-brand-900 text-white">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 10% 30%, #3a8c5e 0, transparent 45%), radial-gradient(circle at 90% 60%, #25613e 0, transparent 40%)' }} aria-hidden />
        <Leaf className="pointer-events-none absolute -right-10 -bottom-16 size-72 rotate-12 text-white/[0.05]" aria-hidden />
        <div className="container-page relative flex flex-col gap-4 py-10 md:flex-row md:items-end md:justify-between md:py-12">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold tracking-wide text-brand-100 uppercase">{t('eyebrow')}</p>
            <h1 className="mt-1 text-3xl text-white md:text-4xl">{group ? tg(group) : t('title')}</h1>
            <p className="mt-2 text-brand-100">{group ? tg(`${group}_desc`) : t('intro')}</p>
            <p className="mt-1 text-sm text-brand-100/80">{t('heroHint')}</p>
          </div>
          <p className="inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-white/10 px-4 py-2 text-sm font-semibold ring-1 ring-white/15 md:self-auto">
            <Store className="size-4" aria-hidden />{t('listings', { n: results.meta.total })}
          </p>
        </div>
      </section>
      <div className="container-page py-8">
        <DirectoryView data={data} results={results} sp={sp} locale={locale} basePath="/directory" />
      </div>
    </>
  );
}
