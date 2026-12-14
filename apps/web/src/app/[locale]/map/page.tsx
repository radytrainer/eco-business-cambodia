import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MapExplorer } from '@/components/map/map-explorer';
import { serverApi, safe } from '@/lib/api-server';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'map' });
  return { title: t('title'), alternates: { canonical: `/${locale}/map` } };
}

export default async function MapPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const categories = await safe(serverApi.taxonomy.categories(), []);
  // Full-bleed: the map fills the screen below the site header (no footer gap above the fold).
  return <MapExplorer categories={categories} locale={locale} />;
}
