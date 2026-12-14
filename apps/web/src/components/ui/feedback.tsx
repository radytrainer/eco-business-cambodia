import { AlertTriangle, CheckCircle2, Info, Inbox, XCircle } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

const TONES = {
  info: { cls: 'border-sky-200 bg-sky-50 text-sky-900', Icon: Info },
  success: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-900', Icon: CheckCircle2 },
  warning: { cls: 'border-amber-200 bg-amber-50 text-amber-900', Icon: AlertTriangle },
  danger: { cls: 'border-red-200 bg-red-50 text-red-900', Icon: XCircle },
};

export function Alert({ tone = 'info', title, children, className }: { tone?: keyof typeof TONES; title?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  const { cls, Icon } = TONES[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-md border p-3 text-sm', cls, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="space-y-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action, icon: Icon = Inbox }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line bg-sand-50 px-6 py-12 text-center">
      <Icon className="mb-3 size-8 text-ink-muted" aria-hidden />
      <p className="font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-sand-100', className)} aria-hidden />;
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center p-8 text-ink-muted">
      <span className="size-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  );
}
