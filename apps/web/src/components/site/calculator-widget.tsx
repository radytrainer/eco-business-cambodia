'use client';
import { Info, Leaf, PackageX, RotateCcw, Share2, Wallet, type LucideIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { getCalculator, normalizeInputs, type InputSpec } from '@eco/calculators';
import type { CalculatorDto } from '@eco/shared-types';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { ChartFrame, ColumnChart } from '@/components/charts/charts';
import { cn, formatNumber } from '@/lib/utils';
import { BusinessCalculator } from './business-calculator';

/**
 * Runs the shared calculator formulas in the browser for instant feedback, using the
 * coefficient version served by the API (the same numbers the API and mobile app use).
 * Calculators with sections (business calculators from the original website) use their own layout.
 */
export function CalculatorWidget({ calc }: { calc: CalculatorDto }) {
  const def = getCalculator(calc.slug)!;
  return def.sections ? <BusinessCalculator calc={calc} def={def} /> : <StandardCalculator calc={calc} />;
}

/** Shares the calculator's own page with the current inputs, and records an anonymous versioned result. */
export function useShareResult(calc: CalculatorDto, inputs: Record<string, number>, message: string) {
  const t = useTranslations('calc');
  const locale = useLocale();
  const [sharing, setSharing] = React.useState(false);
  const share = async () => {
    setSharing(true);
    // Always share the calculator's own page, also when the widget is embedded on the calculators hub.
    const url = new URL(`/${locale}/calculators/${calc.slug}`, window.location.origin);
    Object.entries(inputs).forEach(([k, v]) => url.searchParams.set(k, String(v)));
    try {
      await api.calculators.compute(calc.slug, inputs, true);
    } catch { /* sharing still works without saving */ }
    const text = `${message} ${url.toString()}`;
    if (navigator.share) await navigator.share({ title: calc.name, text, url: url.toString() }).catch(() => undefined);
    else { await navigator.clipboard.writeText(text); toast.success(t('copied')); }
    setSharing(false);
  };
  return { share, sharing };
}

function StandardCalculator({ calc }: { calc: CalculatorDto }) {
  const t = useTranslations('calc');
  const locale = useLocale();
  const sp = useSearchParams();
  const def = getCalculator(calc.slug)!;
  const defaults = React.useMemo(() => Object.fromEntries(def.inputs.map((i) => [i.key, i.default])), [def]);
  const [inputs, setInputs] = React.useState<Record<string, number>>(() =>
    normalizeInputs(def, Object.fromEntries(def.inputs.map((i) => [i.key, sp.has(i.key) ? Number(sp.get(i.key)) : i.default]))),
  );
  const clean = React.useMemo(() => normalizeInputs(def, inputs), [def, inputs]);
  const result = React.useMemo(
    () => def.compute(clean, { ...Object.fromEntries(def.coefficients.map((c) => [c.key, c.default])), ...calc.coefficients }),
    [def, clean, calc.coefficients],
  );
  const n = (v: number, d = 1) => formatNumber(v, locale, { maximumFractionDigits: d });
  const five = result.projection[result.projection.length - 1];
  const isDefault = def.inputs.every((i) => clean[i.key] === defaults[i.key]);

  const { share, sharing } = useShareResult(calc, clean, t('shareText', { waste: n(result.wasteKgPerYear) }));

  const metrics: { icon: LucideIcon; label: string; value: string; sub?: string }[] = [
    ...(result.itemsAvoidedPerYear > 0 ? [{ icon: PackageX, label: t('itemsAvoided'), value: n(result.itemsAvoidedPerYear, 0) }] : []),
    {
      icon: Wallet,
      label: t('money'),
      value: result.moneyUsdPerYear === null ? t('notApplicable') : t('usd', { n: n(result.moneyUsdPerYear, 0) }),
      sub: five?.moneyUsd != null ? t('overYears', { v: t('usd', { n: n(five.moneyUsd, 0) }) }) : undefined,
    },
    { icon: Leaf, label: t('co2'), value: t('co2kg', { n: n(result.co2eKgPerYear) }), sub: five ? t('overYears', { v: t('co2kg', { n: n(five.co2eKg, 0) }) }) : undefined },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start">
      {/* Inputs */}
      <form
        className="overflow-hidden rounded-2xl border border-line bg-white shadow-card lg:sticky lg:top-24"
        onSubmit={(e) => e.preventDefault()}
        aria-labelledby="calc-inputs-title"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 id="calc-inputs-title" className="text-base font-semibold">{t('yourInputs')}</h2>
            <p className="mt-0.5 text-xs text-ink-muted">{t('inputsHint')}</p>
          </div>
          <Button type="button" variant="ghost" size="sm" disabled={isDefault} onClick={() => setInputs(defaults)} className="text-ink-muted">
            <RotateCcw aria-hidden />{t('reset')}
          </Button>
        </div>
        <div className="divide-y divide-line">
          {def.inputs.map((spec) => (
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
      </form>

      {/* Results */}
      <section aria-live="polite" aria-labelledby="calc-results-title" className="min-w-0 space-y-5">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 via-brand-700 to-brand-900 p-6 text-white shadow-pop sm:p-8">
          <Leaf className="pointer-events-none absolute -right-6 -bottom-8 size-48 rotate-12 text-white/[0.07]" aria-hidden />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <h2 id="calc-results-title" className="text-sm font-medium tracking-wide text-white/80">{t('results')}</h2>
            <Button type="button" size="sm" variant="secondary" loading={sharing} onClick={share} className="bg-white text-brand-800 hover:bg-brand-50">
              {!sharing && <Share2 aria-hidden />}{t('share')}
            </Button>
          </div>
          <p className="relative mt-5 text-sm text-white/80">{t('waste')}</p>
          <p className="relative mt-1 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{t('kg', { n: n(result.wasteKgPerYear) })}</p>
          {five && <p className="relative mt-2 text-sm text-white/80">{t('overYears', { v: t('kg', { n: n(five.wasteKg) }) })}</p>}
        </div>

        <div className={cn('grid gap-4', metrics.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
          {metrics.map((m) => (
            <div key={m.label} className="rounded-2xl border border-line bg-white p-5 shadow-card">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700" aria-hidden><m.icon className="size-4" /></span>
                <p className="text-sm leading-5 text-ink-muted">{m.label}</p>
              </div>
              <p className="mt-3 text-2xl font-semibold tracking-tight text-ink tabular-nums">{m.value}</p>
              {m.sub && <p className="mt-1 text-xs text-ink-muted">{m.sub}</p>}
            </div>
          ))}
        </div>

        <ChartFrame
          className="rounded-2xl shadow-card"
          title={t('projection')}
          subtitle={t('coefficientVersion', { v: calc.coefficientVersion })}
          table={{ headers: ['', t('waste')], rows: result.projection.map((p) => [t('year', { n: p.year }), t('kg', { n: n(p.wasteKg) })]) }}
        >
          <ColumnChart ariaLabel={t('projection')} data={result.projection.map((p) => ({ label: t('year', { n: p.year }), value: p.wasteKg }))} format={(v) => t('kg', { n: n(v) })} />
        </ChartFrame>

        <p className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm leading-6 text-amber-900">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{t('disclaimer')}</span>
        </p>
      </section>
    </div>
  );
}

/** Label, a filled slider and a number field with its unit; min/max shown below. */
export function InputRow({ spec, locale, value, onChange, onCommit }: { spec: InputSpec; locale: string; value: number; onChange: (v: number) => void; onCommit: () => void }) {
  const id = `in-${spec.key}`;
  const label = locale === 'km' ? spec.labelKm : spec.labelEn;
  const unit = locale === 'km' ? spec.unitKm : spec.unitEn;
  const clamped = Math.min(spec.max, Math.max(spec.min, Number.isFinite(value) ? value : spec.min));
  const pct = spec.max > spec.min ? ((clamped - spec.min) / (spec.max - spec.min)) * 100 : 0;
  const fmt = (v: number) => formatNumber(v, locale);
  return (
    <div className="px-5 py-4">
      <label htmlFor={id} className="block text-sm font-medium leading-5 text-ink">{label}</label>
      <div className="mt-3 flex items-start gap-3">
        <div className="min-w-0 flex-1 pt-1.5">
          <input
            type="range"
            min={spec.min}
            max={spec.max}
            step={spec.step}
            value={clamped}
            onChange={(e) => onChange(Number(e.target.value))}
            className="eco-range block w-full"
            style={{ '--pct': `${pct}%` } as React.CSSProperties}
            aria-label={label}
            aria-valuetext={`${fmt(clamped)} ${unit}`}
          />
          <div className="mt-0.5 flex justify-between text-[11px] text-ink-muted tabular-nums" aria-hidden>
            <span>{fmt(spec.min)}</span>
            <span>{fmt(spec.max)}</span>
          </div>
        </div>
        <div className="flex h-9 shrink-0 items-center rounded-lg border border-line bg-white transition focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-200">
          <input
            id={id}
            type="number"
            inputMode="decimal"
            min={spec.min}
            max={spec.max}
            step={spec.step}
            value={Number.isFinite(value) ? value : ''}
            onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
            onBlur={onCommit}
            className="w-16 min-w-0 bg-transparent pl-2.5 text-right text-sm font-semibold text-ink tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <span className="max-w-24 truncate pr-2.5 pl-1.5 text-xs text-ink-muted">{unit}</span>
        </div>
      </div>
    </div>
  );
}
