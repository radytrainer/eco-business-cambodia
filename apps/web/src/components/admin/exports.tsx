'use client';
import { Download } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { AdminHeader, downloadProtected } from './admin-shell';

const ENTITIES = [
  ['businesses', 'Businesses', 'All non-deleted listings with category, location, contact details and status.'],
  ['users', 'Users', 'Accounts with roles and status (no passwords or tokens).'],
  ['reports', 'Reports', 'Visitor reports of incorrect information.'],
] as const;

export function AdminExports() {
  const [busy, setBusy] = React.useState<string | null>(null);
  async function go(entity: string, format: 'csv' | 'xlsx') {
    setBusy(entity + format);
    try {
      await downloadProtected(`/admin/export/${entity}?format=${format}`, `${entity}-${new Date().toISOString().slice(0, 10)}.${format}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <AdminHeader title="Exports" description="Downloads are logged in the audit log. Exports contain personal data: store and share them securely." />
      <div className="grid gap-4 md:grid-cols-3">
        {ENTITIES.map(([key, label, desc]) => (
          <Card key={key}>
            <CardHeader><CardTitle>{label}</CardTitle><p className="text-sm text-ink-muted">{desc}</p></CardHeader>
            <CardBody className="flex gap-2">
              <Button variant="outline" size="sm" loading={busy === key + 'csv'} onClick={() => go(key, 'csv')}><Download />CSV</Button>
              <Button variant="outline" size="sm" loading={busy === key + 'xlsx'} onClick={() => go(key, 'xlsx')}><Download />Excel</Button>
            </CardBody>
          </Card>
        ))}
      </div>
    </>
  );
}
