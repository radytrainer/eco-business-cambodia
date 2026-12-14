'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CalendarDays, ExternalLink, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useLocale } from 'next-intl';
import * as React from 'react';
import { toast } from 'sonner';
import { ARTICLE_TYPES, CONTENT_STATUSES, PERMISSION_STATUSES, type ArticleCardDto, type ContentStatus, type PermissionStatus } from '@eco/shared-types';
import { articleUpsertSchema, type ArticleUpsertInput } from '@eco/validation';
import { api } from '@/lib/api-client';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Alert, EmptyState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { cn, formatDate } from '@/lib/utils';
import { AdminHeader, ListPager, SearchInput, usePagedList } from './admin-shell';
import { AdminEvents } from './events';
import { RowMenu } from './row-menu';
import { Link, usePathname, useRouter } from '@/i18n/navigation';

type AdminArticle = ArticleCardDto & { status: ContentStatus; permissionStatus: PermissionStatus; updatedAt: string; isDemo: boolean };
interface ArticleFull {
  id: string; slug: string; type: ArticleCardDto['type']; status: ContentStatus; publishedAt: string | null;
  sourceName: string | null; sourceUrl: string | null; sourceAuthor: string | null; license: string | null; permissionStatus: PermissionStatus; mediaUrl?: string | null; language?: string | null;
  translations: { locale: 'en' | 'km'; title: string; excerpt: string | null; body: string; seoTitle: string | null; seoDescription: string | null }[];
}

const firstIssue = (e: { issues: { path: PropertyKey[]; message: string }[] }) => e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');

/** Articles & events admin: two tabs, kept in the URL (?tab=events) so links can open the right one. */
export function AdminContent() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = sp.get('tab') === 'events' ? 'events' : 'articles';
  const go = (t: 'articles' | 'events') => router.replace(t === 'events' ? `${pathname}?tab=events` : pathname, { scroll: false });
  return (
    <>
      <AdminHeader title="Articles & events" description={tab === 'events' ? 'Create, edit, publish or unpublish events. Times are Cambodia time.' : 'Only content marked Owned, Transferred or Licensed can be published.'} />
      <div role="tablist" aria-label="Content type" className="mb-6 flex gap-6 border-b border-line">
        {(['articles', 'events'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => go(t)}
            className={cn('-mb-px inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-medium', tab === t ? 'border-brand-600 text-brand-800' : 'border-transparent text-ink-muted hover:text-ink')}>
            {t === 'articles' ? <BookOpen className="size-4" aria-hidden /> : <CalendarDays className="size-4" aria-hidden />}{t === 'articles' ? 'Articles' : 'Events'}
          </button>
        ))}
      </div>
      {tab === 'events' ? <AdminEvents /> : <Articles />}
    </>
  );
}

function Articles() {
  const locale = useLocale();
  const qc = useQueryClient();
  const [q, setQ] = React.useState('');
  const list = usePagedList<AdminArticle>('articles', '/admin/articles', { q: q || undefined });
  const del = useMutation({
    mutationFn: (id: string) => api.send('DELETE', `/admin/articles/${id}`),
    onSuccess: () => { toast.success('Article deleted'); qc.invalidateQueries({ queryKey: ['admin', 'articles'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'DRAFT' | 'PUBLISHED' }) => api.send('PATCH', `/admin/articles/${id}/status`, { status }),
    onSuccess: (_d, v) => { toast.success(v.status === 'PUBLISHED' ? 'Article published' : 'Article moved to drafts'); qc.invalidateQueries({ queryKey: ['admin', 'articles'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const rightsOk = (a: AdminArticle) => ['OWNED', 'TRANSFERRED', 'LICENSED'].includes(a.permissionStatus);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><SearchInput value={q} onChange={setQ} placeholder="Search titles" /><Link href="/admin/content/articles/new" className={cn(buttonVariants(), 'no-underline')}><Plus />New article</Link></div>
      {list.isLoading ? <Skeleton className="h-80" /> : !list.data?.items.length ? <EmptyState title="No articles yet" /> : (
        <Table>
          <THead><TR><TH>Title</TH><TH>Type</TH><TH>Status</TH><TH>Rights</TH><TH>Languages</TH><TH>Updated</TH><TH className="w-16"><span className="sr-only">Actions</span></TH></TR></THead>
          <TBody>
            {list.data.items.map((a) => (
              <TR key={a.id}>
                <TD className="font-medium"><Link href={`/admin/content/articles/${a.id}`} className="text-ink no-underline hover:text-brand-700">{a.title}</Link>{a.isDemo && <Badge className="ml-2">demo</Badge>}</TD>
                <TD className="text-sm">{a.type}</TD>
                <TD><StatusBadge status={a.status} /></TD>
                <TD><Badge tone={['OWNED', 'TRANSFERRED', 'LICENSED'].includes(a.permissionStatus) ? 'success' : 'warning'}>{a.permissionStatus.toLowerCase().replace('_', ' ')}</Badge></TD>
                <TD className="text-xs uppercase">{a.availableLocales.join(' · ')}</TD>
                <TD className="text-sm whitespace-nowrap text-ink-muted">{formatDate(a.updatedAt, locale)}</TD>
                <TD className="text-right">
                  <RowMenu
                    label={`Actions for ${a.title}`}
                    title={a.title}
                    attention={a.status === 'PUBLISHED' && !rightsOk(a)}
                    actions={[
                      { kind: 'link', label: 'Edit article', icon: Pencil, href: `/admin/content/articles/${a.id}` },
                      { kind: 'link', label: 'View on site', icon: ExternalLink, href: `/${locale}/learn/${a.slug}`, external: true, hidden: a.status !== 'PUBLISHED' },
                      { kind: 'separator' },
                      { kind: 'item', label: 'Publish', icon: Eye, tone: 'primary', onSelect: () => setStatus.mutate({ id: a.id, status: 'PUBLISHED' }), hidden: a.status === 'PUBLISHED' || !rightsOk(a) },
                      { kind: 'item', label: 'Unpublish (move to drafts)', icon: EyeOff, onSelect: () => setStatus.mutate({ id: a.id, status: 'DRAFT' }), hidden: a.status !== 'PUBLISHED' },
                      { kind: 'separator' },
                      { kind: 'item', label: 'Delete…', icon: Trash2, tone: 'danger', onSelect: () => { if (window.confirm(`Delete “${a.title}”? It will be removed from the site.`)) del.mutate(a.id); } },
                    ]}
                  />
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




