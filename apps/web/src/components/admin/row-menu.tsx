'use client';
import * as DM from '@radix-ui/react-dropdown-menu';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import * as React from 'react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

export type RowAction =
  | { kind: 'item'; label: string; icon: LucideIcon; onSelect: () => void; tone?: 'primary' | 'danger'; hidden?: boolean }
  | { kind: 'link'; label: string; icon: LucideIcon; href: string; external?: boolean; hidden?: boolean }
  | { kind: 'separator'; hidden?: boolean };

/** "⋯" button with a list of actions for one table row. Hidden actions and stray separators are dropped. */
export function RowMenu({ label, title, actions, attention }: { label: string; title?: string; actions: RowAction[]; attention?: boolean }) {
  const visible = actions.filter((a) => !a.hidden).filter((a, i, arr) => a.kind !== 'separator' || (i > 0 && i < arr.length - 1 && arr[i - 1]!.kind !== 'separator'));
  const item = 'flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-sm text-ink no-underline outline-none data-[highlighted]:bg-sand-100 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-ink-muted';
  return (
    <DM.Root modal={false}>
      <DM.Trigger
        aria-label={label}
        className="relative inline-flex size-9 items-center justify-center rounded-lg border border-transparent text-ink-muted outline-none hover:border-line hover:bg-sand-50 hover:text-ink focus-visible:ring-2 focus-visible:ring-brand-500 data-[state=open]:border-line data-[state=open]:bg-sand-100 data-[state=open]:text-ink"
      >
        <MoreHorizontal className="size-5" />
        {attention && <span className="absolute top-1 right-1 size-2 rounded-full bg-warning ring-2 ring-white" aria-hidden />}
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="end" sideOffset={6} className="z-[1100] max-w-72 min-w-56 rounded-xl border border-line bg-white p-1.5 shadow-pop">
          {title && <DM.Label className="truncate px-3 pt-1 pb-2 text-xs font-medium text-ink-muted">{title}</DM.Label>}
          {visible.map((a, i) => {
            if (a.kind === 'separator') return <DM.Separator key={i} className="my-1 h-px bg-line" />;
            const Icon = a.icon;
            if (a.kind === 'link') {
              return (
                <DM.Item key={i} asChild className={item}>
                  {a.external ? <a href={a.href} target="_blank" rel="noopener"><Icon />{a.label}</a> : <Link href={a.href}><Icon />{a.label}</Link>}
                </DM.Item>
              );
            }
            return (
              <DM.Item key={i} onSelect={a.onSelect}
                className={cn(item, a.tone === 'primary' && 'font-medium text-brand-800 [&_svg]:text-brand-700', a.tone === 'danger' && 'text-danger data-[highlighted]:bg-danger/5 [&_svg]:text-danger')}>
                <Icon />{a.label}
              </DM.Item>
            );
          })}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
