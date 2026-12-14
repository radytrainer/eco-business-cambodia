'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCopy, Copy, Reply, RotateCcw, Trash2 } from 'lucide-react';
import { useLocale } from 'next-intl';
import * as React from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/form';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { api } from '@/lib/api-client';
import { cn, formatDate } from '@/lib/utils';
import { AdminHeader, ListPager, usePagedList } from './admin-shell';
import { RowMenu } from './row-menu';

interface AuditRow { id: string; action: string; entityType: string; entityId: string | null; before: unknown; after: unknown; ip: string | null; createdAt: string; actor: { name: string; email: string } | null }
interface MessageRow { id: string; name: string; email: string; topic?: string; message: string; handled: boolean; createdAt: string }

/** Labels for the contact form's "What is it about?" choice (CONTACT_TOPICS). */
const TOPIC_LABEL: Record<string, string> = { general: 'General question', listing: 'Business listing', correction: 'Correction', event: 'Event', partnership: 'Partnership', press: 'Press & media' };

export function AdminAudit() {
  const locale = useLocale();
  const [entityType, setEntityType] = React.useState('');
  const [action, setAction] = React.useState('');
  const list = usePagedList<AuditRow>('audit', '/admin/audit-logs', { entityType: entityType || undefined, action: action || undefined }, 50);
  return (
    <>
      <AdminHeader title="Audit log" description="Append-only record of every sensitive action. Entries cannot be edited or deleted." />
      <div className="mb-4 flex flex-wrap gap-3">
        <Input placeholder="Entity type (e.g. business)" aria-label="Entity type" value={entityType} onChange={(e) => setEntityType(e.target.value)} className="max-w-56" />
        <Input placeholder="Action (e.g. business.review)" aria-label="Action" value={action} onChange={(e) => setAction(e.target.value)} className="max-w-56" />
      </div>
      {list.isLoading ? <Skeleton className="h-96" /> : !list.data?.items.length ? <EmptyState title="No audit entries" /> : (
        <Table>
          <THead><TR><TH>When</TH><TH>Actor</TH><TH>Action</TH><TH>Entity</TH><TH>Details</TH></TR></THead>
          <TBody>
            {list.data.items.map((r) => (
              <TR key={r.id}>
                <TD className="text-xs whitespace-nowrap text-ink-muted">{formatDate(r.createdAt, locale, { dateStyle: 'short', timeStyle: 'medium' })}</TD>
                <TD className="text-sm">{r.actor ? <span title={r.actor.email}>{r.actor.name}</span> : <span className="text-ink-muted">system</span>}</TD>
                <TD><Badge>{r.action}</Badge></TD>
                <TD className="text-xs">{r.entityType}<br /><code className="text-ink-muted">{r.entityId}</code></TD>
                <TD className="max-w-md">
                  {(r.before != null || r.after != null) && (
                    <details><summary className="cursor-pointer text-xs text-ink-muted">Show diff</summary>
                      <div className="mt-1 grid gap-2 text-xs md:grid-cols-2">
                        {r.before != null && <pre className="max-h-48 overflow-auto rounded bg-red-50 p-2">{JSON.stringify(r.before, null, 1)}</pre>}
                        {r.after != null && <pre className="max-h-48 overflow-auto rounded bg-emerald-50 p-2">{JSON.stringify(r.after, null, 1)}</pre>}
                      </div>
                    </details>
                  )}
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

type MsgFilter = 'open' | 'handled' | 'all';
const MSG_TABS: { key: MsgFilter; label: string }[] = [{ key: 'open', label: 'Open' }, { key: 'handled', label: 'Handled' }, { key: 'all', label: 'All' }];

export function AdminMessages() {
  const locale = useLocale();
  const qc = useQueryClient();
  const [filter, setFilter] = React.useState<MsgFilter>('open');
  const list = usePagedList<MessageRow>('messages', '/admin/contact-messages', { status: filter });
  const counts = useQuery({ queryKey: ['admin', 'messages', 'counts'], queryFn: () => api.get<Record<MsgFilter, number>>('/admin/contact-messages/counts') });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'messages'] });
  const setHandled = useMutation({
    mutationFn: ({ id, handled }: { id: string; handled: boolean }) => api.send('PATCH', `/admin/contact-messages/${id}`, { handled }),
    onSuccess: (_d, v) => { toast.success(v.handled ? 'Marked as handled' : 'Moved back to open'); refresh(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.send('DELETE', `/admin/contact-messages/${id}`),
    onSuccess: () => { toast.success('Message deleted'); refresh(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const copy = (text: string, what: string) => { void navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied`)); };
  return (
    <>
      <AdminHeader title="Contact messages" description="Messages sent through the public contact form. Reply by email, then mark them handled." />
      <div className="mb-4 inline-flex flex-wrap gap-1 rounded-lg bg-sand-100 p-1" role="tablist" aria-label="Filter messages">
        {MSG_TABS.map((tb) => (
          <button key={tb.key} type="button" role="tab" aria-selected={filter === tb.key} onClick={() => setFilter(tb.key)}
            className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm', filter === tb.key ? 'bg-white font-medium shadow-card' : 'text-ink-muted hover:text-ink')}>
            {tb.label}
            {counts.data && <span className="rounded-full bg-sand-100 px-1.5 text-xs tabular-nums text-ink-muted">{counts.data[tb.key]}</span>}
          </button>
        ))}
      </div>
      {list.isLoading ? <Skeleton className="h-64" /> : !list.data?.items.length ? <EmptyState title={filter === 'open' ? 'No open messages' : 'No messages'} /> : (
        <div className="space-y-3">
          {list.data.items.map((m) => (
            <Card key={m.id}><CardBody className="grid grid-cols-[1fr_auto] items-start gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium">{m.name}</span>
                  <a href={`mailto:${m.email}`} className="text-sm">{m.email}</a>
                  {m.topic && m.topic !== 'general' && <Badge tone="info">{TOPIC_LABEL[m.topic] ?? m.topic}</Badge>}
                  {m.handled ? <Badge tone="success">handled</Badge> : <Badge tone="warning">open</Badge>}
                </div>
                <p className="text-xs text-ink-muted">{formatDate(m.createdAt, locale, { dateStyle: 'medium', timeStyle: 'short' })}</p>
                <p className={cn('mt-2 text-sm whitespace-pre-line', m.handled && 'text-ink-muted')}>{m.message}</p>
              </div>
              <RowMenu label={`Actions for message from ${m.email}`} title={m.email} attention={!m.handled} actions={[
                { kind: 'link', label: 'Reply by email', icon: Reply, external: true, href: `mailto:${m.email}?subject=${encodeURIComponent(`Re: your message to Eco Business Cambodia${m.topic && m.topic !== 'general' ? ` (${TOPIC_LABEL[m.topic] ?? m.topic})` : ''}`)}&body=${encodeURIComponent(`\n\n---\n${m.name} wrote:\n${m.message}`)}` },
                { kind: 'item', label: 'Copy email', icon: Copy, onSelect: () => copy(m.email, 'Email') },
                { kind: 'item', label: 'Copy message', icon: ClipboardCopy, onSelect: () => copy(m.message, 'Message') },
                { kind: 'separator' },
                m.handled
                  ? { kind: 'item', label: 'Mark as open', icon: RotateCcw, onSelect: () => setHandled.mutate({ id: m.id, handled: false }) }
                  : { kind: 'item', label: 'Mark as handled', icon: CheckCircle2, tone: 'primary', onSelect: () => setHandled.mutate({ id: m.id, handled: true }) },
                { kind: 'separator' },
                { kind: 'item', label: 'Delete…', icon: Trash2, tone: 'danger', onSelect: () => { if (window.confirm(`Delete the message from ${m.email}? This cannot be undone.`)) remove.mutate(m.id); } },
              ]} />
            </CardBody></Card>
          ))}
        </div>
      )}
      <ListPager meta={list.data?.meta} onPage={list.setPage} />
    </>
  );
}
