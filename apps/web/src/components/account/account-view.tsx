'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import * as React from 'react';
import { toast } from 'sonner';
import type { BusinessCardDto } from '@eco/shared-types';
import { api } from '@/lib/api-client';
import { useAuth } from '@/components/providers';
import { useRouter } from '@/i18n/navigation';
import { BusinessCard } from '@/components/business/business-card';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/form';
import { cn, formatDate } from '@/lib/utils';

interface NotificationRow { id: string; type: string; title: string; body: string | null; readAt: string | null; createdAt: string }

export function AccountView() {
  const t = useTranslations();
  const locale = useLocale();
  const { user, refreshUser, logout } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [name, setName] = React.useState(user?.name ?? '');
  const [lang, setLang] = React.useState(user?.locale ?? 'en');

  const favs = useQuery({ queryKey: ['favorites', locale], queryFn: () => api.favorites.list() });
  const notes = useQuery({ queryKey: ['notifications'], queryFn: () => api.getPaged<NotificationRow>('/notifications', { pageSize: 20 }) });
  const save = useMutation({
    mutationFn: () => api.send('PATCH', '/users/me', { name, locale: lang }),
    onSuccess: async () => { await refreshUser(); toast.success(t('owner.saved')); },
    onError: (e) => toast.error((e as Error).message),
  });
  const readAll = useMutation({ mutationFn: () => api.send('POST', '/notifications/read-all'), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const del = useMutation({
    mutationFn: () => api.send('DELETE', '/users/me'),
    onSuccess: async () => { await logout().catch(() => undefined); router.replace('/'); },
  });

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl">{t('account.title')}</h1>
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>{t('account.favorites')}</CardTitle></CardHeader>
            <CardBody>
              {favs.isLoading ? <Skeleton className="h-40" /> : favs.data?.length ? (
                <div className="grid gap-4 sm:grid-cols-2">{favs.data.map((b: BusinessCardDto) => <BusinessCard key={b.id} b={b} locale={locale} labels={{ verified: t('common.verified'), featured: t('common.featured') }} />)}</div>
              ) : <EmptyState title={t('account.noFavorites')} />}
            </CardBody>
          </Card>
          <Card>
            <CardHeader className="flex items-center justify-between">
              <CardTitle>{t('account.notifications')}</CardTitle>
              {!!notes.data?.items.some((n) => !n.readAt) && <Button size="sm" variant="ghost" onClick={() => readAll.mutate()}>{t('account.markAllRead')}</Button>}
            </CardHeader>
            <CardBody>
              {notes.data?.items.length ? (
                <ul className="divide-y divide-line">
                  {notes.data.items.map((n) => (
                    <li key={n.id} className={cn('flex gap-3 py-3', !n.readAt && 'font-medium')}>
                      <Bell className={cn('mt-0.5 size-4 shrink-0', n.readAt ? 'text-ink-muted' : 'text-brand-600')} aria-hidden />
                      <div><p>{n.title}</p>{n.body && <p className="text-sm font-normal text-ink-muted">{n.body}</p>}<p className="text-xs font-normal text-ink-muted">{formatDate(n.createdAt, locale, { dateStyle: 'medium', timeStyle: 'short' })}</p></div>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-ink-muted">{t('account.noNotifications')}</p>}
            </CardBody>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>{t('account.profile')}</CardTitle></CardHeader>
            <CardBody>
              <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
                <Field id="p-email" label={t('auth.email')}><Input value={user?.email ?? ''} readOnly disabled /></Field>
                <Field id="p-name" label={t('auth.name')}><Input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={120} required /></Field>
                <Field id="p-lang" label={t('account.preferredLanguage')}>
                  <Select value={lang} onChange={(e) => setLang(e.target.value as 'en' | 'km')}><option value="en">English</option><option value="km">ខ្មែរ</option></Select>
                </Field>
                <Button type="submit" loading={save.isPending}>{t('common.save')}</Button>
              </form>
            </CardBody>
          </Card>
          <Card className="border-red-200">
            <CardBody>
              <Button variant="danger" className="w-full" loading={del.isPending} onClick={() => { if (window.confirm(t('account.deleteConfirm'))) del.mutate(); }}>{t('account.deleteAccount')}</Button>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
