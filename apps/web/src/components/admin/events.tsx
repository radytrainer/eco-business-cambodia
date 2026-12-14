'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CalendarDays, Clock, ExternalLink, Eye, EyeOff, ImagePlus, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useLocale } from 'next-intl';
import * as React from 'react';
import { toast } from 'sonner';
import type { ContentStatus } from '@eco/shared-types';
import { eventUpsertSchema } from '@eco/validation';
import { api } from '@/lib/api-client';
import { Link } from '@/i18n/navigation';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { EmptyState, Skeleton, Spinner } from '@/components/ui/feedback';
import { Input, Label, Select, Textarea } from '@/components/ui/form';
import { cn, formatDate } from '@/lib/utils';
import { ListPager, SearchInput } from './admin-shell';
import { RowMenu } from './row-menu';

type When = 'upcoming' | 'past' | 'drafts' | 'all';
export interface AdminEvent {
  id: string; slug: string; status: ContentStatus; isDemo: boolean;
  titleEn: string; titleKm: string | null; descriptionEn: string | null; descriptionKm: string | null;
  startsAt: string; endsAt: string | null; location: string | null; url: string | null;
  coverMediaId: string | null; cover: { url: string } | null;
}
type Paged<T> = { items: T[]; meta: { page: number; pageSize: number; total: number; totalPages: number } };

const TZ = 'Asia/Phnom_Penh';
/** ISO → "YYYY-MM-DD" and "HH:mm" in Cambodia time (what admins mean when they type a time). */
function splitLocal(iso: string | null | undefined) {
  if (!iso) return { date: '', time: '' };
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour') === '24' ? '00' : get('hour')}:${get('minute')}` };
}
const toIso = (date: string, time: string) => (date ? new Date(`${date}T${time || '00:00'}:00+07:00`).toISOString() : null);
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

const TABS: { key: When; label: string }[] = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'past', label: 'Past' },
  { key: 'drafts', label: 'Drafts' },
  { key: 'all', label: 'All' },
];

