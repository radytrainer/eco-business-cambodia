'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, BadgeCheck, Camera, Check, CheckCircle2, ChevronLeft, ChevronRight, Circle, Clock, Eye, Globe, Gift, ImagePlus, Info, Languages, Leaf, Lightbulb, Mail, MapPin, Phone, Plus, Save, Search, Send, Store, Trash2, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import * as React from 'react';
import { Controller, useForm, type UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { ApiError } from '@eco/api-client';
import { CATEGORY_GROUPS, type BusinessDetailDto, type BusinessStatus, type CategoryDto, type EcoActionDto, type ProvinceDto, type TaxonomyItemDto } from '@eco/shared-types';
import { ECO_GROUP_ICON, groupEcoActions } from '@/components/business/eco-action-groups';
import { businessUpsertSchema, contactFieldIssues, DESCRIPTION_MIN_LENGTH, normalizeCambodianPhone, submissionIssues, withHttps as withScheme, type BusinessUpsertInput } from '@eco/validation';
import { CategoryIcon } from '@/components/business/category-icon';
import { FacebookIcon, TelegramIcon } from '@/components/ui/brand-icons';
import { api } from '@/lib/api-client';
import { Link, useRouter } from '@/i18n/navigation';
import { LocationPicker } from '@/components/map';
import { useAuth } from '@/components/providers';
import { Button, buttonVariants } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { Alert, Skeleton, Spinner } from '@/components/ui/feedback';
import { Checkbox, Input, Label, Select, Textarea } from '@/components/ui/form';
import { ChartFrame, LineChart, StatTile } from '@/components/charts/charts';
import { cn, DAY_KEYS, formatNumber } from '@/lib/utils';

type Media = { id: string; url: string };
type Hours = { dayOfWeek: number; opensAt: string; closesAt: string; isClosed: boolean };
export interface BusinessFormValues {
  nameEn: string; nameKm: string;
  descriptionEn: string; descriptionKm: string;
  addressEn: string; addressKm: string;
  primaryCategoryId: string; categoryIds: string[]; serviceIds: string[]; materialIds: string[]; ecoActionIds: string[];
  provinceId: string; districtId: string;
  latitude: number | null; longitude: number | null;
  phone: string; email: string; website: string; facebook: string; telegram: string;
  logo: Media | null; cover: Media | null; images: Media[];
  hours: Hours[];
}
type OwnerDetail = BusinessDetailDto & { status: BusinessStatus; rejectionReason: string | null; logoMediaId: string | null; coverMediaId: string | null; pendingChange: { id: string; createdAt: string } | null };
type Errors = Partial<Record<string, string>>;
/** How the form is used: a new listing, a draft/rejected one (can be submitted), or a live one (changes are reviewed). */
type Mode = 'new' | 'draft' | 'live';

const STEPS = [
  { key: 'stepBasics', icon: Store },
  { key: 'stepLocationContact', icon: MapPin },
  { key: 'stepHours', icon: Clock },
  { key: 'stepEcoActions', icon: Leaf },
  { key: 'stepPhotosSubmit', icon: Camera },
] as const;
/** Which step owns each field (to jump to the first problem). */
const FIELD_STEP: Record<string, number> = {
  nameEn: 0, nameKm: 0, descriptionEn: 0, descriptionKm: 0, primaryCategoryId: 0, categoryIds: 0,
  provinceId: 1, districtId: 1, latitude: 1, longitude: 1, addressEn: 1, addressKm: 1, phone: 1, email: 1, website: 1, facebook: 1, telegram: 1, contact: 1,
  hours: 2,
  ecoActionIds: 3, serviceIds: 3, materialIds: 3,
  logo: 4, cover: 4, images: 4,
};
/** Week as people read it: Monday first. dayOfWeek: 0 = Sunday. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

const emptyHours = (): Hours[] => DAY_KEYS.map((_, i) => ({ dayOfWeek: i, opensAt: '', closesAt: '', isClosed: false }));

function toValues(b?: OwnerDetail): BusinessFormValues {
  const en = b?.translations.find((x) => x.locale === 'en');
  const km = b?.translations.find((x) => x.locale === 'km');
  const hours = emptyHours();
  b?.openingHours.forEach((h) => { hours[h.dayOfWeek] = { dayOfWeek: h.dayOfWeek, opensAt: h.opensAt ?? '', closesAt: h.closesAt ?? '', isClosed: h.isClosed }; });
  return {
    nameEn: en?.name ?? '', nameKm: km?.name ?? '',
    descriptionEn: en?.description ?? '', descriptionKm: km?.description ?? '',
    addressEn: en?.address ?? '', addressKm: km?.address ?? '',
    primaryCategoryId: b?.primaryCategory.id ?? '',
    categoryIds: b?.categories.map((c) => c.id).filter((id) => id !== b.primaryCategory.id) ?? [],
    serviceIds: b?.services.map((s) => s.id) ?? [], materialIds: b?.materials.map((m) => m.id) ?? [],
    ecoActionIds: b?.ecoActions?.map((a) => a.id) ?? [],
    provinceId: b?.province?.id ?? '', districtId: b?.district?.id ?? '',
    latitude: b?.latitude ?? null, longitude: b?.longitude ?? null,
    phone: b?.phone ?? '', email: b?.email ?? '', website: b?.website ?? '', facebook: b?.facebook ?? '', telegram: b?.telegram ?? '',
    logo: b?.logoMediaId && b.logoUrl ? { id: b.logoMediaId, url: b.logoUrl } : null,
    cover: b?.coverMediaId && b.coverUrl ? { id: b.coverMediaId, url: b.coverUrl } : null,
    images: b?.images.map((i) => ({ id: i.id, url: i.url })) ?? [],
    hours,
  };
}

function toPayload(v: BusinessFormValues): BusinessUpsertInput {
  const opt = (s: string) => (s.trim() ? s.trim() : null);
  const translations: BusinessUpsertInput['translations'] = [{ locale: 'en', name: v.nameEn.trim(), description: opt(v.descriptionEn), address: opt(v.addressEn) }];
  if (v.nameKm.trim()) translations.push({ locale: 'km', name: v.nameKm.trim(), description: opt(v.descriptionKm), address: opt(v.addressKm) });
  return {
    translations,
    primaryCategoryId: v.primaryCategoryId,
    categoryIds: v.categoryIds.filter((c) => c !== v.primaryCategoryId),
    serviceIds: v.serviceIds, materialIds: v.materialIds, ecoActionIds: v.ecoActionIds,
    provinceId: v.provinceId, districtId: v.districtId || null,
    latitude: v.latitude ?? NaN, longitude: v.longitude ?? NaN,
    phone: v.phone.trim() ? (normalizeCambodianPhone(v.phone) ?? v.phone.trim()) : null,
    email: opt(v.email), website: opt(withScheme(v.website)), facebook: opt(withScheme(v.facebook)), telegram: opt(v.telegram),
    logoMediaId: v.logo?.id ?? null, coverMediaId: v.cover?.id ?? null,
    imageMediaIds: v.images.map((i) => i.id),
    openingHours: v.hours
      .filter((h) => h.isClosed || (h.opensAt && h.closesAt))
      .map((h) => ({ dayOfWeek: h.dayOfWeek, opensAt: h.isClosed ? null : h.opensAt, closesAt: h.isClosed ? null : h.closesAt, isClosed: h.isClosed })),
  };
}

/** Maps a zod issue path on the API payload back to a form field name. */
function issueField(path: PropertyKey[]): string {
  const [head, idx, leaf] = path;
  if (head === 'translations') {
    const suffix = idx === 1 ? 'Km' : 'En';
    return `${leaf === 'description' ? 'description' : leaf === 'address' ? 'address' : 'name'}${suffix}`;
  }
  if (head === 'openingHours') return 'hours';
  if (head === 'logoMediaId') return 'logo';
  if (head === 'coverMediaId') return 'cover';
  if (head === 'imageMediaIds') return 'images';
  if (head === 'description') return 'descriptionEn';
  if (head === 'address') return 'addressEn';
  if (head === 'ecoActions') return 'ecoActionIds';
  return String(head);
}

function useTaxonomy() {
  const categories = useQuery({ queryKey: ['tax', 'categories'], queryFn: () => api.taxonomy.categories(), staleTime: 3_600_000 });
  const provinces = useQuery({ queryKey: ['tax', 'provinces'], queryFn: () => api.taxonomy.provinces(), staleTime: 3_600_000 });
  const services = useQuery({ queryKey: ['tax', 'services'], queryFn: () => api.taxonomy.services(), staleTime: 3_600_000 });
  const materials = useQuery({ queryKey: ['tax', 'materials'], queryFn: () => api.taxonomy.materials(), staleTime: 3_600_000 });
  const ecoActions = useQuery({ queryKey: ['tax', 'eco-actions'], queryFn: () => api.taxonomy.ecoActions(), staleTime: 3_600_000 });
  return {
    categories: categories.data, provinces: provinces.data, services: services.data, materials: materials.data, ecoActions: ecoActions.data,
    ready: !!(categories.data && provinces.data && services.data && materials.data && ecoActions.data),
  };
}

// --------------------------------------------------------------------------- validation per step

type T = ReturnType<typeof useTranslations<'form'>>;

/** Problems that block "Continue" and "Submit for review" (drafts can still be saved). */
function stepErrors(step: number, v: BusinessFormValues, t: T): Errors {
  const e: Errors = {};
  if (step === 0) {
    if (v.nameEn.trim().length < 2) e.nameEn = t('errNameEn');
    if (!v.primaryCategoryId) e.primaryCategoryId = t('errCategory');
    if (v.descriptionEn.trim().length < DESCRIPTION_MIN_LENGTH) e.descriptionEn = t('errDescription', { n: DESCRIPTION_MIN_LENGTH });
  }
  if (step === 1) {
    if (!v.provinceId) e.provinceId = t('errProvince');
    if (v.latitude == null || v.longitude == null) e.latitude = t('errPin');
    if (!v.addressEn.trim()) e.addressEn = t('errAddress');
    const s = submissionIssues({ ...v, ecoActionCount: 1 });
    if (s.includes('phone')) e.phone = t('errPhoneRequired');
    if (s.includes('email')) e.email = t('errEmailRequired');
    Object.assign(e, contactErrors(v, t));
  }
  if (step === 2) {
    const bad = v.hours.some((h) => !h.isClosed && (!!h.opensAt !== !!h.closesAt));
    if (bad) e.hours = t('errHours');
  }
  if (step === 3 && v.ecoActionIds.length < 1) e.ecoActionIds = t('errEcoActions');
  return e;
}
/** Format checks for the contact fields (only when filled in). */
function contactErrors(v: Pick<BusinessFormValues, 'phone' | 'email' | 'website' | 'facebook' | 'telegram'>, t: T): Errors {
  const msg = { phone: t('errPhone'), email: t('errEmail'), website: t('errWebsite'), facebook: t('errFacebook'), telegram: t('errTelegram') };
  return Object.fromEntries(contactFieldIssues(v).map((k) => [k, msg[k]]));
}
const allErrors = (v: BusinessFormValues, t: T): Errors => Object.assign({}, ...STEPS.map((_, i) => stepErrors(i, v, t)));

// --------------------------------------------------------------------------- pages

export function NewBusiness() {
  const router = useRouter();
  const qc = useQueryClient();
  const t = useTranslations('form');
  const { refreshUser } = useAuth();
  return (
    <EditorShell>
      <BusinessForm
        mode="new"
        initial={toValues()}
        onSave={async (payload, { submit, step }) => {
          const created = await api.businesses.create(payload);
          if (submit) await api.businesses.submit(created.id);
          toast.success(submit ? t('submittedToast') : t('draftSaved'));
          await refreshUser();
          await qc.invalidateQueries({ queryKey: ['me', 'businesses'] });
          router.replace(`/dashboard/businesses/${created.id}${submit ? '' : `?step=${step}`}`);
        }}
      />
    </EditorShell>
  );
}

export function EditBusiness({ id }: { id: string }) {
  const t = useTranslations('owner');
  const tf = useTranslations('form');
  const locale = useLocale();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['me', 'business', id], queryFn: () => api.get<OwnerDetail>(`/me/businesses/${id}`, { locale }) });
  const stats = useQuery({ queryKey: ['me', 'business', id, 'stats'], queryFn: () => api.businesses.stats(id) });
  if (q.isLoading) return <EditorShell><Skeleton className="h-96" /></EditorShell>;
  if (q.isError || !q.data) return <EditorShell><Alert tone="danger">{(q.error as Error)?.message}</Alert></EditorShell>;
  const b = q.data;
  const series = (stats.data ?? []).map((d) => ({ label: d.date.slice(5, 10), views: d.views, contacts: d.contactClicks }));
  const sum = (k: 'views' | 'contacts') => series.reduce((s, d) => s + d[k], 0);
  const mode: Mode = b.status === 'DRAFT' || b.status === 'REJECTED' ? 'draft' : 'live';
  return (
    <EditorShell title={b.name} status={b.status}
      action={b.status === 'PUBLISHED' ? <Link href={`/business/${b.slug}`} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-medium text-white no-underline ring-1 ring-white/20 hover:bg-white/20"><Eye className="size-4" aria-hidden />{t('viewPublic')}</Link> : undefined}>
      <div className="space-y-3 [&:not(:empty)]:mb-6">
        {b.status === 'REJECTED' && b.rejectionReason && <Alert tone="warning" title={t('rejected')}>{b.rejectionReason}</Alert>}
        {b.status === 'SUBMITTED' && <Alert tone="info">{tf('inReview')}</Alert>}
        {b.pendingChange && <Alert tone="info">{t('pendingChange')}</Alert>}
      </div>
      {b.status === 'PUBLISHED' && (
        <section className="mb-6 grid gap-4 rounded-3xl border border-line bg-white p-5 shadow-pop md:grid-cols-[200px_1fr]">
          <div className="grid gap-4">
            <StatTile label={t('views')} value={formatNumber(sum('views'), locale)} hint={t('stats')} />
            <StatTile label={t('contactClicks')} value={formatNumber(sum('contacts'), locale)} hint={t('stats')} />
          </div>
          <ChartFrame title={t('views')} subtitle={t('stats')} table={{ headers: ['Date', t('views')], rows: series.map((d) => [d.label, String(d.views)]) }}>
            <LineChart data={series.map((d) => ({ label: d.label, value: d.views }))} ariaLabel={`${t('views')} — ${t('stats')}`} />
          </ChartFrame>
        </section>
      )}
      <BusinessForm
        key={b.id + (b.pendingChange?.id ?? '') + b.status}
        mode={mode}
        initial={toValues(b)}
        onSave={async (payload, { submit }) => {
          const res = await api.businesses.update(id, payload);
          if (submit) await api.businesses.submit(id);
          const changeRequested = !!(res as { pendingChange?: boolean } | null)?.pendingChange;
          toast.success(submit ? tf('submittedToast') : changeRequested ? t('changeRequested') : t('saved'));
          await qc.invalidateQueries({ queryKey: ['me'] });
        }}
      />
    </EditorShell>
  );
}

