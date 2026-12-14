'use client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Copy, ExternalLink, Eye, Mail, Pencil, RotateCcw, UserCheck, XCircle } from 'lucide-react';
import { useLocale } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { REPORT_STATUSES, type BusinessCardDto } from '@eco/shared-types';
import { api } from '@/lib/api-client';
import { Link } from '@/i18n/navigation';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card, CardBody } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Select } from '@/components/ui/form';
import { cn, formatDate } from '@/lib/utils';
import { AdminHeader, ListPager, usePagedList } from './admin-shell';
import { RejectDialog } from './businesses';
import { RowMenu, type RowAction } from './row-menu';

type Person = { id?: string; name?: string; email?: string | null };
interface ChangeRow { id: string; createdAt: string; payload: Record<string, unknown>; submittedBy: Person; business: BusinessCardDto }
interface ClaimRow { id: string; evidence: string; createdAt: string; user: Person; business: BusinessCardDto }
interface ReportRow { id: string; type: string; message: string; status: string; createdAt: string; resolutionNote: string | null; reporter: Person; business: BusinessCardDto }

const TABS = [['changes', 'Change requests'], ['claims', 'Ownership claims'], ['reports', 'Reports']] as const;
type Tab = (typeof TABS)[number][0];

export function AdminModeration() {
  const sp = useSearchParams();
  const [tab, setTab] = React.useState<Tab>((TABS.find(([k]) => k === sp.get('tab'))?.[0]) ?? 'changes');
  return (
    <>
      <AdminHeader title="Moderation" description="Approve owner edits, ownership claims and visitor reports." />
      <div role="tablist" className="mb-6 inline-flex gap-1 rounded-lg bg-sand-100 p-1">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('rounded-md px-3 py-1.5 text-sm', tab === k ? 'bg-white font-medium shadow-card' : 'text-ink-muted hover:text-ink')}>{label}</button>
        ))}
      </div>
      {tab === 'changes' && <Changes />}
      {tab === 'claims' && <Claims />}
      {tab === 'reports' && <Reports />}
    </>
  );
}

function useDecision(kind: 'change-requests' | 'claims') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: 'APPROVE' | 'REJECT'; note?: string }) => api.send('POST', `/admin/${kind}/${id}/decision`, { decision, note }),
    onSuccess: (_d, v) => { toast.success(v.decision === 'APPROVE' ? 'Approved' : 'Rejected'); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
}

function BizLink({ b }: { b: BusinessCardDto }) {
  return <div className="flex items-center gap-2">{b.status === 'PUBLISHED' ? <Link href={`/business/${b.slug}`} className="font-medium">{b.name}</Link> : <span className="font-medium">{b.name}</span>}<StatusBadge status={b.status} /></div>;
}

const copy = (text: string) => { void navigator.clipboard.writeText(text).then(() => toast.success('Email copied')); };

/** Actions shared by every moderation card: open the listing, edit it, contact the person. */
function commonActions(b: BusinessCardDto, person: Person | undefined, who: string): RowAction[] {
  const email = person?.email ?? null;
  return [
    { kind: 'separator' },
    { kind: 'link', label: 'View public page', icon: ExternalLink, href: `/en/business/${b.slug}`, external: true, hidden: b.status !== 'PUBLISHED' },
    { kind: 'link', label: 'Open listing editor', icon: Pencil, href: `/dashboard/businesses/${b.id}` },
    { kind: 'link', label: `Email ${who}`, icon: Mail, href: `mailto:${email}`, external: true, hidden: !email },
    { kind: 'item', label: `Copy ${who} email`, icon: Copy, onSelect: () => copy(email!), hidden: !email },
  ];
}

/** Card with the item on the left and its ⋯ menu on the top right. */
function ModCard({ children, menu }: { children: React.ReactNode; menu: React.ReactNode }) {
  return <Card><CardBody className="grid grid-cols-[1fr_auto] items-start gap-4">{<div className="min-w-0">{children}</div>}{menu}</CardBody></Card>;
}

