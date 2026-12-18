'use client';
import { useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { BarList, ChartFrame, LineChart, StatTile } from '@/components/charts/charts';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { api } from '@/lib/api-client';
import { cn, formatNumber } from '@/lib/utils';

const PLATFORM: Record<string, string> = { web: 'Website', Android: 'Android app', iOS: 'iPhone app' };

/** Visitor numbers from Google Analytics (cached by the API for 5 minutes). */
export function VisitorsSection() {
  const locale = useLocale();
  const n = (v: number) => formatNumber(v, locale);
  const q = useQuery({ queryKey: ['admin', 'visitors'], queryFn: () => api.admin.visitors() });
  const d = q.data;
  const platforms = d?.status === 'ok' ? d.byPlatform.map((p) => ({ label: PLATFORM[p.platform] ?? p.platform, value: p.count })) : [];
  return (
    <section aria-labelledby="visitors-title" className="mt-8">
      <h2 id="visitors-title" className="text-lg">Visitors</h2>
      <p className="mb-4 text-sm text-ink-muted">From Google Analytics. Updated every 5 minutes.</p>
      {q.isLoading ? <Skeleton className="h-64" />
        : d?.status === 'not_configured' ? <Alert tone="info">Google Analytics is not connected yet. The setup steps are in docs/deployment/google-analytics.md.</Alert>
        : d?.status !== 'ok' ? <Alert tone="warning">Visitor numbers could not be loaded from Google Analytics. The API log shows the reason.</Alert>
        : (
          <>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <StatTile label="Active now" value={n(d.activeNow)} hint="Last 30 minutes" />
              <StatTile label="Today" value={n(d.today)} />
              <StatTile label="Last 7 days" value={n(d.last7Days)} />
              <StatTile label="Last 30 days" value={n(d.last30Days)} />
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <ChartFrame className={cn(platforms.length > 1 ? 'lg:col-span-2' : 'lg:col-span-3')} title="Visitors per day" subtitle="Last 30 days" table={{ headers: ['Date', 'Visitors'], rows: d.byDay.map((r) => [r.date, n(r.count)]) }}>
                <LineChart data={d.byDay.map((r) => ({ label: r.date.slice(5), value: r.count }))} ariaLabel="Visitors per day, last 30 days" format={n} />
              </ChartFrame>
              {platforms.length > 1 && (
                <ChartFrame title="Website and app" subtitle="Visitors, last 30 days" table={{ headers: ['Platform', 'Visitors'], rows: platforms.map((p) => [p.label, n(p.value)]) }}>
                  <BarList data={platforms} format={n} />
                </ChartFrame>
              )}
            </div>
          </>
        )}
    </section>
  );
}
