import { Leaf, Recycle, Share2, SlidersHorizontal, TrendingUp, Wallet } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { serverApi, safe } from '@/lib/api-server';
import { CalculatorTabs } from '@/components/site/calculator-tabs';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'calc' });
  return { title: t('title'), description: t('intro'), alternates: { canonical: `/${locale}/calculators`, languages: { en: '/en/calculators', km: '/km/calculators' } } };
}

export default async function CalculatorsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('calc');
  const calcs = await safe(serverApi.calculators.list(locale), []);
  // Business calculators come first: they are the main tool for the businesses this site serves.
  const business = calcs.filter((c) => c.audience === 'BUSINESS');
  const personal = calcs.filter((c) => c.audience !== 'BUSINESS');

  const benefits = [
    { icon: Recycle, label: t('waste') },
    { icon: Wallet, label: t('money') },
    { icon: Leaf, label: t('co2') },
  ];
  const steps = [
    { icon: SlidersHorizontal, title: t('how1Title'), text: t('how1') },
    { icon: TrendingUp, title: t('how2Title'), text: t('how2') },
    { icon: Share2, title: t('how3Title'), text: t('how3') },
  ];

  return (
    <div className="pb-16">
      {/* Header */}
      <header className="border-b border-line bg-gradient-to-b from-brand-50/80 to-white">
        <div className="container-page pt-8 pb-8 md:pt-10">
          <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">{t('eyebrow')}</p>
          <h1 className="mt-2 max-w-3xl text-3xl leading-tight font-bold tracking-tight md:text-4xl">{t('title')}</h1>
          <p className="mt-3 max-w-2xl text-lg text-ink-muted">{t('intro')}</p>
          <ul className="mt-6 flex flex-wrap gap-2" aria-label={t('benefitsTitle')}>
            {benefits.map((b) => (
              <li key={b.label} className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-ink ring-1 ring-line">
                <b.icon className="size-4 text-brand-600" aria-hidden />{b.label}
              </li>
            ))}
          </ul>
        </div>
      </header>

      <div className="container-page">
        {/* Every calculator as a small card at the top; the chosen one opens below (business calculators first). */}
        {calcs.length > 0 && (
          <section className="mt-8" aria-label={t('title')}>
            <Suspense>
              <CalculatorTabs calcs={[...business, ...personal]} />
            </Suspense>
          </section>
        )}

        {/* How it works */}
        <section className="mt-16 rounded-2xl border border-line bg-sand-50 p-6 md:p-8" aria-labelledby="how-heading">
          <h2 id="how-heading" className="text-xl font-semibold tracking-tight md:text-2xl">{t('howTitle')}</h2>
          <ol className="mt-5 grid gap-5 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-brand-700 ring-1 ring-line"><Icon className="size-5" aria-hidden /></span>
                <div>
                  <h3 className="font-semibold"><span className="mr-1.5 text-ink-muted tabular-nums">{i + 1}.</span>{title}</h3>
                  <p className="mt-1 text-sm text-ink-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
          {/* The open calculator already shows this note next to its results. */}
          {calcs.length === 0 && <p className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-ink-muted">{t('disclaimer')}</p>}
        </section>
      </div>
    </div>
  );
}
