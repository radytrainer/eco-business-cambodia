import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const badge = cva('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium [&_svg]:size-3.5', {
  variants: {
    tone: {
      neutral: 'bg-sand-100 text-ink-muted',
      brand: 'bg-brand-50 text-brand-800 ring-1 ring-brand-200',
      success: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
      warning: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
      danger: 'bg-red-50 text-red-800 ring-1 ring-red-200',
      info: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export function Badge({ className, tone, ...p }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge>) {
  return <span className={cn(badge({ tone }), className)} {...p} />;
}

const STATUS_TONE: Record<string, VariantProps<typeof badge>['tone']> = {
  DRAFT: 'neutral', SUBMITTED: 'warning', PUBLISHED: 'success', REJECTED: 'danger', ARCHIVED: 'neutral',
  PENDING: 'warning', APPROVED: 'success', OPEN: 'warning', IN_REVIEW: 'info', RESOLVED: 'success', DISMISSED: 'neutral',
  ACTIVE: 'success', SUSPENDED: 'danger', SCHEDULED: 'info',
};
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{label ?? status.replace(/_/g, ' ').toLowerCase()}</Badge>;
}
