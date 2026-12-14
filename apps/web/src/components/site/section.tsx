import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';

export function SectionHeader({ title, href, linkLabel, description }: { title: string; href?: string; linkLabel?: string; description?: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-2xl">{title}</h2>
        {description && <p className="mt-1 text-ink-muted">{description}</p>}
      </div>
      {href && (
        <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand-700 no-underline hover:underline">
          {linkLabel}<ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}
