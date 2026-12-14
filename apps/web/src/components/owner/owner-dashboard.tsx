'use client';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { api } from '@/lib/api-client';
import { Link } from '@/i18n/navigation';
import { buttonVariants } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { CategoryIcon } from '@/components/business/category-icon';
import { cn, formatDate } from '@/lib/utils';

export function OwnerDashboard() {
  const t = useTranslations('owner');
  const locale = useLocale();
  const q = useQuery({ queryKey: ['me', 'businesses', locale], queryFn: () => api.businesses.mine() });
  const add = <Link href="/dashboard/businesses/new" className={cn(buttonVariants(), 'no-underline')}><Plus />{t('add')}</Link>;
  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl">{t('title')}</h1><p className="mt-2 max-w-2xl text-ink-muted">{t('intro')}</p></div>
        {add}
      </div>
      <div className="mt-8">
        {q.isLoading ? <Skeleton className="h-40" /> : !q.data?.length ? <EmptyState title={t('none')} action={add} /> : (
          <ul className="divide-y divide-line rounded-lg border border-line bg-white">
            {q.data.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-4 p-4">
                <span className="grid size-10 place-items-center rounded-md text-white" style={{ background: b.primaryCategory.color }}><CategoryIcon icon={b.primaryCategory.icon} className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <Link href={`/dashboard/businesses/${b.id}`} className="font-medium">{b.name}</Link>
                  <p className="text-sm text-ink-muted">{locale === 'km' ? b.primaryCategory.nameKm : b.primaryCategory.nameEn} · {formatDate(b.updatedAt, locale)}</p>
                </div>
                <StatusBadge status={b.status} label={t(`status.${b.status}`)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
