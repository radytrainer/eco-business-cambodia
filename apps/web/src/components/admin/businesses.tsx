'use client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as DM from '@radix-ui/react-dropdown-menu';
import { Archive, BadgeCheck, BadgeX, Check, ClipboardCheck, ExternalLink, Eye, MoreHorizontal, Pencil, Star, StarOff, X } from 'lucide-react';
import { useLocale } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { BUSINESS_STATUSES, PERMISSIONS, type BusinessCardDto, type BusinessStatus } from '@eco/shared-types';
import { api } from '@/lib/api-client';
import { Link } from '@/i18n/navigation';
import { useAuth } from '@/components/providers';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Alert, EmptyState, Skeleton } from '@/components/ui/feedback';
import { Field, Select, Textarea } from '@/components/ui/form';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { cn, formatDate } from '@/lib/utils';
import { AdminHeader, ListPager, SearchInput, usePagedList } from './admin-shell';
import { BusinessReviewSheet } from './business-review';

type Kind = 'approve' | 'reject' | 'verify' | 'unverify' | 'feature' | 'unfeature' | 'archive';
const DONE: Record<Kind, string> = { approve: 'approved and published', reject: 'sent back to the owner', verify: 'marked as verified', unverify: 'no longer verified', feature: 'featured on the home page', unfeature: 'removed from featured', archive: 'archived' };

type AdminBusiness = BusinessCardDto & { owner: { id: string; name: string; email: string } | null; submittedAt: string | null; createdAt: string; isDemo: boolean };

