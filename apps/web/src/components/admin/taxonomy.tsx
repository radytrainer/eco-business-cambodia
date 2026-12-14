'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, ExternalLink, Plus } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { categoryUpsertSchema, ecoActionUpsertSchema, taxonomyItemUpsertSchema } from '@eco/validation';
import { CATEGORY_GROUPS, ECO_ACTION_GROUPS, type CategoryDto, type CategoryGroup, type EcoActionDto, type EcoActionGroup, type TaxonomyItemDto } from '@eco/shared-types';
import { ECO_GROUP_ICON } from '@/components/business/eco-action-groups';
import { api } from '@/lib/api-client';
import { CategoryIcon } from '@/components/business/category-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/form';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { AdminHeader } from './admin-shell';
import { RowMenu } from './row-menu';

type AdminCategory = CategoryDto & { isActive: boolean; sortOrder: number; _count: { businesses: number } };
const CATEGORY_GROUP_LABEL: Record<CategoryGroup, string> = { FOOD_DRINK: 'Food & Drink', ACCOMMODATION: 'Accommodation', ECO_BUSINESS: 'Eco-Businesses' };
const issues = (e: { issues: { path: PropertyKey[]; message: string }[] }) => e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');

export function AdminTaxonomy() {
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ['admin', 'categories'], queryFn: () => api.get<AdminCategory[]>('/admin/categories') });
  const toggle = useMutation({
    mutationFn: (c: AdminCategory) => api.send('PATCH', `/admin/categories/${c.id}`, { isActive: !c.isActive }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'categories'] }); qc.invalidateQueries({ queryKey: ['tax'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  // Moves a category between directory groups (Food & Drink / Accommodation / Eco-Businesses).
  const setGroup = useMutation({
    mutationFn: ({ c, group }: { c: AdminCategory; group: CategoryGroup }) => api.send('PATCH', `/admin/categories/${c.id}`, { group }),
    onSuccess: () => { toast.success('Group updated'); qc.invalidateQueries({ queryKey: ['admin', 'categories'] }); qc.invalidateQueries({ queryKey: ['tax'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  // Swaps the display order of two neighbouring categories.
  const move = useMutation({
    mutationFn: async ({ c, other, up }: { c: AdminCategory; other: AdminCategory; up: boolean }) => {
      const [a, b] = c.sortOrder === other.sortOrder ? [other.sortOrder, other.sortOrder + 1] : [other.sortOrder, c.sortOrder];
      await api.send('PATCH', `/admin/categories/${c.id}`, { sortOrder: up ? Math.min(a, b) : Math.max(a, b) });
      await api.send('PATCH', `/admin/categories/${other.id}`, { sortOrder: up ? Math.max(a, b) : Math.min(a, b) });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'categories'] }); qc.invalidateQueries({ queryKey: ['tax'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const copy = (text: string) => { void navigator.clipboard.writeText(text).then(() => toast.success('Slug copied')); };
  return (
    <>
      <AdminHeader title="Categories, services, materials & eco-actions" description="Taxonomy used by the directory filters, the business form and the map." />
      {cats.isLoading ? <Skeleton className="h-80" /> : (
        <Table>
          <THead><TR><TH>Category</TH><TH>Directory group</TH><TH>Slug</TH><TH>Listings</TH><TH>Order</TH><TH>Status</TH><TH className="w-12"><span className="sr-only">Actions</span></TH></TR></THead>
          <TBody>
            {cats.data?.map((c, i, all) => (
              <TR key={c.id}>
                <TD><span className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-md text-white" style={{ background: c.color }}><CategoryIcon icon={c.icon} className="size-4" /></span><span><span className="font-medium">{c.nameEn}</span><br /><span lang="km" className="text-xs text-ink-muted">{c.nameKm}</span></span></span></TD>
                <TD>
                  <Select aria-label={`Directory group for ${c.nameEn}`} className="h-9 w-44 pr-8 text-sm" value={c.group ?? 'ECO_BUSINESS'} disabled={setGroup.isPending}
                    onChange={(e) => setGroup.mutate({ c, group: e.target.value as CategoryGroup })}>
                    {CATEGORY_GROUPS.map((g) => <option key={g} value={g}>{CATEGORY_GROUP_LABEL[g]}</option>)}
                  </Select>
                </TD>
                <TD><code className="text-xs">{c.slug}</code></TD>
                <TD>{c._count.businesses}</TD>
                <TD>{c.sortOrder}</TD>
                <TD>{c.isActive ? <Badge tone="success">active</Badge> : <Badge>hidden</Badge>}</TD>
                <TD className="text-right">
                  <RowMenu label={`Actions for ${c.nameEn}`} title={c.nameEn} actions={[
                    { kind: 'link', label: 'View in directory', icon: ExternalLink, href: `/directory?category=${c.slug}`, hidden: !c.isActive },
                    { kind: 'item', label: 'Copy slug', icon: Copy, onSelect: () => copy(c.slug) },
                    { kind: 'separator' },
                    { kind: 'item', label: 'Move up', icon: ArrowUp, onSelect: () => move.mutate({ c, other: all[i - 1]!, up: true }), hidden: i === 0 },
                    { kind: 'item', label: 'Move down', icon: ArrowDown, onSelect: () => move.mutate({ c, other: all[i + 1]!, up: false }), hidden: i === all.length - 1 },
                    { kind: 'separator' },
                    c.isActive
                      ? { kind: 'item', label: 'Hide from site…', icon: EyeOff, tone: 'danger', onSelect: () => { if (window.confirm(`Hide "${c.nameEn}"? It disappears from filters and the business form; its ${c._count.businesses} listings keep their data.`)) toggle.mutate(c); } }
                      : { kind: 'item', label: 'Show on site', icon: Eye, tone: 'primary', onSelect: () => toggle.mutate(c) },
                  ]} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <NewItem kind="categories" title="New category" />
        <NewItem kind="services" title="New service" />
        <NewItem kind="materials" title="New recyclable material" />
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <ItemList kind="services" title="Services" />
        <ItemList kind="materials" title="Materials" />
      </div>
      <EcoActionsAdmin />
    </>
  );
}

function NewItem({ kind, title }: { kind: 'categories' | 'services' | 'materials'; title: string }) {
  const qc = useQueryClient();
  const empty = { nameEn: '', nameKm: '', slug: '', icon: 'leaf', color: '#2f7d4f', group: 'ECO_BUSINESS' as CategoryGroup };
  const [f, setF] = React.useState(empty);
  const [error, setError] = React.useState<string | null>(null);
  const create = useMutation({
    mutationFn: (b: unknown) => api.send('POST', `/admin/${kind}`, b),
    onSuccess: () => { toast.success('Created'); setF(empty); qc.invalidateQueries({ queryKey: ['admin'] }); qc.invalidateQueries({ queryKey: ['tax'] }); },
    onError: (e) => setError((e as Error).message),
  });
  const bind = (k: Exclude<keyof typeof f, 'group'>) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value })) });
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardBody>
        <form className="space-y-3" onSubmit={(e) => {
          e.preventDefault();
          const body = kind === 'categories' ? f : { nameEn: f.nameEn, nameKm: f.nameKm, slug: f.slug, icon: f.icon || null };
          const p = (kind === 'categories' ? categoryUpsertSchema : taxonomyItemUpsertSchema).safeParse(body);
          if (!p.success) return setError(issues(p.error));
          setError(null);
          create.mutate(body);
        }}>
          {error && <Alert tone="danger"><span className="whitespace-pre-line">{error}</span></Alert>}
          <Field id={`${kind}-en`} label="Name (English)" required><Input {...bind('nameEn')} /></Field>
          <Field id={`${kind}-km`} label="Name (Khmer)" required><Input lang="km" {...bind('nameKm')} /></Field>
          <Field id={`${kind}-slug`} label="Slug" required><Input {...bind('slug')} pattern="[a-z0-9-]+" /></Field>
          <Field id={`${kind}-icon`} label="Icon (lucide name)"><Input {...bind('icon')} /></Field>
          {kind === 'categories' && (
            <Field id={`${kind}-group`} label="Directory group">
              <Select value={f.group} onChange={(e) => setF((x) => ({ ...x, group: e.target.value as CategoryGroup }))}>
                {CATEGORY_GROUPS.map((g) => <option key={g} value={g}>{CATEGORY_GROUP_LABEL[g]}</option>)}
              </Select>
            </Field>
          )}
          {kind === 'categories' && <Field id={`${kind}-color`} label="Colour"><Input type="color" className="h-10 w-20 p-1" {...bind('color')} /></Field>}
          <Button type="submit" size="sm" loading={create.isPending}><Plus />Create</Button>
        </form>
      </CardBody>
    </Card>
  );
}

function ItemList({ kind, title }: { kind: 'services' | 'materials'; title: string }) {
  const q = useQuery({ queryKey: ['tax', kind], queryFn: () => api.get<TaxonomyItemDto[]>(`/${kind}`) });
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardBody><ul className="flex flex-wrap gap-2">{q.data?.map((i) => <li key={i.id}><Badge title={i.slug}>{i.nameEn} · <span lang="km">{i.nameKm}</span></Badge></li>)}</ul></CardBody>
    </Card>
  );
}

type AdminEcoAction = EcoActionDto & { _count: { businesses: number } };
const GROUP_LABEL: Record<EcoActionGroup, string> = { ENERGY: 'Energy', WATER: 'Water', PLASTIC: 'Plastic-free policy', TAKEAWAY: 'Take-away & delivery', DINING: 'Straws & dining', ROOMS: 'Rooms & amenities', PRODUCTS: 'Products & packaging', WASTE: 'Waste & recycling', COMMUNITY: 'Community & staff' };

/** Eco-actions: the checklist owners tick on their listing; hiding one removes it from profiles and filters without deleting data. */
function EcoActionsAdmin() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['admin', 'eco-actions'], queryFn: () => api.get<AdminEcoAction[]>('/admin/eco-actions') });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['admin', 'eco-actions'] }); qc.invalidateQueries({ queryKey: ['tax'] }); };
  const toggle = useMutation({
    mutationFn: (a: AdminEcoAction) => api.send('PATCH', `/admin/eco-actions/${a.id}`, { isActive: !a.isActive }),
    onSuccess: refresh,
    onError: (e) => toast.error((e as Error).message),
  });
  const empty = { nameEn: '', nameKm: '', slug: '', group: 'ENERGY' as EcoActionGroup, sortOrder: '99' };
  const [f, setF] = React.useState(empty);
  const [error, setError] = React.useState<string | null>(null);
  const create = useMutation({
    mutationFn: (b: unknown) => api.send('POST', '/admin/eco-actions', b),
    onSuccess: () => { toast.success('Eco-action created'); setF(empty); refresh(); },
    onError: (e) => setError((e as Error).message),
  });
  const bind = (k: 'nameEn' | 'nameKm' | 'slug' | 'sortOrder') => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value })) });

  return (
    <section className="mt-10" aria-labelledby="eco-admin-title">
      <h2 id="eco-admin-title" className="text-xl">Eco-actions</h2>
      <p className="mt-1 text-sm text-ink-muted">Practical measures a business can tick on its listing (shown as &ldquo;Eco-actions&rdquo; on the profile and usable as a directory filter).</p>
      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_320px]">
        {list.isLoading ? <Skeleton className="h-80" /> : (
          <Table>
            <THead><TR><TH>Eco-action</TH><TH>Group</TH><TH>Listings</TH><TH>Order</TH><TH>Status</TH><TH className="w-12"><span className="sr-only">Actions</span></TH></TR></THead>
            <TBody>
              {list.data?.map((a) => {
                const Icon = ECO_GROUP_ICON[a.group];
                return (
                  <TR key={a.id}>
                    <TD><span className="font-medium">{a.nameEn}</span><br /><span lang="km" className="text-xs text-ink-muted">{a.nameKm}</span><br /><code className="text-[11px] text-ink-muted">{a.slug}</code></TD>
                    <TD><span className="inline-flex items-center gap-1.5 text-sm"><Icon className="size-4 text-brand-700" aria-hidden />{GROUP_LABEL[a.group]}</span></TD>
                    <TD>{a._count.businesses}</TD>
                    <TD>{a.sortOrder}</TD>
                    <TD>{a.isActive ? <Badge tone="success">active</Badge> : <Badge>hidden</Badge>}</TD>
                    <TD className="text-right">
                      <RowMenu label={`Actions for ${a.nameEn}`} title={a.nameEn} actions={[
                        { kind: 'link', label: 'View in directory', icon: ExternalLink, href: `/directory?ecoActions=${a.slug}`, hidden: !a.isActive },
                        { kind: 'item', label: 'Copy slug', icon: Copy, onSelect: () => { void navigator.clipboard.writeText(a.slug).then(() => toast.success('Slug copied')); } },
                        { kind: 'separator' },
                        a.isActive
                          ? { kind: 'item', label: 'Hide from site…', icon: EyeOff, tone: 'danger', onSelect: () => { if (window.confirm(`Hide "${a.nameEn}"? It disappears from profiles and filters; the ${a._count.businesses} listings that ticked it keep their data.`)) toggle.mutate(a); } }
                          : { kind: 'item', label: 'Show on site', icon: Eye, tone: 'primary', onSelect: () => toggle.mutate(a) },
                      ]} />
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
        <Card className="h-fit">
          <CardHeader><CardTitle>New eco-action</CardTitle></CardHeader>
          <CardBody>
            <form className="space-y-3" onSubmit={(e) => {
              e.preventDefault();
              const body = { nameEn: f.nameEn, nameKm: f.nameKm, slug: f.slug, group: f.group, sortOrder: Number(f.sortOrder) || 0, isActive: true };
              const p = ecoActionUpsertSchema.safeParse(body);
              if (!p.success) return setError(issues(p.error));
              setError(null);
              create.mutate(body);
            }}>
              {error && <Alert tone="danger"><span className="whitespace-pre-line">{error}</span></Alert>}
              <Field id="eco-en" label="Name (English)" required><Input {...bind('nameEn')} /></Field>
              <Field id="eco-km" label="Name (Khmer)" required><Input lang="km" {...bind('nameKm')} /></Field>
              <Field id="eco-slug" label="Slug" required><Input {...bind('slug')} pattern="[a-z0-9-]+" /></Field>
              <Field id="eco-group" label="Group" required>
                <Select value={f.group} onChange={(e) => setF((x) => ({ ...x, group: e.target.value as EcoActionGroup }))}>
                  {ECO_ACTION_GROUPS.map((g) => <option key={g} value={g}>{GROUP_LABEL[g]}</option>)}
                </Select>
              </Field>
              <Field id="eco-order" label="Order within group"><Input type="number" min={0} {...bind('sortOrder')} /></Field>
              <Button type="submit" size="sm" loading={create.isPending}><Plus />Create</Button>
            </form>
          </CardBody>
        </Card>
      </div>
    </section>
  );
}
