import { BookOpen, Building2, ChevronLeft, ExternalLink, History, User } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { serverApi, safe } from '@/lib/api-server';
import { CalculatorIconTile } from '@/components/site/calculator-icons';
import { CalculatorWidget } from '@/components/site/calculator-widget';
import { SimpleMarkdown } from '@/components/site/simple-markdown';
import { Link } from '@/i18n/navigation';

type Params = Promise<{ locale: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  const c = await safe(serverApi.calculators.bySlug(slug, locale), null);
  return c ? { title: c.name, description: c.description, alternates: { canonical: `/${locale}/calculators/${slug}` } } : {};
}

export default async function CalculatorPage({ params }: { params: Params }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const calc = await safe(serverApi.calculators.bySlug(slug, locale), null);
  if (!calc) notFound();
  const t = await getTranslations('calc');
  const AudienceIcon = calc.audience === 'BUSINESS' ? Building2 : User;

  return (
    <>
      <header className="border-b border-line bg-gradient-to-b from-brand-50/80 to-white">
        <div className="container-page py-8 sm:py-10">
          <nav aria-label="Breadcrumb">
            <Link href="/calculators" className="inline-flex items-center gap-1 rounded text-sm text-ink-muted no-underline hover:text-brand-700">
              <ChevronLeft className="size-4" aria-hidden />{t('backToAll')}
            </Link>
          </nav>
          <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start">
            <CalculatorIconTile slug={calc.slug} size="lg" />
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap gap-2 text-xs font-medium">
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-brand-800 ring-1 ring-brand-100">
                  <AudienceIcon className="size-3.5" aria-hidden />{calc.audience === 'BUSINESS' ? t('forBusinesses') : t('forIndividuals')}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-ink-muted ring-1 ring-line">
                  <History className="size-3.5" aria-hidden />{t('coefficientVersion', { v: calc.coefficientVersion })}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl">{calc.name}</h1>
              <p className="mt-2 max-w-2xl text-ink-muted">{calc.description}</p>
            </div>
          </div>
        </div>
      </header>

      <div className="container-page py-8 sm:py-10">
        <Suspense>
          <CalculatorWidget calc={calc} />
        </Suspense>

        <section aria-labelledby="calc-method" className="mt-12 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)] lg:items-start">
          <div className="rounded-2xl border border-line bg-white p-6 shadow-card sm:p-8">
            <h2 id="calc-method" className="flex items-center gap-2.5 text-lg">
              <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700" aria-hidden><BookOpen className="size-4" /></span>
              {t('methodology')}
            </h2>
            <div className="mt-5 text-sm leading-7 text-ink"><SimpleMarkdown text={calc.methodology} /></div>
          </div>
          {calc.sources.length > 0 && (
            <aside className="h-fit rounded-2xl border border-line bg-sand-50 p-6">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">{t('sources')}</h3>
              <ol className="mt-4 space-y-3 text-sm">
                {calc.sources.map((s, i) => (
                  <li key={`${s.key}-${i}`} className="flex gap-3">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-white text-[11px] font-semibold text-ink-muted ring-1 ring-line">{i + 1}</span>
                    <span className="leading-5 text-ink">
                      {s.url ? (
                        <a href={s.url} rel="noopener noreferrer" target="_blank" className="inline-flex items-center gap-1 text-brand-700">
                          {s.label}<ExternalLink className="size-3" aria-hidden />
                        </a>
                      ) : s.label}
                      {s.year ? <span className="text-ink-muted"> ({s.year})</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="mt-5 border-t border-line pt-4 text-xs text-ink-muted">{t('coefficientVersion', { v: calc.coefficientVersion })}</p>
            </aside>
          )}
        </section>
      </div>
    </>
  );
}
