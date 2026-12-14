'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, Heart, Navigation, Share2, Store } from 'lucide-react';
import { useTranslations } from 'next-intl';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { REPORT_TYPES } from '@eco/shared-types';
import { reportCreateSchema, type ReportCreateInput } from '@eco/validation';
import { ApiError } from '@eco/api-client';
import { api } from '@/lib/api-client';
import { useAuth } from '@/components/providers';
import { Link } from '@/i18n/navigation';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { cn, directionsUrl } from '@/lib/utils';

/** Counts one profile view per visit (deduplicated server-side). */
export function TrackView({ id }: { id: string }) {
  React.useEffect(() => {
    api.businesses.track(id, 'view').catch(() => undefined);
  }, [id]);
  return null;
}

export function ContactLink({ id, href, children, className }: { id: string; href: string; children: React.ReactNode; className?: string }) {
  const external = href.startsWith('http');
  return (
    <a href={href} className={className} onClick={() => api.businesses.track(id, 'contact').catch(() => undefined)} {...(external ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})}>
      {children}
    </a>
  );
}

export function FavoriteButton({ id }: { id: string }) {
  const t = useTranslations('business');
  const { user } = useAuth();
  const qc = useQueryClient();
  const ids = useQuery({ queryKey: ['favorite-ids'], queryFn: () => api.get<string[]>('/favorites/ids'), enabled: !!user });
  const saved = !!ids.data?.includes(id);
  const m = useMutation({
    mutationFn: () => (saved ? api.favorites.remove(id) : api.favorites.add(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['favorite-ids'] }),
    onError: () => toast.error(t('loginToSave')),
  });
  if (!user) return <Link href="/login" className={cn(buttonVariants({ variant: 'outline' }), 'no-underline')} title={t('loginToSave')}><Heart aria-hidden />{t('save')}</Link>;
  return (
    <Button variant="outline" onClick={() => m.mutate()} loading={m.isPending} aria-pressed={saved}>
      {!m.isPending && <Heart className={cn(saved && 'fill-red-500 text-red-500')} aria-hidden />}
      {saved ? t('saved') : t('save')}
    </Button>
  );
}

export function ShareButton({ title }: { title: string }) {
  const t = useTranslations('common');
  return (
    <Button
      variant="outline"
      onClick={async () => {
        const url = window.location.href;
        if (navigator.share) await navigator.share({ title, url }).catch(() => undefined);
        else {
          await navigator.clipboard.writeText(url);
          toast.success(t('copied'));
        }
      }}
    >
      <Share2 aria-hidden />{t('share')}
    </Button>
  );
}

export function DirectionsMenu({ id, lat, lng }: { id: string; lat: number; lng: number }) {
  const t = useTranslations('business');
  return (
    <details className="relative">
      <summary className={cn(buttonVariants(), 'list-none cursor-pointer [&::-webkit-details-marker]:hidden')}><Navigation aria-hidden />{t('directions')}</summary>
      <div className="absolute left-0 z-20 mt-2 w-48 rounded-md border border-line bg-white p-1 shadow-pop">
        {(['google', 'apple', 'osm'] as const).map((p) => (
          <ContactLink key={p} id={id} href={directionsUrl(lat, lng, p)} className="block rounded-sm px-3 py-2 text-sm text-ink no-underline hover:bg-sand-100">
            {t(p === 'google' ? 'directionsGoogle' : p === 'apple' ? 'directionsApple' : 'directionsOsm')}
          </ContactLink>
        ))}
      </div>
    </details>
  );
}

export function ReportDialog({ id, defaultType = 'INCORRECT_INFO', trigger }: { id: string; defaultType?: (typeof REPORT_TYPES)[number]; trigger: React.ReactNode }) {
  const t = useTranslations('business');
  const tc = useTranslations('common');
  const { user } = useAuth();
  const [open, setOpen] = React.useState(false);
  const form = useForm<ReportCreateInput>({ resolver: zodResolver(reportCreateSchema), defaultValues: { type: defaultType, message: '', email: '' } });
  const m = useMutation({
    mutationFn: (v: ReportCreateInput) => api.businesses.report(id, v),
    onSuccess: () => { toast.success(t('reportSent')); setOpen(false); form.reset(); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : tc('error')),
  });
  const err = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={t('report')}>
        <form className="space-y-4" onSubmit={form.handleSubmit((v) => m.mutate(v))} noValidate>
          <Field id="r-type" label={t('reportType')}>
            <Select {...form.register('type')}>{REPORT_TYPES.map((r) => <option key={r} value={r}>{t(`reportTypes.${r}`)}</option>)}</Select>
          </Field>
          <Field id="r-msg" label={t('reportMessage')} error={err.message?.message} required>
            <Textarea {...form.register('message')} />
          </Field>
          {!user && (
            <Field id="r-email" label={t('reportEmail')} error={err.email?.message} required>
              <Input type="email" autoComplete="email" {...form.register('email')} />
            </Field>
          )}
          {/* honeypot */}
          <input type="text" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden {...form.register('website')} />
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tc('cancel')}</Button><Button type="submit" loading={m.isPending}>{tc('submit')}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SecondaryActions({ id, hasOwner }: { id: string; hasOwner: boolean }) {
  const t = useTranslations('business');
  const tc = useTranslations('common');
  const { user } = useAuth();
  const [claimOpen, setClaimOpen] = React.useState(false);
  const [evidence, setEvidence] = React.useState('');
  const claim = useMutation({
    mutationFn: () => api.businesses.claim(id, evidence),
    onSuccess: () => { toast.success(t('claimSent')); setClaimOpen(false); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : tc('error')),
  });
  return (
    <div className="space-y-2 text-sm">
      <ReportDialog id={id} trigger={<button type="button" className="inline-flex items-center gap-1.5 text-ink-muted hover:text-ink"><Flag className="size-4" aria-hidden />{t('report')}</button>} />
      <br />
      <ReportDialog id={id} defaultType="SUGGESTION" trigger={<button type="button" className="inline-flex items-center gap-1.5 text-ink-muted hover:text-ink"><Flag className="size-4" aria-hidden />{t('suggest')}</button>} />
      {!hasOwner && (
        <div className="mt-4 rounded-md bg-sand-50 p-4">
          <p className="font-medium">{t('claim')}</p>
          {user ? (
            <Dialog open={claimOpen} onOpenChange={setClaimOpen}>
              <DialogTrigger asChild><Button variant="link" className="h-auto"><Store aria-hidden />{t('claimCta')}</Button></DialogTrigger>
              <DialogContent title={t('claimCta')} description={t('claimText')}>
                <Textarea value={evidence} onChange={(e) => setEvidence(e.target.value)} aria-label={t('claimText')} />
                <div className="mt-4 flex justify-end"><Button onClick={() => claim.mutate()} loading={claim.isPending} disabled={evidence.trim().length < 10}>{tc('submit')}</Button></div>
              </DialogContent>
            </Dialog>
          ) : (
            <Link href="/login" className="text-brand-700">{t('claimCta')}</Link>
          )}
        </div>
      )}
    </div>
  );
}
