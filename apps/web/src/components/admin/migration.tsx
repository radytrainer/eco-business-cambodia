'use client';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Download, XCircle } from 'lucide-react';
import { useLocale } from 'next-intl';
import * as React from 'react';
import { toast } from 'sonner';
import { StatTile } from '@/components/charts/charts';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, EmptyState, Skeleton } from '@/components/ui/feedback';
import { Select } from '@/components/ui/form';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api-client';
import { formatDate } from '@/lib/utils';
import { AdminHeader, downloadProtected, ListPager, SearchInput, usePagedList } from './admin-shell';
import { NeedsPinPanel } from './needs-pin';

const PERMISSION_STATUSES = ['OWNED', 'TRANSFERRED', 'LICENSED', 'PERMISSION_NEEDED', 'UNKNOWN'] as const;
type Permission = (typeof PERMISSION_STATUSES)[number];

interface MigrationRow {
  id: string;
  sourceSystem: string;
  sourceTable: string;
  sourceId: string;
  entityType: string;
  entityId: string | null;
  permissionStatus: Permission;
  license: string | null;
  originalAuthor: string | null;
  notes: string | null;
  migratedAt: string;
  entity: { slug: string; name: string; status: string; deleted: boolean } | null;
  migratedBy: { name: string; email: string } | null;
}
interface Issue { migrationRecordId: string; sourceSystem: string; sourceId: string; entityId: string | null; severity: 'error' | 'warning'; code: string; message: string }
interface VerifyReport { checked: number; errors: number; warnings: number; bySource: { sourceSystem: string; records: number; permission: Partial<Record<Permission, number>> }[]; issues: Issue[] }

const permTone = (p: Permission) => (p === 'OWNED' || p === 'TRANSFERRED' || p === 'LICENSED' ? 'success' : p === 'PERMISSION_NEEDED' ? 'danger' : 'warning');

