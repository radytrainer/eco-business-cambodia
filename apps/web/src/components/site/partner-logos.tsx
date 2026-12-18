import type { PartnerDto } from '@eco/shared-types';
import { cn } from '@/lib/utils';

/**
 * The organisations behind the platform, one white card each: logo, public role and name.
 * The original owner's attribution always comes first (Decision D3), then partners in admin order.
 * Phones show compact rows (logo left, text right); larger screens show centred cards.
 */
export function PartnerLogos({ attribution, partners, locale, className }: { attribution: PartnerDto[]; partners: PartnerDto[]; locale: string; className?: string }) {
  const all = [...attribution, ...partners].filter((p) => p.logoUrl);
  if (!all.length) return null;
  const card = 'flex h-full items-center gap-4 rounded-lg border border-line bg-white px-4 py-3 no-underline sm:flex-col sm:gap-4 sm:px-5 sm:py-5 sm:text-center';
  return (
    <ul className={cn('flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center lg:gap-4', className)}>
      {all.map((p) => {
        const role = locale === 'km' ? p.roleKm ?? p.roleEn : p.roleEn;
        // "Organisation — explanation": the card shows the organisation, the logo's alt text keeps the full credit.
        const name = p.name.split(' — ')[0]!;
        const inner = (
          <>
            {/* One box for every logo: wide logos are limited by width and round ones by height, so they look equally large. */}
            <span className="flex h-12 w-28 shrink-0 items-center justify-center sm:h-16 sm:w-40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.logoUrl} alt={name === p.name ? '' : p.name} className="max-h-full max-w-full object-contain" loading="lazy" />
            </span>
            <span className="min-w-0">
              {role && <span className="block text-xs font-medium text-brand-700">{role}</span>}
              <span className={cn('block text-sm leading-snug font-medium text-ink', role && 'mt-0.5')}>{name}</span>
            </span>
          </>
        );
        return (
          <li key={p.id} className="sm:w-44 md:w-56 lg:w-72">
            {p.url ? (
              <a href={p.url} target="_blank" rel="noopener noreferrer" className={cn(card, 'transition hover:border-brand-300 hover:shadow-card')}>{inner}</a>
            ) : <div className={card}>{inner}</div>}
          </li>
        );
      })}
    </ul>
  );
}
