import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Works with links (SSR pages) or callbacks (client tables). */
export function Pagination({ page, totalPages, hrefFor, onPage, labels }: { page: number; totalPages: number; hrefFor?: (p: number) => string; onPage?: (p: number) => void; labels: { prev: string; next: string; page: (p: number, t: number) => string } }) {
  if (totalPages <= 1) return null;
  const item = (p: number, children: React.ReactNode, aria: string, disabled: boolean) => {
    const cls = cn('inline-flex h-9 items-center gap-1 rounded-md border border-line px-3 text-sm', disabled ? 'pointer-events-none opacity-40' : 'hover:bg-sand-50');
    if (hrefFor) return <a href={hrefFor(p)} aria-label={aria} aria-disabled={disabled} className={cls}>{children}</a>;
    return <button type="button" onClick={() => onPage?.(p)} aria-label={aria} disabled={disabled} className={cls}>{children}</button>;
  };
  return (
    <nav className="flex items-center justify-between gap-4 pt-4" aria-label="Pagination">
      {item(page - 1, <><ChevronLeft className="size-4" />{labels.prev}</>, labels.prev, page <= 1)}
      <span className="text-sm text-ink-muted">{labels.page(page, totalPages)}</span>
      {item(page + 1, <>{labels.next}<ChevronRight className="size-4" /></>, labels.next, page >= totalPages)}
    </nav>
  );
}
