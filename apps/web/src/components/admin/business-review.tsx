'use client';
import * as D from '@radix-ui/react-dialog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Crosshair, ExternalLink, Globe, Mail, MapPin, Pencil, Phone, Send, X } from 'lucide-react';
import { useLocale } from 'next-intl';
import * as React from 'react';
import { toast } from 'sonner';
import type { BusinessDetailDto } from '@eco/shared-types';
import { api } from '@/lib/api-client';
import { Link } from '@/i18n/navigation';
import { LocationPicker } from '@/components/map';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { Dialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/form';
import { cn, formatDate } from '@/lib/utils';
import { PinDialog, type NeedsPin } from './needs-pin';

type Detail = BusinessDetailDto & { rejectionReason: string | null; pendingChange: { id: string; createdAt: string } | null };
export interface ReviewTarget {
  id: string;
  name: string;
  status: string;
  owner: { name: string; email: string } | null;
  submittedAt: string | null;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Side panel with everything the owner entered, plus Approve & publish / Reject with feedback. */
export function BusinessReviewSheet({ target, onClose }: { target: ReviewTarget | null; onClose: () => void }) {
  return (
    <D.Root open={!!target} onOpenChange={(o) => { if (!o) onClose(); }}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[1000] bg-ink/40 backdrop-blur-[1px]" />
        <D.Content className="fixed inset-y-0 right-0 z-[1001] flex w-full max-w-2xl flex-col bg-white shadow-pop outline-none" aria-describedby={undefined}>
          {target && <ReviewBody key={target.id} target={target} onClose={onClose} />}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

function ReviewBody({ target, onClose }: { target: ReviewTarget; onClose: () => void }) {
  const locale = useLocale();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'business-review', target.id], queryFn: () => api.get<Detail>(`/me/businesses/${target.id}`, { locale: 'en' }) });
  // Imported listings placed at a district/province centre: publishing them as they are would show a wrong pin.
  const pins = useQuery({ queryKey: ['admin', 'needs-pin'], queryFn: () => api.get<NeedsPin[]>('/admin/businesses/needs-pin'), enabled: target.status === 'SUBMITTED' || target.status === 'PUBLISHED' });
  const approx = pins.data?.find((p) => p.id === target.id) ?? null;
  const [pinning, setPinning] = React.useState(false);
  const [rejecting, setRejecting] = React.useState(false);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const [note, setNote] = React.useState('');
  const decide = useMutation({
    mutationFn: (decision: 'APPROVE' | 'REJECT') => api.send('POST', `/admin/businesses/${target.id}/review`, decision === 'APPROVE' ? { decision } : { decision, note }),
    onSuccess: (_d, decision) => {
      toast.success(decision === 'APPROVE' ? `${target.name} approved and published` : `${target.name} sent back to the owner`);
      qc.invalidateQueries({ queryKey: ['admin'] });
      onClose();
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const b = q.data;
  const submitted = (b?.status ?? target.status) === 'SUBMITTED';
  const en = b?.translations.find((t) => t.locale === 'en');
  const km = b?.translations.find((t) => t.locale === 'km');
  const missing = b ? findMissing(b, !!approx) : [];
  const missingIn = (section: SectionId) => missing.filter((m) => m.section === section);
  const goTo = (section: SectionId) => bodyRef.current?.querySelector(`#review-${section}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const startReject = () => {
    // Start the feedback from the checklist, so the owner knows exactly what to add.
    if (!note && missing.length) setNote(`Thank you for your listing. Before we can publish it, please add:\n${missing.map((m) => `- ${m.ask}`).join('\n')}`);
    setRejecting(true);
  };

  return (
    <>
      <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
        <div className="min-w-0">
          <D.Title className="truncate text-lg font-semibold">{en?.name ?? target.name}</D.Title>
          {km?.name ? <p lang="km" className="truncate text-sm text-ink-muted">{km.name}</p> : b && !hasKhmerName(b) && <p className="text-sm"><MissingTag>No Khmer name</MissingTag></p>}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <StatusBadge status={b?.status ?? target.status} />
            <span>Owner: {target.owner ? `${target.owner.name} (${target.owner.email})` : 'none (imported or created by staff)'}</span>
            {target.submittedAt && <span>· Submitted {formatDate(target.submittedAt, locale, { dateStyle: 'medium', timeStyle: 'short' })}</span>}
          </div>
        </div>
        <D.Close className="rounded-sm p-1 text-ink-muted hover:bg-sand-100" aria-label="Close"><X className="size-5" /></D.Close>
      </header>

      <div ref={bodyRef} className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
        {q.isLoading ? <Skeleton className="h-96" /> : q.isError || !b ? <Alert tone="danger">{(q.error as Error)?.message ?? 'Could not load this listing'}</Alert> : (
          <>
            <Checklist missing={missing} onGo={goTo} />
            {b.rejectionReason && b.status === 'REJECTED' && <Alert tone="warning">Rejected earlier: {b.rejectionReason}</Alert>}
            {b.pendingChange && <Alert tone="info">The owner also has an edit waiting in <Link href="/admin/moderation?tab=changes">Moderation → Change requests</Link>.</Alert>}

            <Section id="photos" title="Photos" missing={missingIn('photos')}>
              {b.coverUrl || b.logoUrl || b.images.length > 0 ? (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {[b.logoUrl, b.coverUrl, ...b.images.map((i) => i.url)].filter((u, i, a): u is string => !!u && a.indexOf(u) === i).map((u) => (
                    <a key={u} href={u} target="_blank" rel="noopener" className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" className="h-28 w-auto rounded-lg border border-line object-cover" />
                    </a>
                  ))}
                </div>
              ) : <Empty>No logo or photos</Empty>}
            </Section>

            <Section id="category" title="Category">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="success">{b.primaryCategory.nameEn}</Badge>
                {b.categories.filter((c) => c.id !== b.primaryCategory.id).map((c) => <Badge key={c.id}>{c.nameEn}</Badge>)}
              </div>
            </Section>

            <Section id="description" title="Description" missing={missingIn('description')}>
              <Bilingual en={en?.description} km={km?.description} what="description" />
            </Section>

            <Section id="contact" title="Contact" missing={missingIn('contact')}>
              <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-sm">
                <Row label="Phone" icon={Phone} value={b.phone} href={b.phone ? `tel:${b.phone}` : undefined} flag />
                <Row label="Email" icon={Mail} value={b.email} href={b.email ? `mailto:${b.email}` : undefined} />
                <Row label="Website" icon={Globe} value={b.website} href={b.website ?? undefined} />
                <Row label="Facebook" icon={ExternalLink} value={b.facebook} href={b.facebook ? (b.facebook.startsWith('http') ? b.facebook : `https://facebook.com/${b.facebook}`) : undefined} />
                <Row label="Telegram" icon={Send} value={b.telegram} href={b.telegram ? (b.telegram.startsWith('http') ? b.telegram : `https://t.me/${b.telegram.replace(/^@/, '')}`) : undefined} />
              </dl>
            </Section>

            <Section id="location" title="Location" missing={missingIn('location')}>
              <p className="mb-1 text-sm">{b.district?.nameEn ? `${b.district.nameEn}, ` : <MissingTag className="mr-1.5">No district</MissingTag>}{b.province?.nameEn ?? '—'}</p>
              <Bilingual en={en?.address} km={km?.address} what="address" />
              {approx && <p className="mt-2 text-sm text-amber-800">The pin is only the centre of {approx.province.nameEn}: the old website had no exact location for this listing.</p>}
              <div className="mt-2 overflow-hidden rounded-lg">
                <LocationPicker lat={b.latitude} lng={b.longitude} readOnly className="h-56 w-full rounded-lg border border-line" />
              </div>
              <a href={`https://www.google.com/maps/search/?api=1&query=${b.latitude},${b.longitude}`} target="_blank" rel="noopener" className="mt-1 inline-flex items-center gap-1 text-xs"><MapPin className="size-3.5" />{b.latitude.toFixed(5)}, {b.longitude.toFixed(5)} · open in Google Maps</a>
            </Section>

            <Section id="eco" title={`Eco-actions (${b.ecoActions.length})`} missing={missingIn('eco')}>
              {b.ecoActions.length ? <div className="flex flex-wrap gap-1.5">{b.ecoActions.map((a) => <Badge key={a.id} tone="success">{a.nameEn}</Badge>)}</div> : <Empty>No eco-actions chosen</Empty>}
            </Section>
            {(b.services.length > 0 || b.materials.length > 0) && (
              <Section id="services" title="Services & materials">
                <div className="flex flex-wrap gap-1.5">{[...b.services, ...b.materials].map((s) => <Badge key={s.id}>{s.nameEn}</Badge>)}</div>
              </Section>
            )}
            <Section id="hours" title="Opening hours" missing={missingIn('hours')}>
              {b.openingHours.length ? (
                <dl className="grid grid-cols-[60px_1fr] gap-x-3 text-sm">
                  {[...b.openingHours].sort((x, y) => ((x.dayOfWeek + 6) % 7) - ((y.dayOfWeek + 6) % 7)).map((h) => (
                    <React.Fragment key={h.dayOfWeek}><dt className="text-ink-muted">{DAYS[h.dayOfWeek]}</dt><dd>{h.isClosed ? 'Closed' : `${h.opensAt ?? '?'} – ${h.closesAt ?? '?'}`}</dd></React.Fragment>
                  ))}
                </dl>
              ) : <Empty>No opening hours</Empty>}
            </Section>
          </>
        )}
      </div>

      <footer className="border-t border-line bg-sand-50 px-6 py-4">
        {submitted && rejecting ? (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); decide.mutate('REJECT'); }}>
            <label htmlFor="review-note" className="text-sm font-medium">Feedback for the owner</label>
            <Textarea id="review-note" rows={missing.length ? 6 : 3} autoFocus value={note} onChange={(e) => setNote(e.target.value)} required minLength={5} maxLength={1000} placeholder="What needs to change before this listing can be published?" />
            {missing.length > 0 && <p className="text-xs text-ink-muted">Started from the checklist above. Edit it as you like; the owner sees this text.</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRejecting(false)}>Back</Button>
              <Button type="submit" variant="danger" loading={decide.isPending && decide.variables === 'REJECT'}>Send feedback & reject</Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href={`/dashboard/businesses/${target.id}`} className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'no-underline' })}><Pencil />Edit listing</Link>
            {submitted ? (
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={startReject} disabled={!b}><X />Reject with feedback</Button>
                {approx && <Button variant="secondary" onClick={() => setPinning(true)}><Crosshair />Set exact pin…</Button>}
                <Button
                  onClick={() => { if (!approx || window.confirm(`Publish “${target.name}” with its approximate location (centre of ${approx.province.nameEn})? It stays in the “waiting for a map pin” list in Content migration until the exact pin is set.`)) decide.mutate('APPROVE'); }}
                  loading={decide.isPending && decide.variables === 'APPROVE'}
                  disabled={!b || pins.isLoading}
                ><Check />Approve & publish</Button>
              </div>
            ) : (
              approx
                ? <Button onClick={() => setPinning(true)}><Crosshair />Set exact pin…</Button>
                : <p className="flex items-center gap-1.5 text-sm text-ink-muted"><AlertTriangle className="size-4" />Only submitted listings can be approved or rejected.</p>
            )}
          </div>
        )}
      </footer>
      <Dialog open={pinning} onOpenChange={(o) => !o && setPinning(false)}>
        {pinning && approx && <PinDialog b={approx} onDone={() => { setPinning(false); onClose(); }} />}
      </Dialog>
    </>
  );
}

