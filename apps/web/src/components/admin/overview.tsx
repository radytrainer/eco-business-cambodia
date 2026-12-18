'use client';
import { useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { api } from '@/lib/api-client';
import { Link } from '@/i18n/navigation';
import { BarList, ChartFrame, LineChart, StatTile } from '@/components/charts/charts';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { formatDate, formatNumber } from '@/lib/utils';
import { AdminHeader } from './admin-shell';
import { VisitorsSection } from './visitors';

export function AdminOverview() {
  const locale = useLocale();
  const q = useQuery({ queryKey: ['admin', 'overview'], queryFn: () => api.admin.overview() });
  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError || !q.data) return <Alert tone="danger">{(q.error as Error)?.message ?? 'Failed to load'}</Alert>;
  const d = q.data;
  const n = (v: number) => formatNumber(v, locale);
  const tiles: [string, number, string?, string?][] = [
    ['Published listings', d.totals.published, `${n(d.totals.businesses)} total`],
    ['Verified', d.totals.verified],
    ['Awaiting review', d.totals.pending, undefined, '/admin/businesses?status=SUBMITTED'],
    ['Pending changes', d.totals.pendingChanges, undefined, '/admin/moderation'],
    ['Pending claims', d.totals.pendingClaims, undefined, '/admin/moderation?tab=claims'],
    ['Open reports', d.totals.openReports, undefined, '/admin/moderation?tab=reports'],
    ['Users', d.totals.users],
  ];
  const signups = d.signupsByDay.map((s) => ({ label: s.date.slice(5), value: s.count }));
  return (
    <>
      <AdminHeader title="Overview" description="Platform health at a glance." />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {tiles.map(([label, value, hint, href]) => {
          const tile = <StatTile key={label} label={label} value={n(value)} hint={hint} />;
          return href ? <Link key={label} href={href} className="no-underline">{tile}</Link> : tile;
        })}
      </div>
      <VisitorsSection />
      <h2 className="mt-8 text-lg">Listings and users</h2>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <ChartFrame title="Listings by category" subtitle="Published" table={{ headers: ['Category', 'Listings'], rows: d.byCategory.map((r) => [r.name, String(r.count)]) }}>
          <BarList data={d.byCategory.map((r) => ({ label: r.name, value: r.count }))} format={n} />
        </ChartFrame>
        <ChartFrame title="Listings by province" subtitle="Published, top provinces" table={{ headers: ['Province', 'Listings'], rows: d.byProvince.map((r) => [r.name, String(r.count)]) }}>
          <BarList data={d.byProvince.slice(0, 10).map((r) => ({ label: r.name, value: r.count }))} format={n} />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title="New sign-ups" subtitle="Last 30 days" table={{ headers: ['Date', 'Sign-ups'], rows: d.signupsByDay.map((s) => [s.date, String(s.count)]) }}>
          <LineChart data={signups} ariaLabel="New sign-ups per day, last 30 days" format={n} />
        </ChartFrame>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {([['Recently added', d.recentBusinesses.map((b) => ({ ...b, at: b.createdAt }))], ['Recently updated', d.recentlyUpdated.map((b) => ({ ...b, at: b.updatedAt }))]] as const).map(([title, rows]) => (
          <Card key={title}>
            <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
            <CardBody>
              <ul className="divide-y divide-line">
                {rows.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <Link href={`/admin/businesses?q=${encodeURIComponent(b.slug)}`} className="truncate">{b.name}</Link>
                    <span className="flex shrink-0 items-center gap-2 text-ink-muted"><StatusBadge status={b.status} />{formatDate(b.at, locale)}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        ))}
      </div>
    </>
  );
}
