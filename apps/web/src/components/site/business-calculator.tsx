'use client';
import { Info, Leaf, PackageX, PiggyBank, RotateCcw, Share2, type LucideIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { normalizeInputs, type CalculatorDefinition, type ReportLine } from '@eco/calculators';
import type { CalculatorDto } from '@eco/shared-types';
import { Button } from '@/components/ui/button';
import { cn, formatNumber } from '@/lib/utils';
import { InputRow, useShareResult } from './calculator-widget';

/**
 * Calculators with sections (the business calculators carried over from the original website):
 * each section shows its inputs, then the figures worked out from them, like the original layout.
 * The savings, environmental impact and disclaimer stay in view on the right.
 */
export function BusinessCalculator({ calc, def }: { calc: CalculatorDto; def: CalculatorDefinition }) {
  const t = useTranslations('calc');
  const locale = useLocale();
  const sp = useSearchParams();
  const km = locale === 'km';
  const defaults = React.useMemo(() => Object.fromEntries(def.inputs.map((i) => [i.key, i.default])), [def]);
  const [inputs, setInputs] = React.useState<Record<string, number>>(() =>
    normalizeInputs(def, Object.fromEntries(def.inputs.map((i) => [i.key, sp.has(i.key) ? Number(sp.get(i.key)) : i.default]))),
  );
  const clean = React.useMemo(() => normalizeInputs(def, inputs), [def, inputs]);
  const result = React.useMemo(
    () => def.compute(clean, { ...Object.fromEntries(def.coefficients.map((c) => [c.key, c.default])), ...calc.coefficients }),
    [def, clean, calc.coefficients],
  );
  const isDefault = def.inputs.every((i) => clean[i.key] === defaults[i.key]);

  const num = (v: number, d = 0) => formatNumber(v, locale, { minimumFractionDigits: d, maximumFractionDigits: d });
  const usd = (v: number) => `${v < 0 ? '−' : ''}$${num(Math.abs(v), 2)}`;
  const value = (l: ReportLine) => (l.format === 'usd' ? usd(l.value) : num(l.value));
  const lines = result.report ?? [];
  const savings = lines.filter((l) => l.section === 'savings');
  const five = result.projection[result.projection.length - 1];
  const yearly = savings.find((l) => l.perYear)?.value ?? result.moneyUsdPerYear ?? 0;
  const { share, sharing } = useShareResult(calc, clean, t('shareTextBusiness', { money: usd(yearly) }));

  const impact: { icon: LucideIcon; label: string; value: string }[] = [
    { icon: PackageX, label: t('itemsSaved'), value: num(result.itemsAvoidedPerYear) },
    { icon: Leaf, label: t('plasticAvoided'), value: t('kg', { n: num(result.wasteKgPerYear, 1) }) },
    { icon: Leaf, label: t('co2'), value: t('co2kg', { n: num(result.co2eKgPerYear, 1) }) },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)] lg:items-start">
      <form className="min-w-0 space-y-5" onSubmit={(e) => e.preventDefault()}>
        {def.sections!.filter((s) => s.key !== 'savings').map((section, i) => {
          const sectionLines = lines.filter((l) => l.section === section.key);
          const titleId = `calc-sec-${section.key}`;
          return (
            <section key={section.key} aria-labelledby={titleId} className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                <h2 id={titleId} className="text-base font-semibold">{km ? section.titleKm : section.titleEn}</h2>
                {i === 0 && (
                  <Button type="button" variant="ghost" size="sm" disabled={isDefault} onClick={() => setInputs(defaults)} className="text-ink-muted">
                    <RotateCcw aria-hidden />{t('reset')}
                  </Button>
                )}
              </div>
              <div className="divide-y divide-line">
                {def.inputs.filter((x) => x.section === section.key).map((spec) => (
                  <InputRow
                    key={spec.key}
                    spec={spec}
                    locale={locale}
                    value={inputs[spec.key] ?? spec.default}
                    onChange={(v) => setInputs((s) => ({ ...s, [spec.key]: v }))}
                    onCommit={() => setInputs((s) => normalizeInputs(def, s))}
                  />
                ))}
              </div>
              {sectionLines.length > 0 && (
                <dl aria-live="polite" className="divide-y divide-brand-100 border-t border-brand-100 bg-brand-50/60">
                  {sectionLines.map((l) => (
                    <div key={l.key} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                      <dt className="min-w-0 sm:flex-1">
                        <span className="text-sm font-medium text-ink">{km ? l.labelKm : l.labelEn}</span>
                        {(km ? l.noteKm : l.noteEn) && <span className="mt-0.5 block text-xs text-ink-muted">{km ? l.noteKm : l.noteEn}</span>}
                      </dt>
                      <dd className="shrink-0 sm:text-right">
                        <span className={cn('font-semibold tracking-tight text-brand-800 tabular-nums', l.emphasis ? 'text-2xl' : 'text-lg')}>{value(l)}</span>
                        {(l.perYear || l.oneOff) && <span className="ml-1.5 text-xs text-ink-muted">{l.perYear ? t('perYear') : t('oneOff')}</span>}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          );
        })}
      </form>

      <aside className="min-w-0 space-y-4 lg:sticky lg:top-24" aria-live="polite">
        <section aria-labelledby="calc-savings-title" className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 via-brand-700 to-brand-900 p-6 text-white shadow-pop">
          <PiggyBank className="pointer-events-none absolute -right-5 -bottom-6 size-40 -rotate-6 text-white/[0.07]" aria-hidden />
          <div className="relative flex items-start justify-between gap-3">
            <h2 id="calc-savings-title" className="text-sm font-medium tracking-wide text-white/80">
              {km ? def.sections!.find((s) => s.key === 'savings')?.titleKm : def.sections!.find((s) => s.key === 'savings')?.titleEn}
            </h2>
            <Button type="button" size="sm" variant="secondary" loading={sharing} onClick={share} className="bg-white text-brand-800 hover:bg-brand-50">
              {!sharing && <Share2 aria-hidden />}{t('share')}
            </Button>
          </div>
          {savings.map((l) => (
            <div key={l.key} className={cn('relative', l.emphasis ? 'mt-4' : 'mt-4 border-t border-white/15 pt-4')}>
              <p className="text-sm text-white/80">{km ? l.labelKm : l.labelEn}</p>
              <p className={cn('mt-1 font-semibold tracking-tight tabular-nums', l.emphasis ? 'text-4xl' : 'text-2xl')}>
                {usd(l.value)}
                {l.perYear && <span className="ml-1.5 text-sm font-normal text-white/75">{t('perYear')}</span>}
              </p>
              {(km ? l.noteKm : l.noteEn) && <p className="mt-1 text-xs text-white/70">{km ? l.noteKm : l.noteEn}</p>}
            </div>
          ))}
          {five?.moneyUsd != null && (
            <p className="relative mt-4 border-t border-white/15 pt-4 text-sm text-white/85">
              {t('fiveYearSavings')}: <span className="font-semibold text-white tabular-nums">{usd(five.moneyUsd)}</span>
            </p>
          )}
        </section>

        <section aria-labelledby="calc-impact-title" className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <h2 id="calc-impact-title" className="text-sm font-semibold text-ink">{t('impactTitle')}</h2>
          <ul className="mt-3 space-y-3">
            {impact.map((m) => (
              <li key={m.label} className="flex items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700" aria-hidden><m.icon className="size-4" /></span>
                <span className="min-w-0 flex-1 text-sm leading-5 text-ink-muted">{m.label}</span>
                <span className="text-sm font-semibold text-ink tabular-nums">{m.value}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink-muted">{t('coefficientVersion', { v: calc.coefficientVersion })}</p>
        </section>

        <p className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm leading-6 text-amber-900">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{t('businessDisclaimer')}</span>
        </p>
      </aside>
    </div>
  );
}