const KHMER = /[\u1780-\u17FF]/;
/** Old-site names often carry the Khmer name inside the English one ("សេវាកម្មជួសជុល Appliance Repair"). */
const hasKhmerName = (b: Detail) => b.translations.some((t) => (t.locale === 'km' && t.name?.trim()) || KHMER.test(t.name ?? ''));

type SectionId = 'photos' | 'description' | 'contact' | 'location' | 'eco' | 'hours';
interface Missing { key: string; label: string; ask: string; section: SectionId; important: boolean }

/**
 * What a visitor would miss on the public page. "Important" items make a listing hard to trust or find
 * (no way to contact, no photo, no description, wrong pin); the others are worth asking for.
 */
export function findMissing(b: Detail, approximatePin: boolean): Missing[] {
  const en = b.translations.find((t) => t.locale === 'en');
  const km = b.translations.find((t) => t.locale === 'km');
  const out: Missing[] = [];
  const add = (important: boolean, section: SectionId, key: string, label: string, ask: string) => out.push({ important, section, key, label, ask });
  if (approximatePin) add(true, 'location', 'pin', 'Exact map location', 'the exact location (a Google Maps link is fine)');
  if (!b.phone && !b.email && !b.website && !b.facebook && !b.telegram) add(true, 'contact', 'contact', 'Any way to contact the business', 'a phone number, email, website or Facebook page');
  else if (!b.phone) add(false, 'contact', 'phone', 'Phone number', 'a phone number');
  if (!b.logoUrl && !b.coverUrl && !b.images.length) add(true, 'photos', 'photos', 'Photos or logo', 'at least one photo of the business or its logo');
  if (!en?.description?.trim()) add(true, 'description', 'desc-en', 'English description', 'a short description in English');
  if (!hasKhmerName(b)) add(false, 'description', 'name-km', 'Khmer name', 'the business name in Khmer');
  if (!km?.description?.trim()) add(false, 'description', 'desc-km', 'Khmer description', 'a short description in Khmer');
  if (!en?.address?.trim() && !km?.address?.trim()) add(false, 'location', 'address', 'Street address', 'the street address');
  if (!b.district) add(false, 'location', 'district', 'District', 'the district');
  if (!b.ecoActions.length) add(false, 'eco', 'eco', 'Eco-actions', 'the eco-friendly things the business does (eco-actions)');
  if (!b.openingHours.length) add(false, 'hours', 'hours', 'Opening hours', 'opening hours');
  return out.sort((x, y) => Number(y.important) - Number(x.important));
}

