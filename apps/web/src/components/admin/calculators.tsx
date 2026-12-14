'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import * as React from 'react';
import { toast } from 'sonner';
import { getCalculator } from '@eco/calculators';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/form';
import { formatDate } from '@/lib/utils';
import { AdminHeader } from './admin-shell';

interface CoefSet { id: string; version: number; values: Record<string, number>; sources: { key: string; label: string; url?: string; year?: number }[]; isActive: boolean; createdAt: string }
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
  const [sources, setSources] = React.useState(() => JSON.stringify(active?.sources ?? [], null, 2));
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
          let parsedSources: unknown;
          try { parsedSources = JSON.parse(sources || '[]'); } catch { return setError('Sources must be valid JSON'); }
          const coefficients = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Number(v)]));
          if (Object.values(coefficients).some((n) => !Number.isFinite(n) || n < 0)) return setError('Coefficients must be non-negative numbers');
          setError(null);
          save.mutate({ coefficients, sources: parsedSources });
        }}>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {def?.coefficients.map((k) => (
              <Field key={k.key} id={`${c.slug}-${k.key}`} label={k.labelEn} help={`${k.unit} · default ${k.default}`}>
                <Input type="number" step="any" min={0} value={values[k.key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [k.key]: e.target.value }))} />
              </Field>
            ))}
          </div>
          <Field id={`${c.slug}-sources`} label="Sources (JSON)" help='[{"key":"bottleWeight","label":"Study name","url":"https://…","year":2024}]'>
            <Textarea rows={4} className="font-mono text-xs" value={sources} onChange={(e) => setSources(e.target.value)} />
          </Field>
          <Button type="submit" loading={save.isPending}>Save as new version</Button>
        </form>
        {c.coefficientSets.length > 1 && (
          <details className="mt-4 text-sm"><summary className="cursor-pointer text-ink-muted">Version history ({c.coefficientSets.length})</summary>
            <ul className="mt-2 space-y-1">{c.coefficientSets.map((s) => <li key={s.id}><span className="font-medium">v{s.version}</span> · {formatDate(s.createdAt, locale)} {s.isActive && <Badge tone="success">active</Badge>} <code className="text-xs text-ink-muted">{JSON.stringify(s.values)}</code></li>)}</ul>
          </details>
        )}
      </CardBody>
    </Card>
  );
}
