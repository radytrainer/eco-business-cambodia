'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, MapPin, Search } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { LocationPicker } from '@/components/map';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { Input, Label } from '@/components/ui/form';
import { api } from '@/lib/api-client';

export interface NeedsPin {
  id: string; slug: string; status: 'SUBMITTED' | 'PUBLISHED'; name: string; address: string | null; category: string; province: { nameEn: string; slug: string };
  latitude: number; longitude: number; phone: string | null; website: string | null; facebook: string | null;
  sourceTable: string; sourceId: string;
}

/** Cambodia bounds, the same as the API's. */
const inCambodia = (lat: number, lng: number) => lat >= 9.5 && lat <= 14.8 && lng >= 102.3 && lng <= 107.7;

/**
 * Reads coordinates pasted by an administrator: "11.5564, 104.9282", or a Google Maps link
 * (".../@11.5564,104.9282,17z", "...!3d11.5564!4d104.9282", "...?q=11.5564,104.9282").
 */
export function parseCoordinates(text: string): { lat: number; lng: number } | null {
  const t = text.trim();
  const pick = (a: string, b: string) => {
    const lat = Number(a), lng = Number(b);
    return Number.isFinite(lat) && Number.isFinite(lng) && inCambodia(lat, lng) ? { lat: +lat.toFixed(6), lng: +lng.toFixed(6) } : null;
  };
  const num = '(-?\\d{1,3}(?:\\.\\d+)?)';
  const patterns = [new RegExp(`!3d${num}!4d${num}`), new RegExp(`@${num},${num}`), new RegExp(`[?&](?:q|query|ll)=${num},\\s*${num}`), new RegExp(`^${num}\\s*[,\\s]\\s*${num}$`)];
  for (const p of patterns) {
    const m = t.match(p);
    if (m) return pick(m[1], m[2]);
  }
  return null;
}

/** Old-site listings without an exact location: placed at the province centre and hidden until a pin is set. */
export function NeedsPinPanel() {
  const q = useQuery({ queryKey: ['admin', 'needs-pin'], queryFn: () => api.get<NeedsPin[]>('/admin/businesses/needs-pin') });
  const [open, setOpen] = React.useState<NeedsPin | null>(null);

  if (q.isLoading) return <Skeleton className="mb-8 h-40" />;
  if (q.isError) return <Alert tone="danger" className="mb-8">{(q.error as Error).message}</Alert>;
  if (!q.data?.length) return null;

  return (
    <section className="mb-8" aria-labelledby="needs-pin-h">
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle id="needs-pin-h" className="flex items-center gap-2"><MapPin className="size-5 text-brand-700" aria-hidden />Listings waiting for a map pin <Badge tone="warning">{q.data.length}</Badge></CardTitle>
            <p className="mt-1 text-sm text-ink-muted">The old site had no exact location for these, so they sit at the centre of their district or province. Most are not in the directory yet. Find the place, set the pin, and publish.</p>
          </div>
        </CardHeader>
        <CardBody className="p-0">
          <ul className="divide-y divide-line">
            {q.data.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{b.name}{b.status === 'PUBLISHED' && <Badge tone="success" className="ml-2">published</Badge>}</p>
                  <p className="text-sm text-ink-muted">{b.category} · {b.province.nameEn}{b.address ? ` · ${b.address}` : ''}</p>
                </div>
                <Button size="sm" onClick={() => setOpen(b)}><MapPin aria-hidden />Set pin</Button>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        {open && <PinDialog key={open.id} b={open} onDone={() => setOpen(null)} />}
      </Dialog>
    </section>
  );
}

export function PinDialog({ b, onDone }: { b: NeedsPin; onDone: () => void }) {
  const qc = useQueryClient();
  const [pos, setPos] = React.useState<{ lat: number; lng: number } | null>(null);
  const [paste, setPaste] = React.useState('');
  const [pasteError, setPasteError] = React.useState<string | null>(null);
  const save = useMutation({
    mutationFn: (publish: boolean) => api.send('PATCH', `/admin/businesses/${b.id}/location`, { latitude: pos!.lat, longitude: pos!.lng, publish }),
    onSuccess: (_d, publish) => {
      toast.success(publish ? `${b.name} is now in the directory` : `Pin saved for ${b.name}`);
      qc.invalidateQueries({ queryKey: ['admin'] });
      onDone();
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const search = encodeURIComponent(`${b.name} ${b.address ?? ''} ${b.province.nameEn} Cambodia`.replace(/\s+/g, ' ').trim());
  const links = [
    { href: `https://www.google.com/maps/search/?api=1&query=${search}`, label: 'Search on Google Maps' },
    b.facebook && { href: b.facebook, label: 'Facebook page' },
    b.website && { href: b.website, label: 'Website' },
  ].filter((x): x is { href: string; label: string } => !!x);

  function applyPaste() {
    const c = parseCoordinates(paste);
    if (!c) return setPasteError('Paste coordinates like "11.5564, 104.9282" or a Google Maps link to a place in Cambodia.');
    setPasteError(null);
    setPos(c);
  }

  return (
    <DialogContent title={`Set the pin: ${b.name}`} description={`${b.category} · ${b.province.nameEn}`} className="max-w-3xl">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {links.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-sm no-underline hover:bg-sand-50">
              {l.label === 'Search on Google Maps' ? <Search className="size-4" aria-hidden /> : <ExternalLink className="size-4" aria-hidden />}{l.label}
            </a>
          ))}
        </div>
        <div>
          <Label htmlFor="pin-paste">Paste coordinates or a Google Maps link</Label>
          <div className="mt-1 flex gap-2">
            <Input id="pin-paste" value={paste} onChange={(e) => setPaste(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyPaste(); } }} placeholder="11.5564, 104.9282" aria-invalid={!!pasteError} aria-describedby={pasteError ? 'pin-paste-error' : undefined} />
            <Button type="button" variant="outline" onClick={applyPaste}>Use</Button>
          </div>
          {pasteError && <p id="pin-paste-error" className="mt-1 text-sm text-danger">{pasteError}</p>}
        </div>
        <div>
          <p className="mb-1 text-sm text-ink-muted">…or click the map, then drag the pin to the exact entrance.</p>
          <LocationPicker lat={pos?.lat} lng={pos?.lng} onChange={(lat, lng) => setPos({ lat, lng })} />
          <p className="mt-2 text-sm" aria-live="polite">{pos ? <>Pin: <code>{pos.lat}, {pos.lng}</code></> : <span className="text-ink-muted">No pin yet (now at the centre of {b.province.nameEn}).</span>}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          {b.status === 'PUBLISHED' ? (
            <Button disabled={!pos} loading={save.isPending} onClick={() => save.mutate(false)}>Save pin</Button>
          ) : (<>
          <Button variant="outline" disabled={!pos} loading={save.isPending && save.variables === false} onClick={() => save.mutate(false)}>Save pin only</Button>
          <Button disabled={!pos} loading={save.isPending && save.variables === true} onClick={() => save.mutate(true)}>Save pin &amp; publish</Button>
          </>)}
        </div>
      </div>
    </DialogContent>
  );
}
