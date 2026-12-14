import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { RegisterForm } from '@/components/forms/auth-forms';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth' });
  return { title: t('registerTitle'), robots: { index: false } };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('auth');
  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-sm rounded-lg border border-line bg-white p-6 shadow-card">
        <h1 className="mb-6 text-2xl">{t('registerTitle')}</h1>
        <Suspense><RegisterForm locale={locale as 'en' | 'km'} /></Suspense>
      </div>
    </div>
  );
}