/** Compact, human-readable preview of the proposed change payload. */
function PayloadPreview({ payload }: { payload: Record<string, unknown> }) {
  const tr = (payload.translations as { locale: string; name: string; description?: string | null; address?: string | null }[] | undefined) ?? [];
  const simple = ['phone', 'email', 'website', 'facebook', 'telegram', 'latitude', 'longitude'].filter((k) => payload[k] != null);
  return (
    <div className="space-y-2 text-sm">
      {tr.map((t) => (
        <div key={t.locale}><Badge>{t.locale}</Badge> <span className="font-medium">{t.name}</span>{t.address && <span className="text-ink-muted"> · {t.address}</span>}
          {t.description && <p className="mt-1 line-clamp-3 text-ink-muted">{t.description}</p>}</div>
      ))}
      {simple.length > 0 && <dl className="grid grid-cols-[100px_1fr] gap-x-3 text-xs">{simple.map((k) => <React.Fragment key={k}><dt className="text-ink-muted">{k}</dt><dd className="truncate">{String(payload[k])}</dd></React.Fragment>)}</dl>}
      <details><summary className="cursor-pointer text-xs text-ink-muted">Raw payload</summary><pre className="mt-2 max-h-64 overflow-auto rounded bg-sand-50 p-2 text-xs">{JSON.stringify(payload, null, 2)}</pre></details>
    </div>
  );
}

function Changes() {
  const locale = useLocale();
  const list = usePagedList<ChangeRow>('changes', '/admin/change-requests');
  const decide = useDecision('change-requests');
  const [rejecting, setRejecting] = React.useState<ChangeRow | null>(null);
  if (list.isLoading) return <Skeleton className="h-64" />;
  if (!list.data?.items.length) return <EmptyState title="No pending change requests" />;
  return (
    <>
      <div className="space-y-4">
        {list.data.items.map((c) => (
          <ModCard key={c.id} menu={
            <RowMenu label={`Actions for change request on ${c.business.name}`} title={c.business.name} attention actions={[
              { kind: 'item', label: 'Approve & publish changes', icon: CheckCircle2, tone: 'primary', onSelect: () => { if (window.confirm(`Apply these changes to “${c.business.name}”?`)) decide.mutate({ id: c.id, decision: 'APPROVE' }); } },
              { kind: 'item', label: 'Reject…', icon: XCircle, tone: 'danger', onSelect: () => setRejecting(c) },
              ...commonActions(c.business, c.submittedBy, 'submitter'),
            ]} />}>
            <BizLink b={c.business} />
            <p className="mb-3 text-xs text-ink-muted">Submitted by {c.submittedBy.name} ({c.submittedBy.email}) · {formatDate(c.createdAt, locale, { dateStyle: 'medium', timeStyle: 'short' })}</p>
            <PayloadPreview payload={c.payload} />
          </ModCard>
        ))}
      </div>
      <ListPager meta={list.data.meta} onPage={list.setPage} />
      <RejectDialog title="Reject change request" target={rejecting ? { name: rejecting.business.name } : null} onClose={() => setRejecting(null)} pending={decide.isPending}
        onReject={(note) => rejecting && decide.mutate({ id: rejecting.id, decision: 'REJECT', note }, { onSuccess: () => setRejecting(null) })} />
    </>
  );
}

