import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { serverApi, safe } from '@/lib/api-server';
import { DirectoryView, toApiQuery, type SearchParams } from '@/components/business/directory-view';
import { CategoryIcon } from '@/components/business/category-icon';
import { loadFilterData } from '@/lib/directory-data';
import { localized } from '@/lib/utils';

type Params = Promise<{ locale: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  const cats = await safe(serverApi.taxonomy.categories(), []);
  const c = cats.find((x) => x.slug === slug);
  if (!c) return {};
  const name = localized(c, locale);
  return {
    title: `${name} in Cambodia`,
    description: (locale === 'km' ? c.descriptionKm : c.descriptionEn) ?? c.descriptionEn ?? undefined,
    alternates: { canonical: `/${locale}/categories/${slug}`, languages: { en: `/en/categories/${slug}`, km: `/km/categories/${slug}` } },
  };
}

export default async function CategoryPage({ params, searchParams }: { params: Params; searchParams: Promise<SearchParams> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const data = await loadFilterData();
  const category = data.categories.find((c) => c.slug === slug);
  if (!category) notFound();
  const t = await getTranslations('directory');
  const results = await safe(serverApi.businesses.search(toApiQuery(sp, locale, slug)), { items: [], meta: { page: 1, pageSize: 24, total: 0, totalPages: 1 } });
  return (
    <div className="container-page py-10">
      <p className="text-sm text-ink-muted">{t('title')}</p>
      <div className="mt-1 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-md text-white" style={{ background: category.color }}><CategoryIcon icon={category.icon} className="size-6" /></span>
        <h1 className="text-3xl">{localized(category, locale)}</h1>
      </div>
      {category.descriptionEn && <p className="mt-3 mb-8 max-w-2xl text-ink-muted">{(locale === 'km' ? category.descriptionKm : null) ?? category.descriptionEn}</p>}
      <DirectoryView data={data} results={results} sp={sp} locale={locale} fixedCategory={slug} basePath={`/categories/${slug}`} />
    </div>
  );
}