function Checklist({ missing, onGo }: { missing: Missing[]; onGo: (s: SectionId) => void }) {
  if (!missing.length) return <Alert tone="success" title="Everything is filled in">All the details visitors look for are there.</Alert>;
  const important = missing.filter((m) => m.important).length;
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-4" role="status">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <AlertTriangle className="size-4" aria-hidden />
        {missing.length} {missing.length === 1 ? 'thing' : 'things'} missing{important ? ` · ${important} important` : ''}
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {missing.map((m) => (
          <li key={m.key}>
            <button type="button" onClick={() => onGo(m.section)} className={cn('rounded-full px-2.5 py-1 text-xs font-medium ring-1 hover:underline', m.important ? 'bg-red-50 text-red-800 ring-red-200' : 'bg-white text-amber-900 ring-amber-300')}>
              {m.label}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-amber-900/80">Red items make a listing hard to trust or find. Click one to jump to it.</p>
    </div>
  );
}

function Section({ id, title, missing = [], children }: { id: SectionId | 'category' | 'services'; title: string; missing?: Missing[]; children: React.ReactNode }) {
  const flagged = missing.length > 0;
  const important = missing.some((m) => m.important);
  return (
    <section id={`review-${id}`} className={cn('scroll-mt-2 rounded-lg p-3', flagged ? (important ? 'border border-red-200 bg-red-50/50' : 'border border-amber-200 bg-amber-50/50') : 'border border-transparent')}>
      <h3 className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
        {title}
        {flagged && <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium tracking-normal normal-case', important ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900')}>Missing: {missing.map((m) => m.label).join(', ')}</span>}
      </h3>
      {children}
    </section>
  );
}