function Claims() {
  const locale = useLocale();
  const list = usePagedList<ClaimRow>('claims', '/admin/claims');
  const decide = useDecision('claims');
  const [rejecting, setRejecting] = React.useState<ClaimRow | null>(null);
  if (list.isLoading) return <Skeleton className="h-64" />;
  if (!list.data?.items.length) return <EmptyState title="No pending ownership claims" />;
  return (
    <>
      <div className="space-y-4">
        {list.data.items.map((c) => (
          <ModCard key={c.id} menu={
            <RowMenu label={`Actions for claim on ${c.business.name}`} title={c.business.name} attention actions={[
              { kind: 'item', label: 'Approve & transfer ownership…', icon: UserCheck, tone: 'primary', onSelect: () => { if (window.confirm(`Transfer “${c.business.name}” to ${c.user.email}?`)) decide.mutate({ id: c.id, decision: 'APPROVE' }); } },
              { kind: 'item', label: 'Reject…', icon: XCircle, tone: 'danger', onSelect: () => setRejecting(c) },
              ...commonActions(c.business, c.user, 'claimant'),
            ]} />}>
            <BizLink b={c.business} />
            <p className="text-xs text-ink-muted">Claimed by {c.user.name} ({c.user.email}) · {formatDate(c.createdAt, locale)}</p>
            <blockquote className="mt-3 border-l-4 border-brand-200 pl-3 text-sm whitespace-pre-line">{c.evidence}</blockquote>
            <p className="mt-2 text-xs text-ink-muted">Verify the claimant independently (phone the listed number, check documents) before approving. Approval transfers ownership.</p>
          </ModCard>
        ))}
      </div>
      <ListPager meta={list.data.meta} onPage={list.setPage} />
      <RejectDialog title="Reject claim" target={rejecting ? { name: rejecting.business.name } : null} onClose={() => setRejecting(null)} pending={decide.isPending}
        onReject={(note) => rejecting && decide.mutate({ id: rejecting.id, decision: 'REJECT', note }, { onSuccess: () => setRejecting(null) })} />
    </>
  );
}

const open = (r: ReportRow) => r.status === 'OPEN' || r.status === 'IN_REVIEW';

function Reports() {
  const locale = useLocale();
  const qc = useQueryClient();
  const [status, setStatus] = React.useState('OPEN');
  const list = usePagedList<ReportRow>('reports', '/admin/reports', { status: status || undefined });
  const update = useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: string; note?: string }) => api.send('PATCH', `/admin/reports/${id}`, { status, resolutionNote: note }),
    onSuccess: () => { toast.success('Report updated'); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <>
      <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="mb-4 w-auto">
        <option value="">All</option>{REPORT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
      </Select>
      {list.isLoading ? <Skeleton className="h-64" /> : !list.data?.items.length ? <EmptyState title="No reports" /> : (
        <div className="space-y-4">
          {list.data.items.map((r) => (
            <ModCard key={r.id} menu={
              <RowMenu label={`Actions for report on ${r.business.name}`} title={r.business.name} attention={r.status === 'OPEN'} actions={[
                { kind: 'item', label: 'Start review', icon: Eye, onSelect: () => update.mutate({ id: r.id, status: 'IN_REVIEW' }), hidden: r.status !== 'OPEN' },
                { kind: 'item', label: 'Mark resolved…', icon: CheckCircle2, tone: 'primary', onSelect: () => { const note = window.prompt('Resolution note (optional)'); if (note !== null) update.mutate({ id: r.id, status: 'RESOLVED', note: note || undefined }); }, hidden: !open(r) },
                { kind: 'item', label: 'Dismiss', icon: XCircle, tone: 'danger', onSelect: () => update.mutate({ id: r.id, status: 'DISMISSED' }), hidden: !open(r) },
                { kind: 'item', label: 'Reopen', icon: RotateCcw, onSelect: () => update.mutate({ id: r.id, status: 'OPEN' }), hidden: open(r) },
                ...commonActions(r.business, r.reporter, 'reporter'),
              ]} />}>
                <BizLink b={r.business} />
                <p className="text-xs text-ink-muted"><Badge tone="warning">{r.type.replace(/_/g, ' ').toLowerCase()}</Badge> · {r.reporter.name ?? r.reporter.email ?? 'Anonymous'} · {formatDate(r.createdAt, locale)} · <span className="font-medium">{r.status}</span></p>
                <p className="mt-3 text-sm whitespace-pre-line">{r.message}</p>
                {r.resolutionNote && <p className="mt-2 text-xs text-ink-muted">Note: {r.resolutionNote}</p>}
            </ModCard>
          ))}
        </div>
      )}
      <ListPager meta={list.data?.meta} onPage={list.setPage} />
    </>
  );
}
