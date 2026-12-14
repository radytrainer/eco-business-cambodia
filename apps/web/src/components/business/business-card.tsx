import { BadgeCheck, MapPin, Navigation } from 'lucide-react';
import type { BusinessCardDto } from '@eco/shared-types';
import { Link } from '@/i18n/navigation';
import { localized } from '@/lib/utils';
import { CategoryIcon } from './category-icon';

/**
 * Listing card: photo (or the category colour) with the category and verified badges on it,
 * the logo overlapping the photo's corner, then name, short description and location.
 * The whole card is one link.
 */
export function BusinessCard({ b, locale, labels }: { b: BusinessCardDto; locale: string; labels: { verified: string; featured: string; distance?: string } }) {
  const cat = b.primaryCategory;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-white shadow-card transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-pop">
      <div className="relative h-40 overflow-hidden" style={{ background: `linear-gradient(135deg, ${cat.color}2e, ${cat.color}0d)` }}>
        {b.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.coverUrl} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" loading="lazy" />
        ) : (
          <div className="grid h-full place-items-center" style={{ color: cat.color }}>
            <CategoryIcon icon={cat.icon} className="size-12 opacity-50" />
          </div>
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          <span className="inline-flex max-w-[70%] items-center gap-1.5 truncate rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold shadow-sm" style={{ color: cat.color }}>
            <CategoryIcon icon={cat.icon} className="size-3.5 shrink-0" />
            <span className="truncate">{localized(cat, locale)}</span>
          </span>
          <span className="flex flex-col items-end gap-1">
            {b.isFeatured && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">{labels.featured}</span>}
            {b.isVerified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
                <BadgeCheck className="size-3.5" aria-hidden />{labels.verified}
              </span>
            )}
          </span>
        </div>
      </div>
      {b.logoUrl && (
        <span className="absolute top-[8.25rem] left-4 grid size-12 place-items-center overflow-hidden rounded-xl border-2 border-white bg-white shadow-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={b.logoUrl} alt="" className="size-full object-contain p-0.5" loading="lazy" />
        </span>
      )}
      <div className={b.logoUrl ? 'flex flex-1 flex-col px-4 pt-7 pb-4' : 'flex flex-1 flex-col p-4'}>
        <h3 className="text-base leading-snug">
          <Link href={`/business/${b.slug}`} className="text-ink no-underline after:absolute after:inset-0 group-hover:text-brand-700">
            {b.name}
          </Link>
        </h3>
        {b.shortDescription && <p className="mt-1.5 line-clamp-2 text-sm text-ink-muted">{b.shortDescription}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 text-xs text-ink-muted">
          {b.province && (
            <span className="inline-flex min-w-0 items-center gap-1"><MapPin className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{[localized(b.district, locale), localized(b.province, locale)].filter(Boolean).join(', ')}</span></span>
          )}
          {labels.distance && <span className="inline-flex items-center gap-1 font-medium text-brand-700"><Navigation className="size-3.5" aria-hidden />{labels.distance}</span>}
        </div>
      </div>
    </article>
  );
}
