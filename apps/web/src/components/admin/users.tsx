'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Copy, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { useLocale } from 'next-intl';
import * as React from 'react';
import { toast } from 'sonner';
import { PERMISSIONS, ROLE_KEYS, type RoleKey } from '@eco/shared-types';
import { api } from '@/lib/api-client';
import { useAuth } from '@/components/providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Checkbox, Select } from '@/components/ui/form';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { formatDate } from '@/lib/utils';
import { AdminHeader, ListPager, SearchInput, usePagedList } from './admin-shell';
import { RowMenu } from './row-menu';

interface AdminUser { id: string; email: string; name: string; status: 'ACTIVE' | 'SUSPENDED'; locale: string; createdAt: string; lastLoginAt: string | null; roles: RoleKey[]; businessCount: number }
interface RoleRow { id: string; key: RoleKey; name: string; permissions: { permission: { key: string } }[]; _count: { users: number } }
interface PermissionRow { id: string; key: string; description: string | null }

export function AdminUsers() {
  const locale = useLocale();
  const { user: me, can } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = React.useState('');
  const [role, setRole] = React.useState<RoleKey | ''>('');
  const list = usePagedList<AdminUser>('users', '/admin/users', { q: q || undefined, role: role || undefined });
  const [editing, setEditing] = React.useState<AdminUser | null>(null);
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: { roles?: RoleKey[]; status?: 'ACTIVE' | 'SUSPENDED' } }) => api.send('PATCH', `/admin/users/${id}`, body),
    onSuccess: () => { toast.success('User updated'); qc.invalidateQueries({ queryKey: ['admin', 'users'] }); setEditing(null); },
    onError: (e) => toast.error((e as Error).message),
  });
  const manage = can(PERMISSIONS.USER_MANAGE);
  return (
    <>
      <AdminHeader title="Users & roles" description="Assign roles and suspend accounts. Only a super admin can grant admin roles." />
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Search name or email" />
        <Select value={role} onChange={(e) => setRole(e.target.value as RoleKey | '')} aria-label="Role" className="w-auto">
          <option value="">All roles</option>{ROLE_KEYS.map((r) => <option key={r} value={r}>{r}</option>)}
        </Select>
      </div>
      {list.isLoading ? <Skeleton className="h-96" /> : !list.data?.items.length ? <EmptyState title="No users found" /> : (
        <Table>
          <THead><TR><TH>User</TH><TH>Roles</TH><TH>Status</TH><TH>Businesses</TH><TH>Last login</TH>{manage && <TH className="w-12"><span className="sr-only">Actions</span></TH>}</TR></THead>
          <TBody>
            {list.data.items.map((u) => (
              <TR key={u.id}>
                <TD><p className="font-medium">{u.name}</p><p className="text-xs text-ink-muted">{u.email}</p></TD>
                <TD><div className="flex flex-wrap gap-1">{u.roles.map((r) => <Badge key={r} tone={r.includes('ADMIN') ? 'brand' : 'neutral'}>{r}</Badge>)}</div></TD>
                <TD>{u.status === 'ACTIVE' ? <Badge tone="success">active</Badge> : <Badge tone="danger">suspended</Badge>}</TD>
                <TD>{u.businessCount}</TD>
                <TD className="text-sm text-ink-muted">{u.lastLoginAt ? formatDate(u.lastLoginAt, locale) : '—'}</TD>
                {manage && (
                  <TD className="text-right">
                    {u.id === me?.id ? <span className="px-2 text-xs text-ink-muted">You</span> : (
                      <RowMenu label={`Actions for ${u.email}`} title={u.email} attention={u.status === 'SUSPENDED'} actions={[
                        { kind: 'item', label: 'Edit roles…', icon: ShieldCheck, tone: 'primary', onSelect: () => setEditing(u) },
                        { kind: 'item', label: 'Copy email', icon: Copy, onSelect: () => { void navigator.clipboard.writeText(u.email).then(() => toast.success('Email copied')); } },
                        { kind: 'link', label: 'Send email', icon: Mail, href: `mailto:${u.email}`, external: true },
                        { kind: 'separator' },
                        u.status === 'ACTIVE'
                          ? { kind: 'item', label: 'Suspend account…', icon: Ban, tone: 'danger', onSelect: () => { if (window.confirm(`Suspend ${u.email}? They will be signed out and unable to log in.`)) update.mutate({ id: u.id, body: { status: 'SUSPENDED' } }); } }
                          : { kind: 'item', label: 'Reactivate account', icon: UserCheck, onSelect: () => { if (window.confirm(`Reactivate ${u.email}?`)) update.mutate({ id: u.id, body: { status: 'ACTIVE' } }); } },
                      ]} />
                    )}
                  </TD>
                )}
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      <ListPager meta={list.data?.meta} onPage={list.setPage} />
      <RolesDialog user={editing} onClose={() => setEditing(null)} onSave={(roles) => editing && update.mutate({ id: editing.id, body: { roles } })} pending={update.isPending} superAdmin={!!me?.roles.includes('SUPER_ADMIN')} />
      {can(PERMISSIONS.ROLE_MANAGE) && <RolePermissions />}
    </>
  );
}

function RolesDialog({ user, onClose, onSave, pending, superAdmin }: { user: AdminUser | null; onClose: () => void; onSave: (r: RoleKey[]) => void; pending: boolean; superAdmin: boolean }) {
  const [roles, setRoles] = React.useState<RoleKey[]>([]);
  React.useEffect(() => setRoles(user?.roles ?? []), [user]);
  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Edit roles" description={user?.email}>
        <div className="space-y-2">
          {ROLE_KEYS.map((r) => {
            const locked = !superAdmin && (r === 'ADMIN' || r === 'SUPER_ADMIN');
            return <Checkbox key={r} label={`${r}${locked ? ' (super admin only)' : ''}`} disabled={locked} checked={roles.includes(r)} onChange={() => setRoles((x) => (x.includes(r) ? x.filter((y) => y !== r) : [...x, r]))} />;
          })}
        </div>
        <div className="mt-6 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!roles.length} loading={pending} onClick={() => onSave(roles)}>Save roles</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function RolePermissions() {
  const qc = useQueryClient();
  const roles = useQuery({ queryKey: ['admin', 'roles'], queryFn: () => api.get<RoleRow[]>('/admin/roles') });
  const perms = useQuery({ queryKey: ['admin', 'permissions'], queryFn: () => api.get<PermissionRow[]>('/admin/permissions') });
  const save = useMutation({
    mutationFn: ({ key, permissions }: { key: string; permissions: string[] }) => api.send('PUT', `/admin/roles/${key}/permissions`, { permissions }),
    onSuccess: () => { toast.success('Role permissions saved'); qc.invalidateQueries({ queryKey: ['admin', 'roles'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  if (!roles.data || !perms.data) return null;
  const editable = roles.data.filter((r) => r.key !== 'SUPER_ADMIN');
  return (
    <Card className="mt-10">
      <CardHeader><CardTitle>Role permissions</CardTitle><p className="text-sm text-ink-muted">Super admin always has every permission. Changes apply within 5 minutes (permission cache).</p></CardHeader>
      <CardBody className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr><th className="py-2 pr-4 text-left font-medium">Permission</th>{editable.map((r) => <th key={r.key} className="px-2 py-2 text-center text-xs font-medium">{r.key}<br /><span className="font-normal text-ink-muted">{r._count.users} users</span></th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {perms.data.map((p) => (
              <tr key={p.key}>
                <td className="py-1.5 pr-4"><code className="text-xs">{p.key}</code>{p.description && <p className="text-xs text-ink-muted">{p.description}</p>}</td>
                {editable.map((r) => {
                  const has = r.permissions.some((x) => x.permission.key === p.key);
                  return (
                    <td key={r.key} className="text-center">
                      <input type="checkbox" className="size-4 accent-brand-600" aria-label={`${r.key}: ${p.key}`} checked={has} disabled={save.isPending}
                        onChange={() => {
                          const next = has ? r.permissions.map((x) => x.permission.key).filter((k) => k !== p.key) : [...r.permissions.map((x) => x.permission.key), p.key];
                          save.mutate({ key: r.key, permissions: next });
                        }} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </CardBody>
    </Card>
  );
}
