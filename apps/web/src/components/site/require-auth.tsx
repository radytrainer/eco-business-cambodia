'use client';
import { useTranslations } from 'next-intl';
import * as React from 'react';
import type { PermissionKey } from '@eco/shared-types';
import { useRouter, usePathname } from '@/i18n/navigation';
import { useAuth } from '@/components/providers';
import { Spinner, Alert } from '@/components/ui/feedback';

/** Client-side gate for UX only — the API enforces every permission. */
export function RequireAuth({ permission, children }: { permission?: PermissionKey; children: React.ReactNode }) {
  const { user, ready, can } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations('auth');
  React.useEffect(() => {
    if (ready && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, user, router, pathname]);
  if (!ready || !user) return <Spinner />;
  if (permission && !can(permission)) return <div className="container-page py-12"><Alert tone="danger" title="403">{t('required')}</Alert></div>;
  return <>{children}</>;
}
