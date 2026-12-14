'use client';
import { BookOpen, Building2, User } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import type { CalculatorDto } from '@eco/shared-types';
import { Link } from '@/i18n/navigation';
import { calculatorIcon, calculatorTheme } from '@/components/site/calculator-icons';
import { CalculatorWidget } from '@/components/site/calculator-widget';
import { cn } from '@/lib/utils';

/**
 * Calculators hub: a row of small cards (icon + name) at the top acts as tabs; the chosen calculator opens below.
 * The choice is kept in ?calc=<slug> so it survives a reload and can be linked to.
 */
export function CalculatorTabs({ calcs }: { calcs: CalculatorDto[] }) {
  const t = useTranslations('calc');
  const sp = useSearchParams();
  const initial = calcs.some((c) => c.slug === sp.get('calc')) ? sp.get('calc')! : calcs[0]?.slug;
  const [active, setActive] = React.useState(initial);
  const tabs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const calc = calcs.find((c) => c.slug === active) ?? calcs[0];
  if (!calc) return null;

  const select = (slug: string, focus = false) => {
    setActive(slug);
    const url = new URL(window.location.href);
    url.searchParams.set('calc', slug);
    window.history.replaceState(null, '', url);
    if (focus) tabs.current[calcs.findIndex((c) => c.slug === slug)]?.focus();
  };
  // Arrow keys / Home / End move between tabs (WAI-ARIA tabs pattern, automatic activation).
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const last = calcs.length - 1;
    const to = { ArrowRight: i === last ? 0 : i + 1, ArrowDown: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, ArrowUp: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    select(calcs[to]!.slug, true);
  };
  const ActiveIcon = calculatorIcon(calc.slug);
  const theme = calculatorTheme(calc.slug);
  const business = calc.audience === 'BUSINESS';

  return (
    <div>
      <div
        role="tablist"
        aria-label={t('chooseCalc')}
        className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pt-1 pb-3 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-5"
      >
        {calcs.map((c, i) => {
          const Icon = calculatorIcon(c.slug);
          const th = calculatorTheme(c.slug);
          const on = c.slug === calc.slug;
          return (
            <button
              key={c.slug}
              ref={(el) => { tabs.current[i] = el; }}
              type="button"
              role="tab"
              id={`tab-${c.slug}`}
              aria-selected={on}
              aria-controls="calc-panel"
              tabIndex={on ? 0 : -1}
              onClick={() => select(c.slug)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                'group relative flex w-36 shrink-0 snap-start flex-col items-center gap-2.5 rounded-2xl border bg-white px-3 pt-4 pb-3.5 text-center transition sm:w-auto',
                on ? 'border-brand-600 shadow-pop ring-2 ring-brand-600' : 'border-line hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-card',
              )}
            >
              <span aria-hidden className={cn('relative grid size-14 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br', th.bg)}>
                {/* soft "illustration" circles behind the icon */}
                <span className="absolute -top-3 -right-3 size-9 rounded-full bg-white/35" />
                <span className="absolute -bottom-2 -left-2 size-6 rounded-full bg-white/25" />
                <Icon className={cn('relative size-7', th.fg)} strokeWidth={1.8} />
              </span>
              <span className={cn('line-clamp-2 min-h-[2.5em] text-[13px] leading-tight font-semibold', on ? 'text-brand-800' : 'text-ink group-hover:text-brand-700')}>{c.name}</span>
              <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', c.audience === 'BUSINESS' ? 'bg-amber-50 text-amber-800' : 'bg-sand-100 text-ink-muted')}>
                {c.audience === 'BUSINESS' ? <Building2 className="size-3" aria-hidden /> : <User className="size-3" aria-hidden />}
                {c.audience === 'BUSINESS' ? t('forBusinesses') : t('forIndividuals')}
              </span>
            </button>
          );
        })}
      </div>

      <section id="calc-panel" role="tabpanel" aria-labelledby={`tab-${calc.slug}`} tabIndex={-1} className="mt-5 focus-visible:outline-none">
        <div className="mb-5 flex flex-col gap-4 rounded-2xl border border-line bg-white p-5 shadow-card sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span aria-hidden className={cn('grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br', theme.bg)}>
              <ActiveIcon className={cn('size-6', theme.fg)} />
            </span>
            <div className="min-w-0">
              {business && <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">{t('businessPitch')}</p>}
              <h2 className="text-xl leading-tight font-bold md:text-2xl">{calc.name}</h2>
              <p className="mt-1 max-w-2xl text-sm text-ink-muted">{calc.description}</p>
            </div>
          </div>
          <Link href={`/calculators/${calc.slug}#calc-method`} className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-medium text-ink no-underline hover:border-brand-300 hover:text-brand-700 sm:self-center">
            <BookOpen className="size-4 text-brand-600" aria-hidden />{t('methodLink')}
          </Link>
        </div>
        {/* key: each calculator starts from its own defaults */}
        <CalculatorWidget key={calc.slug} calc={calc} />
      </section>
    </div>
  );
}