function MissingTag({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900', className)}><AlertTriangle className="size-3" aria-hidden />{children}</span>;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm"><MissingTag>{children}</MissingTag></p>;
}

function Bilingual({ en, km, what }: { en?: string | null; km?: string | null; what: string }) {
  return (
    <div className="space-y-2 text-sm">
      {en ? <p className="whitespace-pre-line"><Badge className="mr-1.5">EN</Badge>{en}</p> : <p><Badge className="mr-1.5">EN</Badge><MissingTag>No English {what}</MissingTag></p>}
      {km ? <p lang="km" className="whitespace-pre-line"><Badge className="mr-1.5">KM</Badge>{km}</p> : <p><Badge className="mr-1.5">KM</Badge><MissingTag>No Khmer {what}</MissingTag></p>}
    </div>
  );
}

function Row({ label, icon: Icon, value, href, flag = false }: { label: string; icon: React.ComponentType<{ className?: string }>; value: string | null; href?: string; flag?: boolean }) {
  return (
    <>
      <dt className="flex items-center gap-1.5 text-ink-muted"><Icon className="size-3.5" />{label}</dt>
      <dd className="truncate">{value ? (href ? <a href={href} target="_blank" rel="noopener">{value}</a> : value) : flag ? <MissingTag>Not given</MissingTag> : <span className="text-ink-muted">—</span>}</dd>
    </>
  );
}