export function AdminEvents() {
  const locale = useLocale();
  const qc = useQueryClient();
  const [when, setWhen] = React.useState<When>('upcoming');
  const [q, setQ] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [editing, setEditing] = React.useState<string | 'new' | null>(null);
  React.useEffect(() => setPage(1), [when, q]);

  const list = useQuery({ queryKey: ['admin', 'events', when, q, page], queryFn: () => api.getPaged<AdminEvent>('/admin/events', { when, q: q || undefined, page, pageSize: 20 }) as Promise<Paged<AdminEvent>> });
  const counts = useQuery({ queryKey: ['admin', 'events', 'counts', q], queryFn: () => api.get<Record<When, number>>('/admin/events/counts', { q: q || undefined }) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'events'] });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ContentStatus }) => api.send('PATCH', `/admin/events/${id}`, { status }),
    onSuccess: (_d, v) => { toast.success(v.status === 'PUBLISHED' ? 'Event published' : 'Event moved to drafts'); refresh(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const del = useMutation({
    mutationFn: (id: string) => api.send('DELETE', `/admin/events/${id}`),
    onSuccess: () => { toast.success('Event deleted'); refresh(); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex flex-wrap gap-1 rounded-lg bg-sand-100 p-1" role="tablist" aria-label="Filter events">
          {TABS.map((tb) => (
            <button key={tb.key} type="button" role="tab" aria-selected={when === tb.key} onClick={() => setWhen(tb.key)}
              className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm', when === tb.key ? 'bg-white font-medium shadow-card' : 'text-ink-muted hover:text-ink')}>
              {tb.label}
              {counts.data && <span className="rounded-full bg-sand-100 px-1.5 text-xs tabular-nums text-ink-muted">{counts.data[tb.key]}</span>}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <SearchInput value={q} onChange={setQ} placeholder="Search title or place" />
          <Button onClick={() => setEditing('new')}><Plus />New event</Button>
        </div>
      </div>

      {list.isLoading ? <Skeleton className="h-72" /> : !list.data?.items.length ? (
        <EmptyState icon={CalendarDays} title={q ? 'No events match your search' : when === 'drafts' ? 'No drafts' : when === 'past' ? 'No past events' : 'No upcoming events'} action={<Button size="sm" onClick={() => setEditing('new')}><Plus />New event</Button>} />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
          {list.data.items.map((ev) => {
            const d = splitLocal(ev.startsAt);
            const ended = Date.parse(ev.endsAt ?? ev.startsAt) < Date.now();
            return (
              <li key={ev.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className={cn('flex w-14 shrink-0 flex-col items-center overflow-hidden rounded-lg border text-center', ended ? 'border-line text-ink-muted' : 'border-brand-200')}>
                  <span className={cn('w-full py-0.5 text-[10px] font-semibold uppercase', ended ? 'bg-sand-100' : 'bg-brand-600 text-white')}>{formatDate(ev.startsAt, locale, { month: 'short' })}</span>
                  <span className="py-1 text-xl leading-none font-bold tabular-nums">{d.date.slice(8)}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setEditing(ev.id)} className="text-left font-semibold text-ink hover:text-brand-700">{ev.titleEn}</button>
                    <StatusBadge status={ev.status} />
                    {ev.isDemo && <Badge>demo</Badge>}
                    {ended && ev.status === 'PUBLISHED' && <Badge>ended</Badge>}
                    {!ev.titleKm && <Badge tone="warning">no Khmer title</Badge>}
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
                    <span className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden />{formatDate(ev.startsAt, locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}{ev.endsAt && ` – ${formatDate(ev.endsAt, locale, splitLocal(ev.endsAt).date === d.date ? { hour: '2-digit', minute: '2-digit', hour12: false } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}`}</span>
                    {ev.location && <span className="inline-flex min-w-0 items-center gap-1"><MapPin className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{ev.location}</span></span>}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <RowMenu
                    label={`Actions for ${ev.titleEn}`}
                    title={ev.titleEn}
                    actions={[
                      { kind: 'item', label: 'Edit event', icon: Pencil, onSelect: () => setEditing(ev.id) },
                      { kind: 'link', label: 'View on site', icon: ExternalLink, href: `/${locale}/events/${ev.slug}`, external: true, hidden: ev.status !== 'PUBLISHED' },
                      { kind: 'separator' },
                      { kind: 'item', label: 'Publish', icon: Eye, tone: 'primary', onSelect: () => setStatus.mutate({ id: ev.id, status: 'PUBLISHED' }), hidden: ev.status === 'PUBLISHED' },
                      { kind: 'item', label: 'Unpublish (move to drafts)', icon: EyeOff, onSelect: () => setStatus.mutate({ id: ev.id, status: 'DRAFT' }), hidden: ev.status !== 'PUBLISHED' },
                      { kind: 'separator' },
                      { kind: 'item', label: 'Delete…', icon: Trash2, tone: 'danger', onSelect: () => { if (window.confirm(`Delete “${ev.titleEn}”? It will be removed from the site.`)) del.mutate(ev.id); } },
                    ]}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ListPager meta={list.data?.meta} onPage={setPage} />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <DialogContent title={editing === 'new' ? 'New event' : 'Edit event'} className="max-w-3xl">
            <EventEditor id={editing === 'new' ? null : editing} onDone={() => { setEditing(null); refresh(); }} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------------------

interface Draft {
  titleEn: string; titleKm: string; slug: string; slugTouched: boolean;
  startDate: string; startTime: string; endDate: string; endTime: string;
  location: string; url: string; descriptionEn: string; descriptionKm: string;
  cover: { id: string; url: string } | null; status: ContentStatus;
}
type Errs = Partial<Record<keyof Draft | 'form', string>>;

function toDraft(e?: AdminEvent): Draft {
  const s = splitLocal(e?.startsAt);
  const en = splitLocal(e?.endsAt);
  return {
    titleEn: e?.titleEn ?? '', titleKm: e?.titleKm ?? '', slug: e?.slug ?? '', slugTouched: !!e,
    startDate: s.date, startTime: s.time || '09:00', endDate: en.date, endTime: en.time,
    location: e?.location ?? '', url: e?.url ?? '', descriptionEn: e?.descriptionEn ?? '', descriptionKm: e?.descriptionKm ?? '',
    cover: e?.coverMediaId && e.cover ? { id: e.coverMediaId, url: e.cover.url } : null, status: e?.status ?? 'DRAFT',
  };
}

function EventEditor({ id, onDone }: { id: string | null; onDone: () => void }) {
  const q = useQuery({ queryKey: ['admin', 'event', id], queryFn: () => api.get<AdminEvent>(`/admin/events/${id}`), enabled: !!id });
  if (id && q.isLoading) return <Skeleton className="h-96" />;
  if (id && !q.data) return <p className="text-danger">{(q.error as Error)?.message ?? 'Event not found'}</p>;
  return <EventForm initial={toDraft(q.data)} id={id} onDone={onDone} />;
}

function EventForm({ initial, id, onDone }: { initial: Draft; id: string | null; onDone: () => void }) {
  const locale = useLocale();
  const [d, setD] = React.useState<Draft>(initial);
  const [errors, setErrors] = React.useState<Errs>({});
  const [lang, setLang] = React.useState<'en' | 'km'>('en');
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((x) => ({ ...x, [k]: v, ...(k === 'titleEn' && !x.slugTouched ? { slug: slugify(String(v)) } : {}) }));
    setErrors((e) => ({ ...e, [k]: undefined, form: undefined }));
  };

  const save = useMutation({
    mutationFn: (body: unknown) => (id ? api.send('PATCH', `/admin/events/${id}`, body) : api.send('POST', '/admin/events', body)),
    onSuccess: () => { toast.success(id ? 'Event saved' : 'Event created'); onDone(); },
    onError: (e) => setErrors({ form: (e as Error).message }),
  });

  const submit = (status: ContentStatus) => {
    const e: Errs = {};
    if (d.titleEn.trim().length < 3) e.titleEn = 'Enter a title of at least 3 characters.';
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.slug)) e.slug = 'Use lowercase letters, numbers and dashes.';
    if (!d.startDate) e.startDate = 'Choose the start date.';
    const startsAt = toIso(d.startDate, d.startTime);
    const endsAt = d.endDate || d.endTime ? toIso(d.endDate || d.startDate, d.endTime || d.startTime) : null;
    if (startsAt && endsAt && endsAt < startsAt) e.endDate = 'The event must end after it starts.';
    if (d.url && !/^https?:\/\//i.test(d.url)) e.url = 'Start the link with https://';
    if (Object.keys(e).length) return setErrors(e);
    const body = {
      slug: d.slug, titleEn: d.titleEn.trim(), titleKm: d.titleKm.trim() || null,
      descriptionEn: d.descriptionEn.trim() || null, descriptionKm: d.descriptionKm.trim() || null,
      startsAt, endsAt, location: d.location.trim() || null, url: d.url.trim() || null,
      coverMediaId: d.cover?.id ?? null, status,
    };
    const p = eventUpsertSchema.safeParse(body);
    if (!p.success) return setErrors({ form: p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n') });
    save.mutate(body);
  };

  const startIso = toIso(d.startDate, d.startTime);
  const preview = startIso
    ? [formatDate(startIso, locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), `${d.startTime}${d.endTime ? `–${d.endTime}` : ''}${d.endDate && d.endDate !== d.startDate ? ` (until ${formatDate(toIso(d.endDate, d.endTime)!, locale, { day: 'numeric', month: 'short' })})` : ''}`, d.location].filter(Boolean).join(' · ')
    : null;

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(d.status); }} className="max-h-[75vh] space-y-6 overflow-y-auto pr-1" noValidate>
      {errors.form && <p className="flex items-start gap-2 rounded-lg bg-danger/5 p-3 text-sm whitespace-pre-line text-danger" role="alert"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{errors.form}</p>}

      <FormSection title="Details">
        <div className="grid gap-4 sm:grid-cols-2">
          <Fld id="ev-title" label="Title (English)" required error={errors.titleEn}><Input id="ev-title" value={d.titleEn} onChange={(e) => set('titleEn', e.target.value)} maxLength={200} placeholder="e.g. Riverside Clean-up Morning" /></Fld>
          <Fld id="ev-titlekm" label="Title (Khmer)" hint="Recommended"><Input id="ev-titlekm" lang="km" value={d.titleKm} onChange={(e) => set('titleKm', e.target.value)} maxLength={200} /></Fld>
          <Fld id="ev-slug" label="Web address" required error={errors.slug} hint={`/events/${d.slug || '…'}`} className="sm:col-span-2">
            <Input id="ev-slug" value={d.slug} onChange={(e) => { setD((x) => ({ ...x, slugTouched: true })); set('slug', e.target.value.toLowerCase()); }} />
          </Fld>
        </div>
      </FormSection>

      <FormSection title="When" hint="Cambodia time (UTC+7). Leave the end empty for a single start time.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Fld id="ev-sd" label="Start date" required error={errors.startDate}><Input id="ev-sd" type="date" value={d.startDate} onChange={(e) => set('startDate', e.target.value)} /></Fld>
            <Fld id="ev-st" label="Time"><Input id="ev-st" type="time" value={d.startTime} onChange={(e) => set('startTime', e.target.value)} className="w-32" /></Fld>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Fld id="ev-ed" label="End date" error={errors.endDate} hint="Optional"><Input id="ev-ed" type="date" value={d.endDate} min={d.startDate || undefined} onChange={(e) => set('endDate', e.target.value)} /></Fld>
            <Fld id="ev-et" label="Time"><Input id="ev-et" type="time" value={d.endTime} onChange={(e) => set('endTime', e.target.value)} className="w-32" /></Fld>
          </div>
        </div>
      </FormSection>

      <FormSection title="Where">
        <div className="grid gap-4 sm:grid-cols-2">
          <Fld id="ev-loc" label="Location" hint="Shown with a Google Maps link"><Input id="ev-loc" value={d.location} onChange={(e) => set('location', e.target.value)} maxLength={300} placeholder="e.g. Sisowath Quay, Phnom Penh" /></Fld>
          <Fld id="ev-url" label="More information link" error={errors.url} hint="Registration, Facebook event…"><Input id="ev-url" type="url" value={d.url} onChange={(e) => set('url', e.target.value)} placeholder="https://" /></Fld>
        </div>
      </FormSection>

      <FormSection title="Description">
        <div role="tablist" className="mb-2 inline-flex gap-1 rounded-lg bg-sand-100 p-1">
          {(['en', 'km'] as const).map((l) => (
            <button type="button" key={l} role="tab" aria-selected={lang === l} onClick={() => setLang(l)} className={cn('rounded-md px-3 py-1 text-sm', lang === l ? 'bg-white font-medium shadow-card' : 'text-ink-muted')}>
              {l === 'en' ? 'English' : 'ខ្មែរ'}{(l === 'en' ? d.descriptionEn : d.descriptionKm).trim() && ' ✓'}
            </button>
          ))}
        </div>
        {lang === 'en'
          ? <Textarea aria-label="Description (English)" rows={6} value={d.descriptionEn} onChange={(e) => set('descriptionEn', e.target.value)} maxLength={5000} placeholder="What will happen, who it is for, what to bring. Leave a blank line between paragraphs." />
          : <Textarea aria-label="Description (Khmer)" lang="km" rows={6} value={d.descriptionKm} onChange={(e) => set('descriptionKm', e.target.value)} maxLength={5000} />}
      </FormSection>

      <FormSection title="Cover image" hint="Optional. A wide photo (about 16:7) works best.">
        <CoverPicker value={d.cover} onChange={(c) => set('cover', c)} />
      </FormSection>

      {preview && (
        <div className="flex items-start gap-3 rounded-xl bg-sand-50 p-4">
          <CalendarDays className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
          <div><p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">Visitors will see</p><p className="mt-1 text-sm font-medium">{d.titleEn || 'Untitled event'}</p><p className="text-sm text-ink-muted">{preview}</p></div>
        </div>
      )}

      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-white px-1 pt-4">
        <div className="flex items-center gap-2">
          <Label htmlFor="ev-status" className="mb-0">Status</Label>
          <Select id="ev-status" value={d.status} onChange={(e) => set('status', e.target.value as ContentStatus)} className="h-9 w-36">
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
          </Select>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{d.status === 'PUBLISHED' ? (id ? 'Save & keep published' : 'Publish event') : 'Save as draft'}</Button>
        </div>
      </div>
    </form>
  );
}

function FormSection({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div><h3 className="text-sm font-semibold">{title}</h3>{hint && <p className="text-xs text-ink-muted">{hint}</p>}</div>
      {children}
    </section>
  );
}

function Fld({ id, label, required, hint, error, children, className }: { id: string; label: string; required?: boolean; hint?: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}{required && <span className="ml-0.5 text-danger" aria-hidden>*</span>}</Label>
      <div className={cn(error && '[&_input]:border-danger')}>{children}</div>
      {error ? <p className="mt-1 text-xs text-danger" role="alert">{error}</p> : hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  );
}

function CoverPicker({ value, onChange }: { value: { id: string; url: string } | null; onChange: (v: { id: string; url: string } | null) => void }) {
  const [busy, setBusy] = React.useState(false);
  const ref = React.useRef<HTMLInputElement>(null);
  const upload = async (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast.error('The image is larger than 5 MB');
    setBusy(true);
    try { onChange(await api.media.upload(file, file.name)); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); if (ref.current) ref.current.value = ''; }
  };
  return value ? (
    <div className="relative overflow-hidden rounded-xl border border-line">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={value.url} alt="" className="aspect-[16/7] w-full object-cover" />
      <button type="button" onClick={() => onChange(null)} className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-medium shadow hover:text-danger"><X className="size-3.5" aria-hidden />Remove</button>
    </div>
  ) : (
    <label className="flex aspect-[16/5] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line bg-sand-50 text-sm text-ink-muted hover:border-brand-300 hover:bg-brand-50">
      {busy ? <Spinner /> : <ImagePlus className="size-6 shrink-0 text-brand-700" aria-hidden />}
      <span className="font-medium text-ink">{busy ? 'Uploading…' : 'Upload a cover image'}</span>
      <span className="text-xs">JPG, PNG or WebP, up to 5 MB</span>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} />
    </label>
  );
}
