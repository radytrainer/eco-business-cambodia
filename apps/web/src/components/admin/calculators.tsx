'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import * as React from 'react';
import { toast } from 'sonner';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { getCalculator } from '@eco/calculators';
import { calculatorCoefficientsSchema, withHttps } from '@eco/validation';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { formatDate } from '@/lib/utils';
import { AdminHeader } from './admin-shell';

interface Source { key: string; label: string; url?: string; year?: number }
/** One source as typed in the form; all blank = no source given. */
interface SourceRow { id: number; key: string; label: string; url: string; year: string }
type RowErrors = Partial<Record<'label' | 'url' | 'year', string>>;

/** Text the seed stores for numbers nobody has sourced yet. */
const isPlaceholder = (s: Source) => /illustrative default, replace with a sourced value$/.test(s.label);
const isBlank = (r: SourceRow) => !r.label.trim() && !r.url.trim() && !r.year.trim();
let nextRow = 0;
const row = (key: string, s?: Source): SourceRow => ({ id: nextRow++, key, label: s?.label ?? '', url: s?.url ?? '', year: s?.year ? String(s.year) : '' });

interface CoefSet { id: string; version: number; values: Record<string, number>; sources: Source[]; isActive: boolean; createdAt: string }
interface AdminCalc { id: string; slug: string; audience: string; nameEn: string; nameKm: string; methodologyEn: string | null; isActive: boolean; coefficientSets: CoefSet[] }

export function AdminCalculators() {
  const q = useQuery({ queryKey: ['admin', 'calculators'], queryFn: () => api.get<AdminCalc[]>('/admin/calculators') });
  return (
    <>
      <AdminHeader title="Calculators" description="Saving new coefficients creates a new version; past results keep the version they were calculated with." />
      <Alert tone="warning" className="mb-6">The default coefficients are illustrative placeholders. Replace them with sourced values (and cite the sources) before launch.</Alert>
      {q.isLoading ? <Skeleton className="h-96" /> : <div className="space-y-6">{q.data?.map((c) => <CalcCard key={c.id} c={c} />)}</div>}
    </>
  );
}

