import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

/**
 * Unknown addresses under a language (e.g. /en/no-such-page) render the site's own 404 page inside the
 * layout, so they get the header, footer and a page title (the pattern next-intl recommends).
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'common' });
  return { title: t('notFound'), robots: { index: false } };
}

export default function CatchAll() {
  notFound();
}