export function AdminMigration() {
  const locale = useLocale();
  const [sourceSystem, setSourceSystem] = React.useState('');
  const [permissionStatus, setPermissionStatus] = React.useState('');
  const [q, setQ] = React.useState('');
  const [exporting, setExporting] = React.useState(false);
  const verify = useQuery({
    queryKey: ['admin', 'migration-verify', sourceSystem],
    queryFn: () => api.get<VerifyReport>('/admin/migration-records/verify', { sourceSystem: sourceSystem || undefined }),
  });
  const list = usePagedList<MigrationRow>('migration', '/admin/migration-records', { sourceSystem: sourceSystem || undefined, permissionStatus: permissionStatus || undefined, q: q || undefined }, 25);
  const sources = verify.data?.bySource.map((s) => s.sourceSystem) ?? [];

  async function exportLog() {
    setExporting(true);
    try {
      await downloadProtected('/admin/export/migration?format=csv', `migration-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <AdminHeader
        title="Content migration"
        description="Every record imported from the legacy system, with its rights status, licence and original author. Review this before launch and keep the export with the signed migration summary."
        actions={<Button variant="outline" size="sm" loading={exporting} onClick={exportLog}><Download />Export log (CSV)</Button>}
      />

      <NeedsPinPanel />

      {verify.isLoading ? <Skeleton className="h-28" /> : verify.isError || !verify.data ? (
        <Alert tone="danger">{(verify.error as Error)?.message ?? 'Could not run the verification'}</Alert>
      ) : (
        <section aria-labelledby="verify-h" className="mb-8 space-y-4">
          <h2 id="verify-h" className="sr-only">Verification</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile label="Records checked" value={String(verify.data.checked)} />
            <StatTile label="Errors" value={String(verify.data.errors)} hint="Must be fixed before launch" />
            <StatTile label="Warnings" value={String(verify.data.warnings)} hint="Review and accept or fix" />
          </div>
          {verify.data.checked === 0 ? (
            <Alert tone="info">Nothing has been imported yet. Run <code>import:legacy</code> (see docs/database/legacy-import.md).</Alert>
          ) : verify.data.issues.length === 0 ? (
            <Alert tone="success">All migrated records passed verification.</Alert>
          ) : (
            <Card>
              <CardHeader><CardTitle>Issues found</CardTitle></CardHeader>
              <CardBody className="p-0">
                <Table>
                  <THead><TR><TH>Severity</TH><TH>Record</TH><TH>Check</TH><TH>Detail</TH></TR></THead>
                  <TBody>
                    {verify.data.issues.slice(0, 200).map((i) => (
                      <TR key={i.migrationRecordId + i.code}>
                        <TD>{i.severity === 'error'
                          ? <Badge tone="danger"><XCircle aria-hidden />Error</Badge>
                          : <Badge tone="warning"><AlertTriangle aria-hidden />Warning</Badge>}</TD>
                        <TD className="text-xs"><code>{i.sourceSystem}/{i.sourceId}</code></TD>
                        <TD className="text-xs">{i.code}</TD>
                        <TD className="text-sm">{i.message}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </CardBody>
            </Card>
          )}
          {verify.data.bySource.length > 0 && (
            <div className="flex flex-wrap gap-3 text-sm">
              {verify.data.bySource.map((s) => (
                <span key={s.sourceSystem} className="rounded-md border border-line bg-white px-3 py-2">
                  <strong>{s.sourceSystem}</strong>: {s.records} records ·{' '}
                  {Object.entries(s.permission).map(([k, v]) => `${k.toLowerCase().replace('_', ' ')} ${v}`).join(', ')}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="mb-4 flex flex-wrap gap-3">
        <Select aria-label="Source system" value={sourceSystem} onChange={(e) => setSourceSystem(e.target.value)} className="max-w-48">
          <option value="">All sources</option>
          {sources.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select aria-label="Permission status" value={permissionStatus} onChange={(e) => setPermissionStatus(e.target.value)} className="max-w-56">
          <option value="">All permission statuses</option>
          {PERMISSION_STATUSES.map((p) => <option key={p} value={p}>{p}</option>)}
        </Select>
        <SearchInput value={q} onChange={setQ} placeholder="Source id or original author" />
      </div>

      {list.isLoading ? <Skeleton className="h-64" /> : !list.data?.items.length ? <EmptyState title="No migration records" /> : (
        <Table>
          <THead><TR><TH>Source</TH><TH>Imported as</TH><TH>Rights</TH><TH>Original author</TH><TH>Migrated</TH></TR></THead>
          <TBody>
            {list.data.items.map((r) => (
              <TR key={r.id}>
                <TD className="text-xs"><strong>{r.sourceSystem}</strong>/{r.sourceTable}<br /><code className="text-ink-muted">{r.sourceId}</code></TD>
                <TD className="text-sm">
                  {r.entity ? (
                    <span className="flex flex-col gap-1">
                      {r.entity.status === 'PUBLISHED' && !r.entity.deleted ? <Link href={`/businesses/${r.entity.slug}`}>{r.entity.name}</Link> : <span>{r.entity.name}</span>}
                      <span>{r.entity.deleted ? <Badge tone="danger">deleted</Badge> : <StatusBadge status={r.entity.status} />}</span>
                    </span>
                  ) : <span className="text-ink-muted">{r.entityType} (missing)</span>}
                </TD>
                <TD className="text-sm">
                  <Badge tone={permTone(r.permissionStatus)}>{permTone(r.permissionStatus) === 'success' && <CheckCircle2 aria-hidden />}{r.permissionStatus}</Badge>
                  {r.license && <p className="mt-1 text-xs text-ink-muted">{r.license}</p>}
                </TD>
                <TD className="text-sm">{r.originalAuthor ?? <span className="text-ink-muted">—</span>}</TD>
                <TD className="text-xs whitespace-nowrap text-ink-muted">
                  {formatDate(r.migratedAt, locale, { dateStyle: 'medium' })}
                  {r.migratedBy && <><br /><span title={r.migratedBy.email}>{r.migratedBy.name}</span></>}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      <ListPager meta={list.data?.meta} onPage={list.setPage} />
    </>
  );
}
