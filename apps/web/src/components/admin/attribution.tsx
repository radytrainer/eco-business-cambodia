'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { PARTNER_KINDS, PERMISSION_STATUSES, PERMISSIONS, type PartnerKind, type PermissionStatus } from '@eco/shared-types';
import { partnerUpsertSchema } from '@eco/validation';
import { api } from '@/lib/api-client';
import { useAuth } from '@/components/providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { AdminHeader } from './admin-shell';

interface PartnerRow { id: string; name: string; kind: PartnerKind; logoUrl: string | null; logoMedia: { url: string } | null; url: string | null; roleEn: string | null; roleKm: string | null; sortOrder: number; isActive: boolean; locked: boolean; permissionStatus: PermissionStatus; notes: string | null }

export function AdminAttribution() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const partners = useQuery({ queryKey: ['admin', 'partners'], queryFn: () => api.get<PartnerRow[]>('/admin/partners') });
  const canAttr = can(PERMISSIONS.ATTRIBUTION_MANAGE);
  const del = useMutation({
    mutationFn: (id: string) => api.send('DELETE', `/admin/partners/${id}`),
    onSuccess: () => { toast.success('Removed'); qc.invalidateQueries({ queryKey: ['admin', 'partners'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const toggle = useMutation({
    mutationFn: (p: PartnerRow) => api.send('PATCH', `/admin/partners/${p.id}`, { isActive: !p.isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'partners'] }),
    onError: (e) => toast.error((e as Error).message),
  });
  // Public caption under the logo (EN + KM), e.g. "Development partner".
  const caption = useMutation({
    mutationFn: ({ p, roleEn, roleKm }: { p: PartnerRow; roleEn: string | null; roleKm: string | null }) => api.send('PATCH', `/admin/partners/${p.id}`, { roleEn, roleKm }),
    onSuccess: () => { toast.success('Caption saved'); qc.invalidateQueries({ queryKey: ['admin', 'partners'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const editCaption = (p: PartnerRow) => {
    const en = window.prompt(`Caption under the ${p.name} logo (English)`, p.roleEn ?? '');
    if (en === null) return;
    const km = window.prompt(`Caption (Khmer)`, p.roleKm ?? '');
    if (km === null) return;
    caption.mutate({ p, roleEn: en.trim() || null, roleKm: km.trim() || null });
  };
  return (
    <>
      <AdminHeader title="Attribution, partners & settings" description="Footer logos, partner logos and site-wide text." />
      <Alert tone="info" title="Original owner attribution is protected" className="mb-6">
        Rows marked with a lock (the original site owner&apos;s logo and credit) can only be changed by a super admin with the attribution permission, and every change is audited. Do not remove ownership information without documented authorisation.
      </Alert>
      {partners.isLoading ? <Skeleton className="h-64" /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {partners.data?.map((p) => {
            const protectedRow = p.locked || p.kind === 'OWNER_ATTRIBUTION';
            const editable = !protectedRow || canAttr;
            const logo = p.logoMedia?.url ?? p.logoUrl;
            return (
              <Card key={p.id} className={p.isActive ? '' : 'opacity-60'}>
                <CardBody className="space-y-3">
                  <div className="flex h-16 items-center justify-center rounded-md bg-sand-50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {logo ? <img src={logo} alt={p.name} className="max-h-12 w-auto" /> : <span className="text-xs text-ink-muted">No logo</span>}
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <div><p className="font-medium">{p.name}</p>{p.roleEn && <p className="text-xs font-medium text-brand-700">{p.roleEn}{p.roleKm ? <span lang="km" className="text-ink-muted"> · {p.roleKm}</span> : null}</p>}<p className="text-xs text-ink-muted">{p.kind.replace('_', ' ').toLowerCase()} · order {p.sortOrder}</p></div>
                    {protectedRow && <Lock className="size-4 text-ink-muted" aria-label="Protected" />}
                  </div>
                  <div className="flex flex-wrap gap-1"><Badge tone={['OWNED', 'TRANSFERRED', 'LICENSED'].includes(p.permissionStatus) ? 'success' : 'warning'}>{p.permissionStatus.toLowerCase()}</Badge>{!p.isActive && <Badge>hidden</Badge>}</div>
                  {editable && (
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => toggle.mutate(p)}>{p.isActive ? 'Hide' : 'Show'}</Button>
                      <Button size="sm" variant="ghost" onClick={() => editCaption(p)}>Caption</Button>
                      {!protectedRow && <Button size="sm" variant="ghost" className="text-danger" onClick={() => { if (window.confirm(`Remove ${p.name}?`)) del.mutate(p.id); }}><Trash2 />Remove</Button>}
                    </div>
                  )}
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <NewPartner canAttr={canAttr} />
        {can(PERMISSIONS.SETTINGS_MANAGE) && <SiteSettings />}
      </div>
    </>
  );
}

function NewPartner({ canAttr }: { canAttr: boolean }) {
  const qc = useQueryClient();
  const empty = { name: '', kind: 'PARTNER' as PartnerKind, logoUrl: '', url: '', roleEn: '', roleKm: '', sortOrder: '10', permissionStatus: 'PERMISSION_NEEDED' as PermissionStatus, notes: '' };
  const [f, setF] = React.useState(empty);
  const [logoMediaId, setLogoMediaId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const create = useMutation({
    mutationFn: (b: unknown) => api.send('POST', '/admin/partners', b),
    onSuccess: () => { toast.success('Logo added'); setF(empty); setLogoMediaId(null); qc.invalidateQueries({ queryKey: ['admin', 'partners'] }); },
    onError: (e) => setError((e as Error).message),
  });
  return (
    <Card>
      <CardHeader><CardTitle>Add a logo</CardTitle><p className="text-sm text-ink-muted">All active logos appear in the footer band “Behind this platform” and on the About page, with their caption. The original owner always comes first.</p></CardHeader>
      <CardBody>
        <form className="space-y-3" onSubmit={(e) => {
          e.preventDefault();
          const body = { name: f.name, kind: f.kind, logoMediaId, logoUrl: f.logoUrl || null, url: f.url || null, roleEn: f.roleEn || null, roleKm: f.roleKm || null, sortOrder: Number(f.sortOrder) || 0, permissionStatus: f.permissionStatus, notes: f.notes || null };
          const p = partnerUpsertSchema.safeParse(body);
          if (!p.success) return setError(p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n'));
          if (!logoMediaId && !f.logoUrl) return setError('Upload a logo or give a logo URL');
          setError(null);
          create.mutate(body);
        }}>
          {error && <Alert tone="danger"><span className="whitespace-pre-line">{error}</span></Alert>}
          <Field id="pn-name" label="Organisation name" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="pn-kind" label="Kind"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as PartnerKind })}>{PARTNER_KINDS.filter((k) => canAttr || k !== 'OWNER_ATTRIBUTION').map((k) => <option key={k} value={k}>{k}</option>)}</Select></Field>
            <Field id="pn-perm" label="Logo usage permission"><Select value={f.permissionStatus} onChange={(e) => setF({ ...f, permissionStatus: e.target.value as PermissionStatus })}>{PERMISSION_STATUSES.map((k) => <option key={k}>{k}</option>)}</Select></Field>
          </div>
          <Field id="pn-logo" label="Logo file" help={logoMediaId ? 'Uploaded ✓' : 'PNG/SVG-like logos work best on a light background'}>
            <Input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try { const m = await api.media.upload(file, file.name, f.name); setLogoMediaId(m.id); } catch (err) { setError((err as Error).message); }
            }} />
          </Field>
          <Field id="pn-logourl" label="…or logo URL / static path" help="e.g. /attribution/partner-logo.svg"><Input value={f.logoUrl} onChange={(e) => setF({ ...f, logoUrl: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="pn-role" label="Caption (English)" help="Shown under the logo, e.g. Development partner"><Input value={f.roleEn} maxLength={120} onChange={(e) => setF({ ...f, roleEn: e.target.value })} /></Field>
            <Field id="pn-role-km" label="Caption (Khmer)"><Input lang="km" value={f.roleKm} maxLength={120} onChange={(e) => setF({ ...f, roleKm: e.target.value })} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_100px]">
            <Field id="pn-url" label="Website"><Input type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></Field>
            <Field id="pn-order" label="Order"><Input type="number" min={0} value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: e.target.value })} /></Field>
          </div>
          <Field id="pn-notes" label="Internal notes" help="e.g. where the permission was granted"><Textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          <Button type="submit" loading={create.isPending}><Plus />Add logo</Button>
        </form>
      </CardBody>
    </Card>
  );
}

function SiteSettings() {
  const qc = useQueryClient();
  const s = useQuery({ queryKey: ['settings', 'public'], queryFn: () => api.settings.public() });
  const [f, setF] = React.useState<{ siteName: string; copyrightText: string; attributionNote: string; contactEmail: string; facebook: string; instagram: string; youtube: string; telegram: string } | null>(null);
  React.useEffect(() => {
    if (s.data && !f) setF({ siteName: s.data.siteName, copyrightText: s.data.copyrightText, attributionNote: s.data.attributionNote ?? '', contactEmail: s.data.contactEmail ?? '', facebook: s.data.social.facebook ?? '', instagram: s.data.social.instagram ?? '', youtube: s.data.social.youtube ?? '', telegram: s.data.social.telegram ?? '' });
  }, [s.data, f]);
  const save = useMutation({
    mutationFn: (b: unknown) => api.send('PUT', '/admin/settings', b),
    onSuccess: () => { toast.success('Settings saved'); qc.invalidateQueries({ queryKey: ['settings'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  if (!f) return <Skeleton className="h-80" />;
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value }) });
  const o = (v: string) => v.trim() || null;
  return (
    <Card>
      <CardHeader><CardTitle>Site settings</CardTitle></CardHeader>
      <CardBody>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate({ siteName: f.siteName, copyrightText: f.copyrightText, attributionNote: o(f.attributionNote), contactEmail: o(f.contactEmail), social: { facebook: o(f.facebook), instagram: o(f.instagram), youtube: o(f.youtube), telegram: o(f.telegram) } }); }}>
          <Field id="st-name" label="Site name"><Input {...bind('siteName')} /></Field>
          <Field id="st-copy" label="Copyright line" help="Keep the original owner's copyright notice unless there is documented authorisation to change it."><Input {...bind('copyrightText')} /></Field>
          <Field id="st-note" label="Attribution note"><Textarea rows={2} {...bind('attributionNote')} /></Field>
          <Field id="st-email" label="Public contact email"><Input type="email" {...bind('contactEmail')} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="st-fb" label="Facebook"><Input type="url" {...bind('facebook')} /></Field>
            <Field id="st-ig" label="Instagram"><Input type="url" {...bind('instagram')} /></Field>
            <Field id="st-yt" label="YouTube"><Input type="url" {...bind('youtube')} /></Field>
            <Field id="st-tg" label="Telegram"><Input type="url" {...bind('telegram')} /></Field>
          </div>
          <Button type="submit" loading={save.isPending}>Save settings</Button>
        </form>
      </CardBody>
    </Card>
  );
}