function CalcCard({ c }: { c: AdminCalc }) {
  const locale = useLocale();
  const qc = useQueryClient();
  const def = getCalculator(c.slug);
  const active = c.coefficientSets.find((s) => s.isActive) ?? c.coefficientSets[0];
  const [values, setValues] = React.useState<Record<string, string>>(() => Object.fromEntries((def?.coefficients ?? []).map((k) => [k.key, String(active?.values[k.key] ?? k.default)])));
  const saved = active?.sources ?? [];
  const [rows, setRows] = React.useState<SourceRow[]>(() =>
    (def?.coefficients ?? []).flatMap((k) => {
      const own = saved.filter((s) => s.key === k.key && !isPlaceholder(s));
      return own.length ? own.map((s) => row(k.key, s)) : [row(k.key)];
    }),
  );
  const [rowErrors, setRowErrors] = React.useState<Record<number, RowErrors>>({});
  const setRow = (id: number, patch: Partial<Pick<SourceRow, 'label' | 'url' | 'year'>>) => {
    setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    // A corrected box loses its red message straight away.
    setRowErrors((all) => (all[id] ? { ...all, [id]: { ...all[id], ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) } } : all));
  };
  const removeRow = (r: SourceRow) => setRows((all) => (all.filter((x) => x.key === r.key).length > 1 ? all.filter((x) => x.id !== r.id) : all.map((x) => (x.id === r.id ? row(r.key) : x))));
  const [error, setError] = React.useState<string | null>(null);
  const save = useMutation({
    mutationFn: (b: unknown) => api.send('POST', `/admin/calculators/${c.slug}/coefficients`, b),
    onSuccess: () => { toast.success(`${c.nameEn}: new coefficient version saved`); qc.invalidateQueries({ queryKey: ['admin', 'calculators'] }); },
    onError: (e) => setError((e as Error).message),
  });
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{c.nameEn} <span lang="km" className="font-normal text-ink-muted">· {c.nameKm}</span></CardTitle>
        <span className="flex gap-2"><Badge>{c.audience.toLowerCase()}</Badge>{active && <Badge tone="brand">v{active.version} · {formatDate(active.createdAt, locale)}</Badge>}</span>
      </CardHeader>
      <CardBody>
        <form className="space-y-4" onSubmit={(e) => {
          e.preventDefault();
          const coefficients = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim() === '' ? NaN : Number(v)]));
          if (Object.values(coefficients).some((n) => !Number.isFinite(n) || n < 0)) return setError('Fill in every number. Numbers cannot be negative.');
          const filled = rows.filter((r) => !isBlank(r));
          const typed = filled.map((r) => ({ key: r.key, label: r.label.trim(), ...(r.url.trim() ? { url: withHttps(r.url.trim()) } : {}), ...(r.year.trim() ? { year: Number(r.year) } : {}) }));
          const check = calculatorCoefficientsSchema.shape.sources.safeParse(typed);
          const bad: Record<number, RowErrors> = {};
          filled.forEach((r) => { if (!r.label.trim()) bad[r.id] = { label: 'Enter the name of the source' }; });
          for (const i of check.error?.issues ?? []) {
            const r = filled[Number(i.path[0])];
            const field = i.path[1] as keyof RowErrors;
            if (r) bad[r.id] = { ...bad[r.id], [field]: { label: 'Use 300 characters or fewer', url: 'Enter a web address, e.g. example.org/study', year: 'Enter a year from 1990, e.g. 2024' }[field] };
          }
          setRowErrors(bad);
          if (Object.keys(bad).length) return setError('Please correct the sources marked in red.');
          setError(null);
          // Numbers still without a source keep their "illustrative default" note, so visitors are not misled.
          const known = new Set(def?.coefficients.map((k) => k.key));
          const kept = saved.filter((s) => !known.has(s.key) || (isPlaceholder(s) && !typed.some((x) => x.key === s.key)));
          save.mutate({ coefficients, sources: [...typed, ...kept] });
        }}>
          {error && <Alert tone="danger">{error}</Alert>}
          {def?.coefficients.map((k) => {
            const own = rows.filter((r) => r.key === k.key);
            return (
              <fieldset key={k.key} className="rounded-lg border border-line p-4">
                <legend className="sr-only">{k.labelEn}</legend>
                <Field id={`${c.slug}-${k.key}`} label={k.labelEn} help={`${k.unit} · default ${k.default}`}>
                  <Input type="number" step="any" min={0} className="max-w-xs" value={values[k.key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [k.key]: e.target.value }))} />
                </Field>
                <p className="mt-4 mb-2 flex items-center gap-2 text-sm font-medium">Where does this number come from? {own.every(isBlank) && <Badge tone="warning">Needs a source</Badge>}</p>
                <div className="space-y-3">
                  {own.map((r) => {
                    const id = `${c.slug}-src-${r.id}`;
                    const e = rowErrors[r.id] ?? {};
                    return (
                      <div key={r.id} className="grid items-start gap-3 rounded-md bg-sand-50 p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_6rem_auto]">
                        <Field id={`${id}-label`} label="Source name" error={e.label}><Input value={r.label} placeholder="e.g. UNEP report on plastic bottles" onChange={(ev) => setRow(r.id, { label: ev.target.value })} /></Field>
                        <Field id={`${id}-url`} label="Link (optional)" error={e.url}><Input inputMode="url" value={r.url} placeholder="example.org/study" onChange={(ev) => setRow(r.id, { url: ev.target.value })} /></Field>
                        <Field id={`${id}-year`} label="Year" error={e.year}><Input inputMode="numeric" value={r.year} placeholder="2024" onChange={(ev) => setRow(r.id, { year: ev.target.value })} /></Field>
                        {!isBlank(r) && (
                          <div className="flex gap-1 sm:mt-7">
                            {/^https?:\/\//.test(r.url) && <a href={r.url} target="_blank" rel="noopener noreferrer" aria-label="Open link" title="Open link" className="grid size-9 place-items-center text-ink-muted"><ExternalLink className="size-4" /></a>}
                            <Button type="button" size="sm" variant="ghost" className="text-danger" aria-label="Remove source" onClick={() => removeRow(r)}><Trash2 /></Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {own.every((r) => !isBlank(r)) && <Button type="button" size="sm" variant="ghost" className="mt-2" onClick={() => setRows((all) => [...all, row(k.key)])}><Plus />Add another source</Button>}
              </fieldset>
            );
          })}
          <Button type="submit" loading={save.isPending}>Save as new version</Button>
        </form>
        {c.coefficientSets.length > 1 && (
          <details className="mt-4 text-sm"><summary className="cursor-pointer text-ink-muted">Version history ({c.coefficientSets.length})</summary>
            <ul className="mt-2 space-y-1">{c.coefficientSets.map((s) => <li key={s.id}><span className="font-medium">v{s.version}</span> · {formatDate(s.createdAt, locale)} {s.isActive && <Badge tone="success">active</Badge>} <span className="text-xs text-ink-muted">{(def?.coefficients ?? []).filter((k) => s.values[k.key] !== undefined).map((k) => `${k.labelEn}: ${s.values[k.key]}`).join(' · ')}</span></li>)}</ul>
          </details>
        )}
      </CardBody>
    </Card>
  );
}
