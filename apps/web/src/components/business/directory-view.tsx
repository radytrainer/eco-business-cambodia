import { getTranslations } from 'next-intl/server';
import { categoryGroupFromSlug, type BusinessCardDto, type PageMeta } from '@eco/shared-types';
import { BusinessCard } from './business-card';
import { DirectoryFilters, type FilterData } from './directory-filters';
import { EcoMap } from '@/components/map';
import { EmptyState } from '@/components/ui/feedback';
import { Pagination } from '@/components/ui/pagination';
import { formatNumber } from '@/lib/utils';

export type SearchParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function toApiQuery(sp: SearchParams, locale: string, fixedCategory?: string) {
  return {
    q: one(sp.q),
    category: fixedCategory ? [fixedCategory] : one(sp.category)?.split(','),
    group: fixedCategory ? undefined : one(sp.group),
    province: one(sp.province),
    district: one(sp.district),
    services: one(sp.services)?.split(','),
    materials: one(sp.materials)?.split(','),
    ecoActions: one(sp.ecoActions)?.split(','),
    verified: one(sp.verified) === 'true' ? true : undefined,
    featured: one(sp.featured) === 'true' ? true : undefined,
    lat: one(sp.lat),
    lng: one(sp.lng),
    radiusKm: one(sp.radiusKm),
    sort: one(sp.sort),
    page: Math.max(1, Number(one(sp.page) ?? 1) || 1),
    pageSize: 24,
    locale,
  };
}

export async function DirectoryView({ data, results, sp, locale, fixedCategory, basePath }: { data: FilterData; results: { items: BusinessCardDto[]; meta: PageMeta }; sp: SearchParams; locale: string; fixedCategory?: string; basePath: string }) {
  const t = await getTranslations();
  const view = one(sp.view) === 'map' ? 'map' : 'list';
  const labels = { verified: t('common.verified'), featured: t('common.featured') };
  const hrefFor = (p: number) => {
    const qs = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(one(v))]])));
    qs.set('page', String(p));
    return `/${locale}${basePath}?${qs.toString()}`;
  };
  const dist = (m?: number | null) => (m == null ? undefined : m < 1000 ? t('common.m', { n: m }) : t('common.km', { n: formatNumber(m / 1000, locale, { maximumFractionDigits: 1 }) }));
  // The map takes category slugs, so a group becomes "all categories in that group".
  const group = fixedCategory ? undefined : categoryGroupFromSlug(one(sp.group));
  const pickedCats = fixedCategory ? [fixedCategory] : one(sp.category)?.split(',');
  const mapCategories = pickedCats?.length ? pickedCats : group ? data.categories.filter((c) => (c.group ?? 'ECO_BUSINESS') === group).map((c) => c.slug) : undefined;
  const lat = Number(one(sp.lat));
  const lng = Number(one(sp.lng));

  return (
    <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
      <aside className="hidden lg:block" aria-label={t('directory.filters')}>
        {/* One scroll area for the whole panel (no nested scroll boxes), capped to the viewport. */}
        <div id="filters-slot" className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-white p-4 shadow-card [scrollbar-gutter:stable]" />
      </aside>
      <div className="min-w-0 space-y-5">
        <DirectoryFilters data={data} fixedCategory={fixedCategory} total={results.meta.total} />
        {view === 'map' ? (
          <EcoMap
            locale={locale}
            className="h-[640px] w-full rounded-2xl border border-line"
            category={mapCategories}
            verified={one(sp.verified) === 'true' ? true : undefined}
            q={one(sp.q)}
            center={Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : undefined}
            zoom={Number.isFinite(lat) ? 13 : undefined}
          />
        ) : results.items.length === 0 ? (
          <EmptyState title={t('directory.noResults')} description={t('directory.noResultsText')} />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {results.items.map((b) => <BusinessCard key={b.id} b={b} locale={locale} labels={{ ...labels, distance: dist(b.distanceMeters) }} />)}
            </div>
            <Pagination page={results.meta.page} totalPages={results.meta.totalPages} hrefFor={hrefFor} labels={{ prev: t('common.prev'), next: t('common.next'), page: (p, n) => t('common.pageOf', { page: p, total: n }) }} />
          </>
        )}
      </div>
    </div>
  );
}
