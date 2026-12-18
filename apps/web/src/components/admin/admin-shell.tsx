'use client';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, BookOpen, Building2, AtSign, Calculator, Download, Flag, Inbox, Landmark, Tags, Users, FileInput } from 'lucide-react';
import * as React from 'react';
import { PERMISSIONS, type PermissionKey, type PageMeta } from '@eco/shared-types';
import { Link, usePathname } from '@/i18n/navigation';
import { api, tokenStore } from '@/lib/api-client';
import { useAuth } from '@/components/providers';
import { RequireAuth } from '@/components/site/require-auth';
import { Pagination } from '@/components/ui/pagination';
import { Input } from '@/components/ui/form';
import { cn } from '@/lib/utils';

const NAV: { href: string; label: string; icon: React.ComponentType<{ className?: string }>; perm: PermissionKey }[] = [
  { href: '/admin', label: 'Overview', icon: BarChart3, perm: PERMISSIONS.BUSINESS_REVIEW },
  { href: '/admin/businesses', label: 'Businesses', icon: Building2, perm: PERMISSIONS.BUSINESS_REVIEW },
  { href: '/admin/moderation', label: 'Moderation', icon: Flag, perm: PERMISSIONS.BUSINESS_REVIEW },
  { href: '/admin/users', label: 'Users & roles', icon: Users, perm: PERMISSIONS.USER_READ },
  { href: '/admin/content', label: 'Articles & events', icon: BookOpen, perm: PERMISSIONS.CONTENT_MANAGE },
  { href: '/admin/taxonomy', label: 'Categories', icon: Tags, perm: PERMISSIONS.TAXONOMY_MANAGE },
  { href: '/admin/calculators', label: 'Calculators', icon: Calculator, perm: PERMISSIONS.CALCULATOR_MANAGE },
  { href: '/admin/attribution', label: 'Attribution & settings', icon: Landmark, perm: PERMISSIONS.PARTNER_MANAGE },
  { href: '/admin/contact', label: 'Contact & social media', icon: AtSign, perm: PERMISSIONS.CONTENT_MANAGE },
  { href: '/admin/messages', label: 'Contact messages', icon: Inbox, perm: PERMISSIONS.CONTENT_MANAGE },
  { href: '/admin/migration', label: 'Content migration', icon: FileInput, perm: PERMISSIONS.ATTRIBUTION_MANAGE },
  { href: '/admin/exports', label: 'Exports', icon: Download, perm: PERMISSIONS.EXPORT_DATA },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { can } = useAuth();
  return (
    <RequireAuth permission={PERMISSIONS.BUSINESS_REVIEW}>
      <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-6 py-8 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Admin" className="lg:sticky lg:top-20 lg:self-start">
          <ul className="flex gap-1 overflow-x-auto lg:flex-col">
            {NAV.filter((n) => can(n.perm)).map(({ href, label, icon: Icon }) => {
              const active = href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link href={href} aria-current={active ? 'page' : undefined}
                    className={cn('flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm no-underline', active ? 'bg-brand-50 font-medium text-brand-800' : 'text-ink-muted hover:bg-sand-100 hover:text-ink')}>
                    <Icon className="size-4" />{label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </RequireAuth>
  );
}

export function AdminHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl">{title}</h1>{description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Paged list query with page + filter state (all filters are sent as query params). */
export function usePagedList<T>(key: string, path: string, filters: Record<string, string | number | boolean | undefined> = {}, pageSize = 20) {
  const [page, setPage] = React.useState(1);
  const filterKey = JSON.stringify(filters);
  React.useEffect(() => setPage(1), [filterKey]);
  const q = useQuery({
    queryKey: ['admin', key, page, filterKey],
    queryFn: () => api.getPaged<T>(path, { page, pageSize, ...filters }),
    placeholderData: (prev) => prev,
  });
  return { ...q, page, setPage };
}

export function ListPager({ meta, onPage }: { meta?: PageMeta; onPage: (p: number) => void }) {
  if (!meta || meta.totalPages <= 1) return null;
  return <Pagination page={meta.page} totalPages={meta.totalPages} onPage={onPage} labels={{ prev: 'Previous', next: 'Next', page: (p, t) => `Page ${p} of ${t}` }} />;
}

export function SearchInput({ value, onChange, placeholder = 'Search…' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => {
    const id = setTimeout(() => onChange(v), 300);
    return () => clearTimeout(id);
  }, [v, onChange]);
  return <Input type="search" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="max-w-xs" />;
}

/** Downloads a protected file (export) using the in-memory access token. */
export async function downloadProtected(path: string, filename: string) {
  const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
  let token = tokenStore.getAccessToken();
  let res = await fetch(base + path, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
  if (res.status === 401 && (await api.refresh())) {
    token = tokenStore.getAccessToken();
    res = await fetch(base + path, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
  }
  if (!res.ok) throw new Error(`Export failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