function EditorShell({ title, status, action, children }: { title?: string; status?: BusinessStatus; action?: React.ReactNode; children: React.ReactNode }) {
  const t = useTranslations('owner');
  const tf = useTranslations('form');
  const perks = [
    { icon: Gift, label: tf('perkFree') },
    { icon: BadgeCheck, label: tf('perkReviewed') },
    { icon: Languages, label: tf('perkBilingual') },
    { icon: Save, label: tf('perkDraft') },
  ];
  return (
    <div className="pb-12">
      {/* Header band (same style as the other pages) */}
      <section className="relative overflow-hidden bg-brand-900 text-white">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 10% 30%, #3a8c5e 0, transparent 45%), radial-gradient(circle at 90% 60%, #25613e 0, transparent 40%)' }} aria-hidden />
        <Store className="pointer-events-none absolute -right-8 -bottom-14 size-72 -rotate-6 text-white/[0.05]" aria-hidden />
        <div className="container-page relative max-w-6xl pt-8 pb-24 md:pt-10">
          <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-brand-100 no-underline hover:text-white"><ChevronLeft className="size-4" aria-hidden />{t('title')}</Link>
          {title ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <h1 className="text-3xl text-white md:text-4xl">{title}</h1>
              {status && <StatusBadge status={status} label={t(`status.${status}`)} />}
              {action}
            </div>
          ) : (
            <>
              <p className="mt-4 text-sm font-semibold tracking-wide text-brand-100 uppercase">{tf('eyebrow')}</p>
              <h1 className="mt-1 text-3xl text-white md:text-4xl">{t('add')}</h1>
              <p className="mt-2 max-w-2xl text-brand-100">{tf('intro')}</p>
              <ul className="mt-5 flex flex-wrap gap-2">
                {perks.map(({ icon: Icon, label }) => (
                  <li key={label} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm text-white ring-1 ring-white/15"><Icon className="size-4 text-brand-200" aria-hidden />{label}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>
      <div className="container-page relative -mt-16 max-w-6xl">{children}</div>
    </div>
  );
}

// --------------------------------------------------------------------------- the form

function BusinessForm({ initial, mode, onSave }: { initial: BusinessFormValues; mode: Mode; onSave: (p: BusinessUpsertInput, o: { submit: boolean; step: number }) => Promise<void> }) {
  const t = useTranslations('form');
  const tc = useTranslations('common');
  const tax = useTaxonomy();
  const sp = useSearchParams();
  const [step, setStep] = React.useState(() => Math.min(STEPS.length - 1, Math.max(0, Number(sp.get('step')) || 0)));
  const [visited, setVisited] = React.useState<Set<number>>(() => new Set(mode === 'new' ? [0] : STEPS.map((_, i) => i)));
  const [errors, setErrors] = React.useState<Errors>({});
  const [saving, setSaving] = React.useState<'draft' | 'submit' | null>(null);
  const form = useForm<BusinessFormValues>({ defaultValues: initial });
  const values = form.watch();
  const topRef = React.useRef<HTMLDivElement>(null);

  // Clear an error as soon as the field is fixed.
  React.useEffect(() => {
    if (!Object.keys(errors).length) return;
    const now = allErrors(values, t);
    const next = Object.fromEntries(Object.entries(errors).filter(([k]) => now[k] || ['logo', 'cover', 'images'].includes(k)));
    if (Object.keys(next).length !== Object.keys(errors).length) setErrors(next);
  }, [values, errors, t]);

  const goTo = (i: number) => {
    setStep(i);
    setVisited((s) => new Set(s).add(i));
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const next = () => {
    const e = stepErrors(step, form.getValues(), t);
    if (Object.keys(e).length) {
      setErrors((x) => ({ ...x, ...e }));
      toast.error(t('fixStep'));
      return;
    }
    goTo(step + 1);
  };

  const save = async (submit: boolean) => {
    const v = form.getValues();
    if (submit) {
      const e = allErrors(v, t);
      if (Object.keys(e).length) {
        setErrors(e);
        goTo(Math.min(...Object.keys(e).map((f) => FIELD_STEP[f] ?? 0)));
        toast.error(t('fixBeforeSubmit'));
        return;
      }
    }
    const payload = toPayload(v);
    const parsed = businessUpsertSchema.safeParse(payload);
    if (!parsed.success) {
      const e: Errors = {};
      for (const issue of parsed.error.issues) e[issueField(issue.path)] ??= issue.message;
      // The minimum a draft needs: name, category, province and map pin.
      if (e.latitude || e.longitude) e.latitude = t('errPin');
      setErrors(e);
      goTo(Math.min(...Object.keys(e).map((f) => FIELD_STEP[f] ?? 0)));
      toast.error(submit ? t('fixBeforeSubmit') : t('draftNeeds'));
      return;
    }
    setSaving(submit ? 'submit' : 'draft');
    try {
      await onSave(payload, { submit, step });
    } catch (err) {
      const details = err instanceof ApiError ? (err.details as { path?: PropertyKey[]; message: string }[] | undefined) : undefined;
      if (Array.isArray(details)) {
        const e: Errors = {};
        details.forEach((d) => { if (d.path) e[issueField(d.path)] = d.message; });
        setErrors(e);
      }
      toast.error(err instanceof Error ? err.message : tc('error'));
    } finally {
      setSaving(null);
    }
  };

  if (!tax.ready) return <div className="grid h-80 place-items-center rounded-3xl border border-line bg-white shadow-pop"><Spinner /></div>;
  const stepDone = (i: number) => visited.has(i) && Object.keys(stepErrors(i, values, t)).length === 0;
  const doneCount = STEPS.filter((_, i) => i !== 4 && Object.keys(stepErrors(i, values, t)).length === 0).length;
  const last = step === STEPS.length - 1;

  return (
    <form onSubmit={(e) => { e.preventDefault(); }} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <div ref={topRef} className="min-w-0 scroll-mt-24 rounded-3xl border border-line bg-white shadow-pop">
      {/* Stepper */}
      <nav aria-label={t('steps')} className="border-b border-line p-4 md:p-6">
        {/* Circles joined by a line, label under each: every step takes the same width whatever its label length. */}
        <ol className="grid grid-cols-5">
          {STEPS.map(({ key, icon: Icon }, i) => {
            const active = step === i;
            const hasError = Object.keys(errors).some((f) => FIELD_STEP[f] === i);
            const done = !hasError && stepDone(i) && !active;
            return (
              <li key={key} className="relative">
                {i < STEPS.length - 1 && (
                  <span aria-hidden className={cn('absolute top-5 left-1/2 h-0.5 w-full -translate-y-1/2', done ? 'bg-brand-600' : 'bg-line-strong/50')} />
                )}
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={active ? 'step' : undefined}
                  className="group relative flex w-full flex-col items-center gap-2 rounded-lg px-0.5 text-center focus-visible:outline-offset-4"
                >
                  <span
                    className={cn(
                      'grid size-10 shrink-0 place-items-center rounded-full border-2 transition',
                      hasError ? 'border-danger bg-danger text-white'
                        : done ? 'border-brand-600 bg-brand-600 text-white'
                        : active ? 'border-brand-600 bg-white text-brand-700 ring-4 ring-brand-100'
                        : 'border-line-strong bg-white text-ink-muted group-hover:border-brand-500 group-hover:text-brand-700',
                    )}
                  >
                    {done ? <Check className="size-5" strokeWidth={2.5} aria-hidden /> : hasError ? <AlertCircle className="size-5" aria-hidden /> : <Icon className="size-5" aria-hidden />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11px] text-ink-muted">{t('stepN', { n: i + 1 })}</span>
                    <span
                      className={cn(
                        'block text-xs leading-tight font-medium sm:text-sm',
                        hasError ? 'text-danger' : active ? 'font-semibold text-brand-800' : done ? 'text-brand-700' : 'text-ink-muted',
                      )}
                    >
                      {t(key)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="mt-3 flex items-center gap-3" aria-label={t('progress', { done: doneCount, total: STEPS.length - 1 })}>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand-100"><div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(doneCount / (STEPS.length - 1)) * 100}%` }} /></div>
          <span className="shrink-0 text-xs text-ink-muted">{t('progress', { done: doneCount, total: STEPS.length - 1 })}</span>
        </div>
      </nav>

      <div className="p-5 md:p-8">
        <StepHeader step={step} />
        <div className="mt-6 space-y-8">
          {step === 0 && <BasicsStep form={form} errors={errors} categories={tax.categories!} />}
          {step === 1 && <LocationContactStep form={form} errors={errors} provinces={tax.provinces!} />}
          {step === 2 && <HoursStep form={form} errors={errors} />}
          {step === 3 && <EcoActionsStep form={form} errors={errors} actions={tax.ecoActions!} services={tax.services!} materials={tax.materials!} />}
          {step === 4 && <PhotosSubmitStep form={form} errors={errors} mode={mode} onGo={goTo} categories={tax.categories!} provinces={tax.provinces!} />}
        </div>
      </div>

      {/* Footer actions: stay in view while the step scrolls */}
      <div className="sticky bottom-0 z-20 rounded-b-3xl border-t border-line bg-white/95 px-5 py-3 backdrop-blur md:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="ghost" disabled={step === 0} onClick={() => goTo(step - 1)}><ChevronLeft aria-hidden />{tc('back')}</Button>
          <div className="flex flex-wrap gap-2">
            {mode !== 'live' && (
              <Button type="button" variant="outline" loading={saving === 'draft'} disabled={!!saving} onClick={() => save(false)}>{t('saveDraft')}</Button>
            )}
            {!last ? (
              <Button type="button" onClick={next}>{t('continue')}<ChevronRight aria-hidden /></Button>
            ) : mode === 'live' ? (
              <Button type="button" loading={saving === 'draft'} disabled={!!saving} onClick={() => save(false)}><Check aria-hidden />{t('saveChanges')}</Button>
            ) : (
              <Button type="button" loading={saving === 'submit'} disabled={!!saving} onClick={() => save(true)}><Send aria-hidden />{t('submitForReview')}</Button>
            )}
          </div>
        </div>
      </div>
      </div>

      {/* Live preview + tips */}
      <aside className="space-y-4 lg:sticky lg:top-24">
        <ListingPreview v={values} categories={tax.categories!} provinces={tax.provinces!} />
        <StepTips step={step} />
      </aside>
    </form>
  );
}

/** How the listing card will look, updated as the owner types. */
function ListingPreview({ v, categories, provinces }: { v: BusinessFormValues; categories: CategoryDto[]; provinces: ProvinceDto[] }) {
  const t = useTranslations('form');
  const locale = useLocale();
  const nm = (x?: { nameEn: string; nameKm: string }) => (x ? (locale === 'km' && x.nameKm ? x.nameKm : x.nameEn) : '');
  const cat = categories.find((c) => c.id === v.primaryCategoryId);
  const prov = provinces.find((p) => p.id === v.provinceId);
  const name = (locale === 'km' && v.nameKm.trim() ? v.nameKm : v.nameEn).trim();
  const desc = (locale === 'km' && v.descriptionKm.trim() ? v.descriptionKm : v.descriptionEn).trim();
  const phone = v.phone.trim() ? normalizeCambodianPhone(v.phone) ?? v.phone.trim() : '';
  const contacts: [React.ComponentType<{ className?: string }>, string][] = [];
  if (phone) contacts.push([Phone, phone]);
  if (v.email.trim()) contacts.push([Mail, v.email.trim()]);
  if (v.website.trim()) contacts.push([Globe, v.website.trim().replace(/^https?:\/\//i, '')]);
  if (v.facebook.trim()) contacts.push([FacebookIcon, t('facebook')]);
  if (v.telegram.trim()) contacts.push([TelegramIcon, v.telegram.trim()]);
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
      <p className="flex items-center gap-1.5 border-b border-line bg-sand-50 px-4 py-2.5 text-xs font-semibold tracking-wide text-ink-muted uppercase"><Eye className="size-3.5" aria-hidden />{t('previewTitle')}</p>
      <div className="relative h-28 bg-gradient-to-br from-brand-100 to-brand-200">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {v.cover && <img src={v.cover.url} alt="" className="size-full object-cover" />}
        <span className="absolute -bottom-6 left-4 grid size-14 place-items-center overflow-hidden rounded-xl border-2 border-white bg-white text-brand-700 shadow-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {v.logo ? <img src={v.logo.url} alt="" className="size-full object-contain p-1" /> : cat ? <CategoryIcon icon={cat.icon} className="size-6" /> : <Store className="size-6" aria-hidden />}
        </span>
      </div>
      <div className="px-4 pt-8 pb-4">
        <p className={cn('font-semibold leading-snug', !name && 'text-ink-muted/70 italic')}>{name || t('previewName')}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted">
          {cat && <span className="font-medium text-brand-700">{nm(cat)}</span>}
          {cat && prov && <span aria-hidden>·</span>}
          {prov && <span className="inline-flex items-center gap-0.5"><MapPin className="size-3" aria-hidden />{nm(prov)}</span>}
        </p>
        <p className={cn('mt-2 line-clamp-3 text-sm', desc ? 'text-ink' : 'text-ink-muted/70 italic')}>{desc || t('previewDescription')}</p>
        {v.ecoActionIds.length > 0 && (
          <p className="mt-3 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800"><Leaf className="size-3.5" aria-hidden />{t('ecoActionsSelected', { n: v.ecoActionIds.length })}</p>
        )}
        {contacts.length > 0 && (
          <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
            {contacts.map(([Icon, text]) => <li key={text} className="flex min-w-0 items-center gap-2"><Icon className="size-4 shrink-0 text-brand-700" /><span className="truncate">{text}</span></li>)}
          </ul>
        )}
      </div>
    </div>
  );
}

const TIP_KEYS = ['tipsBasics', 'tipsLocation', 'tipsHours', 'tipsEco', 'tipsPhotos'] as const;

function StepTips({ step }: { step: number }) {
  const t = useTranslations('form');
  const tips = t(TIP_KEYS[step]).split('|');
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-900"><Lightbulb className="size-4" aria-hidden />{t('tipsTitle')}</p>
      <ul className="mt-2 space-y-1.5 text-sm text-amber-950/80">
        {tips.map((tip) => <li key={tip} className="flex gap-2"><span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-amber-600" />{tip}</li>)}
      </ul>
      <Link href="/contact?topic=listing" className="mt-3 inline-block text-sm font-medium text-brand-700 no-underline hover:underline">{t('needHelp')}</Link>
    </div>
  );
}

type StepProps = { form: UseFormReturn<BusinessFormValues>; errors: Errors };

function StepHeader({ step }: { step: number }) {
  const t = useTranslations('form');
  const { key, icon: Icon } = STEPS[step];
  return (
    <div className="flex items-start gap-4 border-b border-line pb-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-800"><Icon className="size-5" aria-hidden /></span>
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{t(key)}</h2>
        <p className="mt-0.5 text-sm text-ink-muted">{t(`${key}Help`)}</p>
      </div>
    </div>
  );
}

/** Label + control + help/error, with a clear "Required" / "Optional" marker. */
function F({ id, label, required, optional, help, error, children, className }: { id: string; label: string; required?: boolean; optional?: boolean; help?: React.ReactNode; error?: string; children: React.ReactNode; className?: string }) {
  const t = useTranslations('form');
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <Label htmlFor={id} className="mb-0">{label}{required && <span className="ml-0.5 text-danger" aria-hidden>*</span>}</Label>
        {optional && <span className="text-xs text-ink-muted">{t('optional')}</span>}
      </div>
      <div className={cn(error && '[&_input]:border-danger [&_select]:border-danger [&_textarea]:border-danger')}>{children}</div>
      {error ? <p id={`${id}-error`} className="mt-1.5 flex items-center gap-1 text-sm text-danger" role="alert"><AlertCircle className="size-4 shrink-0" aria-hidden />{error}</p> : help ? <p className="mt-1.5 text-xs text-ink-muted">{help}</p> : null}
    </div>
  );
}

/** Input with a leading icon (and optional prefix) and a tick when the value is valid. */
const ContactInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { icon: React.ComponentType<{ className?: string }>; ok?: boolean; prefix?: string }>(
  ({ icon: Icon, ok, prefix, className, ...p }, ref) => (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center gap-1.5 text-ink-muted">
        <Icon className="size-4" />
        {prefix && <span className="text-sm leading-none" aria-hidden>{prefix}</span>}
      </span>
      <Input ref={ref} className={cn(prefix ? 'pl-[3.25rem]' : 'pl-9', 'pr-9', className)} {...p} />
      {ok && <CheckCircle2 className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-brand-600" aria-hidden />}
    </div>
  ),
);
ContactInput.displayName = 'ContactInput';

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-base font-semibold">{title}</h3>
        {hint && <p className="mt-0.5 text-sm text-ink-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

// ---- Step 1: basics

function BasicsStep({ form, errors, categories }: StepProps & { categories: CategoryDto[] }) {
  const t = useTranslations('form');
  const tg = useTranslations('groups');
  const locale = useLocale();
  const r = form.register;
  const primary = form.watch('primaryCategoryId');
  const desc = form.watch('descriptionEn');
  const nm = (c: { nameEn: string; nameKm: string }) => (locale === 'km' ? c.nameKm : c.nameEn);
  return (
    <>
      <Section title={t('secName')}>
        <div className="grid gap-4 md:grid-cols-2">
          <F id="f-nameEn" label={t('nameEn')} required error={errors.nameEn} help={t('nameEnHelp')}><Input id="f-nameEn" {...r('nameEn')} maxLength={160} aria-invalid={!!errors.nameEn} placeholder={t('nameEnPlaceholder')} /></F>
          <F id="f-nameKm" label={t('nameKm')} optional help={t('nameKmHelp')}><Input id="f-nameKm" lang="km" {...r('nameKm')} maxLength={160} /></F>
        </div>
      </Section>

      <Section title={t('secCategory')} hint={t('secCategoryHint')}>
        <F id="f-primary" label={t('primaryCategory')} required error={errors.primaryCategoryId}>
          <Select id="f-primary" {...r('primaryCategoryId')} aria-invalid={!!errors.primaryCategoryId}>
            <option value="">{t('choose')}</option>
            {CATEGORY_GROUPS.map((g) => {
              const items = categories.filter((c) => (c.group ?? 'ECO_BUSINESS') === g);
              return items.length ? <optgroup key={g} label={tg(g)}>{items.map((c) => <option key={c.id} value={c.id}>{nm(c)}</option>)}</optgroup> : null;
            })}
          </Select>
        </F>
        <details className="group rounded-lg border border-line p-4 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
            <span>{t('otherCategories')} <span className="font-normal text-ink-muted">({t('optional').toLowerCase()} · {t('upTo', { n: 5 })})</span></span>
            <ChevronRight className="size-4 transition group-open:rotate-90" aria-hidden />
          </summary>
          <div className="mt-3">
            <Controller control={form.control} name="categoryIds" render={({ field }) => <ChipMulti items={categories.filter((c) => c.id !== primary)} value={field.value} onChange={field.onChange} max={5} />} />
          </div>
        </details>
      </Section>

      <Section title={t('secAbout')} hint={t('secAboutHint')}>
        <F id="f-descEn" label={t('descriptionEn')} required error={errors.descriptionEn}
          help={<span className={cn(desc.trim().length >= DESCRIPTION_MIN_LENGTH && 'text-brand-700')}>{t('descCounter', { n: desc.trim().length, min: DESCRIPTION_MIN_LENGTH })}</span>}>
          <Textarea id="f-descEn" rows={5} {...r('descriptionEn')} maxLength={5000} placeholder={t('descriptionPlaceholder')} aria-invalid={!!errors.descriptionEn} />
        </F>
        <F id="f-descKm" label={t('descriptionKm')} optional><Textarea id="f-descKm" lang="km" rows={4} {...r('descriptionKm')} maxLength={5000} /></F>
      </Section>
    </>
  );
}

function ChipMulti({ items, value, onChange, max }: { items: (TaxonomyItemDto | CategoryDto)[]; value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const locale = useLocale();
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((it) => {
        const on = value.includes(it.id);
        const disabled = !on && max !== undefined && value.length >= max;
        return (
          <button key={it.id} type="button" disabled={disabled} aria-pressed={on} onClick={() => onChange(on ? value.filter((v) => v !== it.id) : [...value, it.id])}
            className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink hover:border-brand-300 hover:bg-brand-50', disabled && 'cursor-not-allowed opacity-40')}>
            {on && <Check className="size-3.5" aria-hidden />}{locale === 'km' ? it.nameKm : it.nameEn}
          </button>
        );
      })}
    </div>
  );
}

// ---- Step 2: location & contact

function LocationContactStep({ form, errors, provinces }: StepProps & { provinces: ProvinceDto[] }) {
  const t = useTranslations('form');
  const locale = useLocale();
  const r = form.register;
  const provinceId = form.watch('provinceId');
  const [lat, lng] = [form.watch('latitude'), form.watch('longitude')];
  const districts = provinces.find((p) => p.id === provinceId)?.districts ?? [];
  const n = (k: 'latitude' | 'longitude') => form.register(k, { setValueAs: (v) => (v === '' || v === null ? null : Number(v)) });
  // Contact fields are checked as soon as the owner leaves them, not only on "Continue".
  const [touched, setTouched] = React.useState<Set<string>>(new Set());
  const [phone, email, website, facebook, telegram] = form.watch(['phone', 'email', 'website', 'facebook', 'telegram']);
  const c = { phone, email, website, facebook, telegram };
  const cErr = contactErrors(c, t);
  const live: Errors = Object.fromEntries(Object.entries(cErr).filter(([k]) => touched.has(k)));
  const okPhone = !!phone.trim() && !cErr.phone;
  const okEmail = !!email.trim() && !cErr.email;
  const tidyUrl = (k: 'website' | 'facebook', val: string) => {
    if (val.trim()) form.setValue(k, withScheme(val), { shouldDirty: true });
    setTouched((s) => new Set(s).add(k));
  };
  return (
    <>
      <Section title={t('secWhere')}>
        <div className="grid gap-4 md:grid-cols-2">
          <F id="f-prov" label={t('province')} required error={errors.provinceId}>
            <Select id="f-prov" {...r('provinceId', { onChange: () => form.setValue('districtId', '') })} aria-invalid={!!errors.provinceId}>
              <option value="">{t('choose')}</option>
              {provinces.map((p) => <option key={p.id} value={p.id}>{locale === 'km' ? p.nameKm : p.nameEn}</option>)}
            </Select>
          </F>
          <F id="f-dist" label={t('district')} optional>
            <Select id="f-dist" {...r('districtId')} disabled={!districts.length}>
              <option value="">{t('choose')}</option>
              {districts.map((d) => <option key={d.id} value={d.id}>{locale === 'km' ? d.nameKm : d.nameEn}</option>)}
            </Select>
          </F>
          <F id="f-addrEn" label={t('addressEn')} required error={errors.addressEn} help={t('addressHelp')} className="md:col-span-2">
            <Input id="f-addrEn" {...r('addressEn')} maxLength={300} placeholder={t('addressPlaceholder')} autoComplete="street-address" aria-invalid={!!errors.addressEn} />
          </F>
          <F id="f-addrKm" label={t('addressKm')} optional className="md:col-span-2"><Input id="f-addrKm" lang="km" {...r('addressKm')} maxLength={300} /></F>
        </div>
      </Section>

      <Section title={t('secPin')} hint={t('pinHelp')}>
        <div className={cn('overflow-hidden rounded-xl', errors.latitude && 'ring-2 ring-danger')}>
          <LocationPicker lat={lat ?? undefined} lng={lng ?? undefined} onChange={(la, ln) => { form.setValue('latitude', Number(la.toFixed(6)), { shouldDirty: true }); form.setValue('longitude', Number(ln.toFixed(6)), { shouldDirty: true }); }} />
        </div>
        {errors.latitude ? (
          <p className="flex items-center gap-1 text-sm text-danger" role="alert"><AlertCircle className="size-4" aria-hidden />{errors.latitude}</p>
        ) : lat != null && lng != null ? (
          <p className="flex items-center gap-1.5 text-sm text-brand-700"><CheckCircle2 className="size-4" aria-hidden />{t('pinSet')}</p>
        ) : null}
        <details className="text-sm [&_summary::-webkit-details-marker]:hidden">
          <summary className="cursor-pointer list-none text-ink-muted hover:text-ink">{t('coordsManual')}</summary>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <F id="f-lat" label={t('latitude')}><Input id="f-lat" type="number" step="0.000001" inputMode="decimal" {...n('latitude')} /></F>
            <F id="f-lng" label={t('longitude')}><Input id="f-lng" type="number" step="0.000001" inputMode="decimal" {...n('longitude')} /></F>
          </div>
        </details>
      </Section>

      <Section title={t('secContact')} hint={t('secContactHint')}>
        <div className={cn('rounded-xl border p-4', errors.phone || errors.email ? 'border-danger bg-danger/5' : 'border-line')}>
          <p className={cn('mb-4 flex items-center gap-2 text-sm', okPhone && okEmail ? 'text-brand-700' : 'text-ink-muted')}>
            {okPhone && okEmail ? <CheckCircle2 className="size-4" aria-hidden /> : <Info className="size-4" aria-hidden />}
            {t('contactRequiredNote')}
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <F id="f-phone" label={t('phone')} required error={errors.phone ?? live.phone} help={t('phoneHelp')}>
              <ContactInput id="f-phone" icon={Phone} prefix="🇰🇭" ok={okPhone} type="tel" inputMode="tel" autoComplete="tel" placeholder="012 345 678" maxLength={30}
                {...r('phone', { onBlur: (e) => { const n = normalizeCambodianPhone(e.target.value); if (n) form.setValue('phone', n, { shouldDirty: true }); setTouched((s) => new Set(s).add('phone')); } })} aria-invalid={!!(errors.phone ?? live.phone)} />
            </F>
            <F id="f-email" label={t('email')} required error={errors.email ?? live.email}>
              <ContactInput id="f-email" icon={Mail} ok={okEmail} type="email" autoComplete="email" placeholder="hello@example.com"
                {...r('email', { onBlur: () => setTouched((s) => new Set(s).add('email')) })} aria-invalid={!!(errors.email ?? live.email)} />
            </F>
            <F id="f-fb" label={t('facebook')} error={errors.facebook ?? live.facebook}>
              <ContactInput id="f-fb" icon={FacebookIcon} ok={!!c.facebook.trim() && !cErr.facebook} type="url" inputMode="url" placeholder="facebook.com/yourpage"
                {...r('facebook', { onBlur: (e) => tidyUrl('facebook', e.target.value) })} aria-invalid={!!(errors.facebook ?? live.facebook)} />
            </F>
            <F id="f-tg" label={t('telegram')} error={errors.telegram ?? live.telegram} help={t('telegramHelp')}>
              <ContactInput id="f-tg" icon={TelegramIcon} ok={!!c.telegram.trim() && !cErr.telegram} placeholder="@username"
                {...r('telegram', { onBlur: () => setTouched((s) => new Set(s).add('telegram')) })} aria-invalid={!!(errors.telegram ?? live.telegram)} />
            </F>
            <F id="f-web" label={t('website')} error={errors.website ?? live.website} className="md:col-span-2">
              <ContactInput id="f-web" icon={Globe} ok={!!c.website.trim() && !cErr.website} type="url" inputMode="url" placeholder="www.example.com"
                {...r('website', { onBlur: (e) => tidyUrl('website', e.target.value) })} aria-invalid={!!(errors.website ?? live.website)} />
            </F>
          </div>
        </div>
      </Section>
    </>
  );
}

// ---- Step 3: opening hours (groups of days that share the same hours)

type Group = { id: number; days: number[]; opens: string; closes: string; allDay: boolean };

function hoursToGroups(hours: Hours[]): { groups: Group[]; noFixed: boolean } {
  const open = hours.filter((h) => !h.isClosed && h.opensAt && h.closesAt);
  if (!open.length && !hours.some((h) => h.isClosed)) return { groups: [], noFixed: false };
  const byTime = new Map<string, number[]>();
  for (const d of WEEK) {
    const h = hours[d];
    if (!h || h.isClosed || !h.opensAt || !h.closesAt) continue;
    const k = `${h.opensAt}|${h.closesAt}`;
    byTime.set(k, [...(byTime.get(k) ?? []), d]);
  }
  let id = 1;
  return {
    groups: [...byTime.entries()].map(([k, days]) => {
      const [opens, closes] = k.split('|');
      const allDay = opens === '00:00' && (closes === '23:59' || closes === '24:00');
      return { id: id++, days, opens: opens!, closes: closes!, allDay };
    }),
    noFixed: false,
  };
}

function groupsToHours(groups: Group[], noFixed: boolean): Hours[] {
  const hours = emptyHours();
  if (noFixed || !groups.some((g) => g.days.length)) return hours;
  for (const d of WEEK) {
    const g = groups.find((x) => x.days.includes(d));
    hours[d] = g
      ? { dayOfWeek: d, opensAt: g.allDay ? '00:00' : g.opens, closesAt: g.allDay ? '23:59' : g.closes, isClosed: false }
      : { dayOfWeek: d, opensAt: '', closesAt: '', isClosed: true };
  }
  return hours;
}

const PRESETS: { key: string; days: number[] }[] = [
  { key: 'presetWeekdays', days: [1, 2, 3, 4, 5] },
  { key: 'presetMonSat', days: [1, 2, 3, 4, 5, 6] },
  { key: 'presetEveryDay', days: [1, 2, 3, 4, 5, 6, 0] },
  { key: 'presetWeekend', days: [6, 0] },
];

function HoursStep({ form, errors }: StepProps) {
  const t = useTranslations('form');
  const tb = useTranslations('business');
  const initial = React.useMemo(() => hoursToGroups(form.getValues('hours')), [form]);
  const [groups, setGroups] = React.useState<Group[]>(initial.groups.length ? initial.groups : []);
  const [noFixed, setNoFixed] = React.useState(initial.noFixed);
  const nextId = React.useRef(100);

  React.useEffect(() => { form.setValue('hours', groupsToHours(groups, noFixed), { shouldDirty: true }); }, [groups, noFixed, form]);

  const short = (d: number) => tb(`daysShort.${DAY_KEYS[d]}`);
  const used = (exceptId: number) => new Set(groups.filter((g) => g.id !== exceptId).flatMap((g) => g.days));
  const update = (id: number, patch: Partial<Group>) => setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  /** Picking a day moves it out of any other group, so a day never has two different hours. */
  const setDays = (id: number, days: number[]) =>
    setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, days: WEEK.filter((d) => days.includes(d)) } : { ...g, days: g.days.filter((d) => !days.includes(d)) })));
  const addGroup = (days: number[] = []) => {
    const free = WEEK.filter((d) => !groups.some((g) => g.days.includes(d)));
    const id = nextId.current++;
    setGroups((gs) => [...gs.map((g) => ({ ...g, days: g.days.filter((d) => !days.includes(d)) })), { id, days: days.length ? days : free, opens: '08:00', closes: '17:00', allDay: false }]);
  };
  const remove = (id: number) => setGroups((gs) => gs.filter((g) => g.id !== id));
  const closedDays = WEEK.filter((d) => !groups.some((g) => g.days.includes(d)));

  // Human summary, e.g. "Mon–Fri 08:00–17:00 · Sat 08:00–12:00 · Sun closed".
  const range = (days: number[]) => {
    const idx = days.map((d) => WEEK.indexOf(d)).sort((a, b) => a - b);
    const parts: string[] = [];
    for (let i = 0; i < idx.length; i++) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1] === idx[j]! + 1) j++;
      parts.push(j - i >= 2 ? `${short(WEEK[idx[i]!]!)}–${short(WEEK[idx[j]!]!)}` : idx.slice(i, j + 1).map((x) => short(WEEK[x]!)).join(', '));
      i = j;
    }
    return parts.join(', ');
  };
  const summary = groups.filter((g) => g.days.length).map((g) => `${range(g.days)} ${g.allDay ? t('open24') : `${g.opens}–${g.closes}`}`);
  if (groups.some((g) => g.days.length) && closedDays.length) summary.push(`${range(closedDays)} ${t('closedLower')}`);

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={() => { setNoFixed(false); if (!groups.length) addGroup([1, 2, 3, 4, 5]); }} aria-pressed={!noFixed}
          className={cn('flex items-start gap-3 rounded-xl border p-4 text-left transition', !noFixed ? 'border-brand-600 bg-brand-50' : 'border-line hover:border-brand-300')}>
          {!noFixed ? <CheckCircle2 className="mt-0.5 size-5 text-brand-700" aria-hidden /> : <Circle className="mt-0.5 size-5 text-ink-muted" aria-hidden />}
          <span><span className="block font-medium">{t('hoursRegular')}</span><span className="block text-sm text-ink-muted">{t('hoursRegularHint')}</span></span>
        </button>
        <button type="button" onClick={() => setNoFixed(true)} aria-pressed={noFixed}
          className={cn('flex items-start gap-3 rounded-xl border p-4 text-left transition', noFixed ? 'border-brand-600 bg-brand-50' : 'border-line hover:border-brand-300')}>
          {noFixed ? <CheckCircle2 className="mt-0.5 size-5 text-brand-700" aria-hidden /> : <Circle className="mt-0.5 size-5 text-ink-muted" aria-hidden />}
          <span><span className="block font-medium">{t('hoursNone')}</span><span className="block text-sm text-ink-muted">{t('hoursNoneHint')}</span></span>
        </button>
      </div>

      {!noFixed && (
        <>
          {errors.hours && <Alert tone="danger">{errors.hours}</Alert>}
          {groups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line p-6 text-center">
              <p className="text-sm text-ink-muted">{t('hoursStart')}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {PRESETS.slice(0, 3).map((p) => <Button key={p.key} type="button" variant="outline" size="sm" onClick={() => addGroup(p.days)}>{t(p.key)}</Button>)}
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {groups.map((g, gi) => {
                const taken = used(g.id);
                return (
                  <li key={g.id} className="rounded-xl border border-line p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{t('hoursGroup', { n: gi + 1 })}</p>
                      <button type="button" onClick={() => remove(g.id)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-ink-muted hover:bg-sand-100 hover:text-danger" aria-label={t('removeGroup')}>
                        <Trash2 className="size-4" aria-hidden /><span className="hidden sm:inline">{t('remove')}</span>
                      </button>
                    </div>
                    {/* Days */}
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('days')}>
                      {WEEK.map((d) => {
                        const on = g.days.includes(d);
                        return (
                          <button key={d} type="button" aria-pressed={on} onClick={() => setDays(g.id, on ? g.days.filter((x) => x !== d) : [...g.days, d])}
                            title={taken.has(d) && !on ? t('dayInOtherGroup') : undefined}
                            className={cn('h-10 min-w-12 rounded-lg border px-2.5 text-sm font-medium transition', on ? 'border-brand-600 bg-brand-600 text-white' : taken.has(d) ? 'border-dashed border-line text-ink-muted hover:border-brand-300' : 'border-line bg-white text-ink hover:border-brand-300')}>
                            {short(d)}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                      {PRESETS.map((p) => <button key={p.key} type="button" onClick={() => setDays(g.id, p.days)} className="font-medium text-brand-700 hover:underline">{t(p.key)}</button>)}
                    </div>
                    {/* Times */}
                    <div className="mt-4 flex flex-wrap items-end gap-3">
                      <div>
                        <Label htmlFor={`o-${g.id}`}>{t('opensAt')}</Label>
                        <Input id={`o-${g.id}`} type="time" value={g.opens} disabled={g.allDay} onChange={(e) => update(g.id, { opens: e.target.value })} className="w-36" />
                      </div>
                      <span className="pb-2.5 text-ink-muted" aria-hidden>–</span>
                      <div>
                        <Label htmlFor={`c-${g.id}`}>{t('closesAt')}</Label>
                        <Input id={`c-${g.id}`} type="time" value={g.closes} disabled={g.allDay} onChange={(e) => update(g.id, { closes: e.target.value })} className="w-36" />
                      </div>
                      <Checkbox className="pb-2.5" label={t('open24')} checked={g.allDay} onChange={(e) => update(g.id, { allDay: e.target.checked })} />
                    </div>
                    {g.days.length === 0 && <p className="mt-3 text-xs text-ink-muted">{t('pickDays')}</p>}
                  </li>
                );
              })}
            </ul>
          )}
          {groups.length > 0 && closedDays.length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={() => addGroup()}><Plus aria-hidden />{t('addOtherDays', { days: range(closedDays) })}</Button>
          )}
          {summary.length > 0 && (
            <div className="flex items-start gap-3 rounded-xl bg-sand-50 p-4">
              <Clock className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
              <div>
                <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">{t('hoursPreview')}</p>
                <p className="mt-1 text-sm font-medium">{summary.join(' · ')}</p>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

// ---- Step 4: eco-actions, services, materials

function EcoActionsStep({ form, errors, actions, services, materials }: StepProps & { actions: EcoActionDto[]; services: TaxonomyItemDto[]; materials: TaxonomyItemDto[] }) {
  const t = useTranslations('form');
  const te = useTranslations('ecoActions');
  const locale = useLocale();
  return (
    <>
      <Controller
        control={form.control}
        name="ecoActionIds"
        render={({ field }) => {
          const value = field.value;
          const toggle = (id: string) => field.onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
          return (
            <Section title={`${t('ecoActions')} *`} hint={t('ecoActionsHelp')}>
              <div className={cn('flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3', errors.ecoActionIds ? 'bg-danger/5 text-danger' : value.length ? 'bg-brand-50 text-brand-800' : 'bg-sand-50 text-ink-muted')} role={errors.ecoActionIds ? 'alert' : undefined}>
                <span className="flex items-center gap-2 text-sm font-medium">
                  {errors.ecoActionIds ? <AlertCircle className="size-4" aria-hidden /> : value.length ? <CheckCircle2 className="size-4" aria-hidden /> : <Info className="size-4" aria-hidden />}
                  {errors.ecoActionIds ?? t('ecoActionsSelected', { n: value.length })}
                </span>
              </div>
              <EcoActionPicker actions={actions} value={value} onToggle={toggle} onClear={(ids) => field.onChange(value.filter((v) => !ids.includes(v)))} />
            </Section>
          );
        }}
      />
      {services.length > 0 && (
        <Section title={`${t('services')} (${t('optional').toLowerCase()})`} hint={t('servicesHint')}>
          <Controller control={form.control} name="serviceIds" render={({ field }) => <ChipMulti items={services} value={field.value} onChange={field.onChange} />} />
        </Section>
      )}
      {materials.length > 0 && (
        <Section title={`${t('materials')} (${t('optional').toLowerCase()})`} hint={t('materialsHint')}>
          <Controller control={form.control} name="materialIds" render={({ field }) => <ChipMulti items={materials} value={field.value} onChange={field.onChange} />} />
        </Section>
      )}
    </>
  );
}

/** Search + groups; long groups show the first few items (ticked ones always stay visible). No nested scrolling. */
function EcoActionPicker({ actions, value, onToggle, onClear }: { actions: EcoActionDto[]; value: string[]; onToggle: (id: string) => void; onClear: (ids: string[]) => void }) {
  const t = useTranslations('form');
  const te = useTranslations('ecoActions');
  const locale = useLocale();
  const [q, setQ] = React.useState('');
  const [open, setOpen] = React.useState<Set<string>>(new Set());
  const label = (a: EcoActionDto) => (locale === 'km' ? a.nameKm : a.nameEn);
  const query = q.trim().toLowerCase();
  const groups = groupEcoActions(actions)
    .map(([group, list]) => [group, query ? list.filter((a) => label(a).toLowerCase().includes(query) || a.nameEn.toLowerCase().includes(query)) : list] as const)
    .filter(([, list]) => list.length > 0);
  const SHOW = 6;
  return (
    <>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ecoSearch')} aria-label={t('ecoSearch')} className="pl-9" />
      </div>
      {groups.length === 0 ? (
        <p className="rounded-lg bg-sand-50 p-4 text-center text-sm text-ink-muted">{t('ecoNoMatch')}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map(([group, list]) => {
            const Icon = ECO_GROUP_ICON[group];
            const pickedIds = list.filter((a) => value.includes(a.id)).map((a) => a.id);
            const expanded = open.has(group) || !!query;
            const visible = expanded ? list : list.filter((a, i) => i < SHOW || value.includes(a.id));
            const hidden = list.length - visible.length;
            return (
              <fieldset key={group} className="min-w-0 rounded-xl border border-line p-4">
                <legend className="sr-only">{te(`group.${group}`)}</legend>
                <div className="mb-2 flex items-center justify-between gap-2" aria-hidden>
                  <p className="flex items-center gap-2.5 text-sm font-semibold">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700"><Icon className="size-4" /></span>
                    {te(`group.${group}`)}
                    {pickedIds.length > 0 && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs text-white">{pickedIds.length}</span>}
                  </p>
                  {pickedIds.length > 0 && <button type="button" className="text-xs font-medium text-ink-muted hover:text-danger hover:underline" onClick={() => onClear(pickedIds)}>{t('clear')}</button>}
                </div>
                <ul className="space-y-0.5">
                  {visible.map((a) => {
                    const on = value.includes(a.id);
                    return (
                      <li key={a.id}>
                        <label className={cn('flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 text-sm transition', on ? 'bg-brand-50 text-brand-900' : 'hover:bg-sand-100')}>
                          <input type="checkbox" checked={on} onChange={() => onToggle(a.id)} className="mt-0.5 size-4 shrink-0 accent-brand-600" />
                          <span className="min-w-0 flex-1">{label(a)}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
                {(hidden > 0 || (open.has(group) && list.length > SHOW && !query)) && (
                  <button type="button" onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(group)) n.delete(group); else n.add(group); return n; })}
                    className="mt-2 inline-flex items-center gap-1 px-2 text-sm font-medium text-brand-700 hover:underline" aria-expanded={expanded}>
                    <ChevronRight className={cn('size-4 transition', open.has(group) && 'rotate-90')} aria-hidden />
                    {open.has(group) ? t('showLess') : t('showMore', { n: hidden })}
                  </button>
                )}
              </fieldset>
            );
          })}
        </div>
      )}
    </>
  );
}

// ---- Step 5: photos + checklist + submit

function ImageUpload({ onUploaded, multiple, label, tall }: { onUploaded: (m: Media) => void; multiple?: boolean; label: string; tall?: boolean }) {
  const t = useTranslations('form');
  const [busy, setBusy] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  async function handle(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        if (f.size > 5 * 1024 * 1024) { toast.error(t('tooLarge', { name: f.name })); continue; }
        onUploaded(await api.media.upload(f, f.name));
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }
  return (
    <label className={cn('flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line bg-sand-50 p-4 text-center text-sm text-ink-muted transition hover:border-brand-300 hover:bg-brand-50', tall ? 'h-40' : 'h-28')}>
      {busy ? <Spinner /> : <ImagePlus className="size-6 shrink-0 text-brand-700" aria-hidden />}
      <span className="font-medium text-ink">{busy ? t('uploading') : label}</span>
      <span className="text-[11px] leading-tight">{t('imageRules')}</span>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple={multiple} className="sr-only" disabled={busy} onChange={(e) => handle(e.target.files)} />
    </label>
  );
}

function Thumb({ m, onRemove, label, wide }: { m: Media; onRemove: () => void; label: string; wide?: boolean }) {
  return (
    <div className={cn('relative overflow-hidden rounded-xl border border-line bg-sand-50', wide ? 'h-40 w-full' : 'size-28')}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={m.url} alt="" className={cn('size-full', wide ? 'object-cover' : 'object-contain p-1')} />
      <button type="button" onClick={onRemove} aria-label={label} className="absolute top-1.5 right-1.5 rounded-full bg-white/95 p-1.5 shadow hover:text-danger"><X className="size-3.5" /></button>
    </div>
  );
}

function PhotosSubmitStep({ form, errors, mode, onGo, categories, provinces }: StepProps & { mode: Mode; onGo: (i: number) => void; categories: CategoryDto[]; provinces: ProvinceDto[] }) {
  const t = useTranslations('form');
  const locale = useLocale();
  const v = form.watch();
  const set = <K extends 'logo' | 'cover' | 'images'>(k: K, val: BusinessFormValues[K]) => form.setValue(k as 'images', val as Media[], { shouldDirty: true });
  const s = (i: number) => Object.keys(stepErrors(i, v, t)).length === 0;
  const hasHours = v.hours.some((h) => h.opensAt && h.closesAt);
  const required: { ok: boolean; label: string; step: number }[] = [
    { ok: s(0), label: t('checkBasics'), step: 0 },
    { ok: s(1), label: t('checkLocationContact'), step: 1 },
    { ok: s(3), label: t('checkEcoActions'), step: 3 },
  ];
  const recommended: { ok: boolean; label: string; step: number }[] = [
    { ok: hasHours, label: t('checkHours'), step: 2 },
    { ok: !!v.logo, label: t('checkLogo'), step: 4 },
    { ok: !!v.cover, label: t('checkCover'), step: 4 },
    { ok: !!v.nameKm.trim(), label: t('checkKhmer'), step: 0 },
  ];
  const ready = required.every((x) => x.ok);
  const nm = (x?: { nameEn: string; nameKm: string }) => (x ? (locale === 'km' ? x.nameKm : x.nameEn) : '—');

  return (
    <>
      <Section title={t('secPhotos')} hint={t('uploadHelp')}>
        <div className="grid gap-4 md:grid-cols-[160px_1fr]">
          <div>
            <p className="mb-2 text-sm font-medium">{t('logo')}</p>
            {v.logo ? <Thumb m={v.logo} onRemove={() => set('logo', null)} label={t('remove')} /> : <ImageUpload onUploaded={(m) => set('logo', m)} label={t('addLogo')} />}
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">{t('cover')}</p>
            {v.cover ? <Thumb wide m={v.cover} onRemove={() => set('cover', null)} label={t('remove')} /> : <ImageUpload tall onUploaded={(m) => set('cover', m)} label={t('addCover')} />}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">{t('gallery')} <span className="font-normal text-ink-muted">({v.images.length}/20)</span></p>
          <div className="flex flex-wrap gap-3">
            {v.images.map((m) => <Thumb key={m.id} m={m} onRemove={() => set('images', form.getValues('images').filter((x) => x.id !== m.id))} label={t('remove')} />)}
            {v.images.length < 20 && <div className="w-40"><ImageUpload multiple onUploaded={(m) => set('images', [...form.getValues('images'), m].slice(0, 20))} label={t('addPhotos')} /></div>}
          </div>
        </div>
      </Section>

      <Section title={t('secChecklist')} hint={mode === 'live' ? t('checklistLive') : t('checklistHint')}>
        <div className="grid gap-4 md:grid-cols-2">
          <ChecklistCard title={t('required')} items={required} onGo={onGo} fixLabel={t('fix')} />
          <ChecklistCard title={t('recommended')} items={recommended} onGo={onGo} fixLabel={t('add')} soft />
        </div>
        {Object.keys(errors).length > 0 && <Alert tone="danger">{t('fixBeforeSubmit')}</Alert>}
        <div className={cn('rounded-xl p-4 text-sm', ready ? 'bg-brand-50 text-brand-900' : 'bg-sand-50 text-ink-muted')}>
          <p className="flex items-center gap-2 font-medium">{ready ? <CheckCircle2 className="size-4" aria-hidden /> : <Info className="size-4" aria-hidden />}{ready ? (mode === 'live' ? t('readyLive') : t('readyToSubmit')) : t('notReady')}</p>
          {mode !== 'live' && <p className="mt-1">{t('afterSubmit')}</p>}
        </div>
      </Section>

      <Section title={t('secSummary')}>
        <dl className="grid gap-x-6 gap-y-2 rounded-xl border border-line p-4 text-sm sm:grid-cols-[180px_1fr]">
          {([
            [t('nameEn'), v.nameEn || '—'],
            [t('primaryCategory'), nm(categories.find((c) => c.id === v.primaryCategoryId))],
            [t('province'), nm(provinces.find((p) => p.id === v.provinceId))],
            [t('addressEn'), v.addressEn || '—'],
            [t('secContact'), [v.phone, v.email, v.facebook, v.telegram, v.website].filter((x) => x && x.trim()).join(' · ') || '—'],
            [t('ecoActions'), String(v.ecoActionIds.length)],
          ] as [string, string][]).map(([k, val]) => (
            <React.Fragment key={k}><dt className="text-ink-muted">{k}</dt><dd className="font-medium break-words">{val}</dd></React.Fragment>
          ))}
        </dl>
      </Section>
    </>
  );
}

function ChecklistCard({ title, items, onGo, fixLabel, soft }: { title: string; items: { ok: boolean; label: string; step: number }[]; onGo: (i: number) => void; fixLabel: string; soft?: boolean }) {
  return (
    <div className="rounded-xl border border-line p-4">
      <p className="mb-3 text-sm font-semibold">{title}</p>
      <ul className="space-y-2.5">
        {items.map((it) => (
          <li key={it.label} className="flex items-center gap-2.5 text-sm">
            {it.ok ? <CheckCircle2 className="size-5 shrink-0 text-brand-600" aria-hidden /> : soft ? <Circle className="size-5 shrink-0 text-ink-muted" aria-hidden /> : <AlertCircle className="size-5 shrink-0 text-danger" aria-hidden />}
            <span className={cn('flex-1', it.ok && 'text-ink-muted')}>{it.label}</span>
            {!it.ok && <button type="button" onClick={() => onGo(it.step)} className="shrink-0 text-xs font-medium text-brand-700 hover:underline">{fixLabel}</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