export function AdminBusinesses() {
  const sp = useSearchParams();
  const locale = useLocale();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [status, setStatus] = React.useState<BusinessStatus | ''>((sp.get('status') as BusinessStatus) ?? '');
  const [q, setQ] = React.useState(sp.get('q') ?? '');
  const [sort, setSort] = React.useState('-createdAt');
  const list = usePagedList<AdminBusiness>('businesses', '/admin/businesses', { status: status || undefined, q: q || undefined, sort });
  const [rejecting, setRejecting] = React.useState<AdminBusiness | null>(null);
  const [reviewing, setReviewing] = React.useState<AdminBusiness | null>(null);

  const act = useMutation({
    mutationFn: async ({ kind, b, note }: { kind: 'approve' | 'reject' | 'verify' | 'unverify' | 'feature' | 'unfeature' | 'archive'; b: AdminBusiness; note?: string }) => {
      switch (kind) {
        case 'approve': return api.send('POST', `/admin/businesses/${b.id}/review`, { decision: 'APPROVE' });
        case 'reject': return api.send('POST', `/admin/businesses/${b.id}/review`, { decision: 'REJECT', note });
        case 'verify': return api.send('POST', `/admin/businesses/${b.id}/verify`, { verified: true, method: 'OTHER' });
        case 'unverify': return api.send('POST', `/admin/businesses/${b.id}/verify`, { verified: false });
        case 'feature': return api.send('PATCH', `/admin/businesses/${b.id}/feature`, { featured: true });
        case 'unfeature': return api.send('PATCH', `/admin/businesses/${b.id}/feature`, { featured: false });
        case 'archive': return api.send('DELETE', `/admin/businesses/${b.id}`);
      }
    },
    onSuccess: (_d, v) => { toast.success(`${v.b.name} ${DONE[v.kind]}`); qc.invalidateQueries({ queryKey: ['admin'] }); setRejecting(null); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <>
      <AdminHeader title="Businesses" description="Review, verify, feature and archive listings. Every action is recorded in the audit log." />
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Search name or slug" />
        <Select value={status} onChange={(e) => setStatus(e.target.value as BusinessStatus | '')} aria-label="Status" className="w-auto">
          <option value="">All statuses</option>
          {BUSINESS_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" className="w-auto">
          <option value="-createdAt">Newest</option><option value="-updatedAt">Recently updated</option><option value="slug">Name (A–Z)</option>
        </Select>
      </div>
      {list.isLoading ? <Skeleton className="h-96" /> : list.isError ? <Alert tone="danger">{(list.error as Error).message}</Alert> : !list.data?.items.length ? <EmptyState title="No businesses match these filters" /> : (
        <Table>
          <THead><TR><TH>Business</TH><TH>Status</TH><TH>Owner</TH><TH>Updated</TH><TH className="w-44 text-right"><span className="sr-only">Actions</span></TH></TR></THead>
          <TBody>
            {list.data.items.map((b) => (
              <TR key={b.id}>
                <TD>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" onClick={() => setReviewing(b)} className="text-left font-medium hover:text-brand-700 hover:underline">{b.name}</button>
                    {b.isVerified && <BadgeCheck className="size-4 text-brand-600" aria-label="Verified" />}
                    {b.isFeatured && <Star className="size-4 text-amber-500" aria-label="Featured" />}
                    {b.isDemo && <Badge>demo</Badge>}
                  </div>
                  <p className="text-xs text-ink-muted">{b.primaryCategory.nameEn} · {b.province?.nameEn ?? '—'}</p>
                </TD>
                <TD><StatusBadge status={b.status} /></TD>
                <TD className="text-sm">{b.owner ? <span title={b.owner.email}>{b.owner.name}</span> : <span className="text-ink-muted">—</span>}</TD>
                <TD className="text-sm whitespace-nowrap text-ink-muted">{formatDate(b.updatedAt, locale)}</TD>
                <TD className="text-right whitespace-nowrap">
                  {b.status === 'SUBMITTED' && <Button size="sm" className="mr-1 align-middle" onClick={() => setReviewing(b)}><ClipboardCheck />Review</Button>}
                  <RowMenu
                    b={b}
                    can={can}
                    onAct={(kind) => act.mutate({ kind, b })}
                    onReject={() => setRejecting(b)}
                    onReview={() => setReviewing(b)}
                    onArchive={() => { if (window.confirm(`Archive “${b.name}”? It will be hidden from the public site.`)) act.mutate({ kind: 'archive', b }); }}
                  />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      <ListPager meta={list.data?.meta} onPage={list.setPage} />
      <BusinessReviewSheet target={reviewing} onClose={() => setReviewing(null)} />
      <RejectDialog target={rejecting} onClose={() => setRejecting(null)} onReject={(note) => rejecting && act.mutate({ kind: 'reject', b: rejecting, note })} pending={act.isPending} />
    </>
  );
}

export function RejectDialog({ target, onClose, onReject, pending, title = 'Reject listing' }: { target: { name?: string } | null; onClose: () => void; onReject: (note: string) => void; pending: boolean; title?: string }) {
  const [note, setNote] = React.useState('');
  return (
    <Dialog open={!!target} onOpenChange={(o) => { if (!o) { onClose(); setNote(''); } }}>
      <DialogContent title={title} description={target?.name}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onReject(note); }}>
          <Field id="reject-note" label="Feedback for the submitter" help="Explain what needs to change. This is shown to the owner."><Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} required minLength={5} maxLength={1000} /></Field>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" variant="danger" loading={pending}>Reject</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** All row actions behind one "⋯" button; only the ones that apply to this listing and role are shown. */
function RowMenu({ b, can, onAct, onReject, onReview, onArchive }: { b: AdminBusiness; can: (p: (typeof PERMISSIONS)[keyof typeof PERMISSIONS]) => boolean; onAct: (k: Kind) => void; onReject: () => void; onReview: () => void; onArchive: () => void }) {
  const item = 'flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-sm text-ink outline-none data-[highlighted]:bg-sand-100 [&_svg]:size-4 [&_svg]:text-ink-muted';
  const review = b.status === 'SUBMITTED';
  const live = b.status === 'PUBLISHED';
  const canVerify = live && can(PERMISSIONS.BUSINESS_VERIFY);
  const canFeature = live && can(PERMISSIONS.BUSINESS_FEATURE);
  const canEdit = can(PERMISSIONS.BUSINESS_UPDATE_ANY);
  const canArchive = can(PERMISSIONS.BUSINESS_DELETE_ANY) && b.status !== 'ARCHIVED';
  return (
    <DM.Root modal={false}>
      <DM.Trigger
        aria-label={`Actions for ${b.name}`}
        className={cn('relative inline-flex size-9 items-center justify-center rounded-lg border border-transparent text-ink-muted outline-none hover:border-line hover:bg-sand-50 hover:text-ink focus-visible:ring-2 focus-visible:ring-brand-500 data-[state=open]:border-line data-[state=open]:bg-sand-100 data-[state=open]:text-ink')}
      >
        <MoreHorizontal className="size-5" />
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="end" sideOffset={6} className="z-[1100] min-w-56 rounded-xl border border-line bg-white p-1.5 shadow-pop">
          <DM.Label className="truncate px-3 pt-1 pb-2 text-xs font-medium text-ink-muted">{b.name}</DM.Label>
          <DM.Item className={item} onSelect={onReview}><Eye />{review ? 'Review details…' : 'View details'}</DM.Item>
          {review && (
            <>
              <DM.Item className={cn(item, 'font-medium text-brand-800 [&_svg]:text-brand-700')} onSelect={() => onAct('approve')}><Check />Approve & publish</DM.Item>
              <DM.Item className={item} onSelect={onReject}><X />Reject with feedback…</DM.Item>
              <DM.Separator className="my-1 h-px bg-line" />
            </>
          )}
          {canVerify && (
            <DM.Item className={item} onSelect={() => onAct(b.isVerified ? 'unverify' : 'verify')}>{b.isVerified ? <><BadgeX />Remove verified badge</> : <><BadgeCheck />Mark as verified</>}</DM.Item>
          )}
          {canFeature && (
            <DM.Item className={item} onSelect={() => onAct(b.isFeatured ? 'unfeature' : 'feature')}>{b.isFeatured ? <><StarOff />Remove from featured</> : <><Star />Feature on home page</>}</DM.Item>
          )}
          {canEdit && (
            <DM.Item asChild className={item}><Link href={`/dashboard/businesses/${b.id}`} className="no-underline"><Pencil />Edit listing</Link></DM.Item>
          )}
          {live && (
            <DM.Item asChild className={item}><a href={`/en/business/${b.slug}`} target="_blank" rel="noopener" className="no-underline"><ExternalLink />View public page</a></DM.Item>
          )}
          {canArchive && (
            <>
              <DM.Separator className="my-1 h-px bg-line" />
              <DM.Item className={cn(item, 'text-danger data-[highlighted]:bg-danger/5 [&_svg]:text-danger')} onSelect={onArchive}><Archive />Archive…</DM.Item>
            </>
          )}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
