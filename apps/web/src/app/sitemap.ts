import type { MetadataRoute } from 'next';
import { createApiClient } from '@eco/api-client';
import { SITE_URL } from '@/lib/utils';

export const revalidate = 3600;

const api = createApiClient({ baseUrl: process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1', platform: 'server' });
const LOCALES = ['en', 'km'] as const;

async function all<T>(fetchPage: (page: number) => Promise<{ items: T[]; meta: { totalPages: number } }>, maxPages = 200): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const r = await fetchPage(page).catch(() => null);
    if (!r) break;
    out.push(...r.items);
    if (page >= r.meta.totalPages) break;
  }
  return out;
}

function entry(path: string, lastModified?: string | Date, priority = 0.5): MetadataRoute.Sitemap {
  return LOCALES.map((l) => ({
    url: `${SITE_URL}/${l}${path}`,
    lastModified,
    priority,
    alternates: { languages: Object.fromEntries(LOCALES.map((x) => [x, `${SITE_URL}/${x}${path}`])) },
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [businesses, articles, categories, calculators] = await Promise.all([
    all((page) => api.businesses.search({ page, pageSize: 100, sort: 'updated' })),
    all((page) => api.articles.list({ page, pageSize: 100 })),
    api.taxonomy.categories().catch(() => []),
    api.calculators.list().catch(() => []),
  ]);
  return [
    ...['', '/directory', '/map', '/calculators', '/learn', '/events', '/about', '/contact'].flatMap((p) => entry(p, undefined, p === '' ? 1 : 0.8)),
    ...['food-drink', 'accommodation', 'eco-businesses'].flatMap((g) => entry(`/directory?group=${g}`, undefined, 0.8)),
    ...categories.flatMap((c) => entry(`/categories/${c.slug}`, undefined, 0.7)),
    ...calculators.flatMap((c) => entry(`/calculators/${c.slug}`, undefined, 0.6)),
    ...businesses.flatMap((b) => entry(`/business/${b.slug}`, b.updatedAt, 0.6)),
    ...articles.flatMap((a) => entry(`/learn/${a.slug}`, a.publishedAt ?? undefined, 0.5)),
  ];
}
