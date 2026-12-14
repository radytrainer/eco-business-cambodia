import type { PartnerDto } from '@eco/shared-types';
import { cn } from '@/lib/utils';

/**
 * The organisations behind the platform, each as a card: logo (same height, centred) and its public role.
 * The original owner's attribution always comes first (Decision D3), then partners in admin order.
 */
export function PartnerLogos({ attribution, partners, locale, className }: { attribution: PartnerDto[]; partners: PartnerDto[]; locale: string; className?: string }) {
  const all = [...attribution, ...partners].filter((p) => p.logoUrl);
  if (!all.length) return null;
  // A quiet, standard partner strip: role label above each logo, logos at one height, thin dividers between.
  return (
    <ul className={cn('flex items-stretch justify-center divide-x divide-line', className)}>
      {all.map((p) => {
        const role = locale === 'km' ? p.roleKm ?? p.roleEn : p.roleEn;
        const inner = (
          <>
            {role && <span className="text-[10px] leading-tight font-medium tracking-[0.08em] text-ink-muted uppercase">{role}</span>}
            <span className="mt-auto flex h-8 max-w-full items-center sm:h-10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.logoUrl} alt={p.name} className="max-h-full w-auto max-w-full object-contain sm:max-w-[150px]" loading="lazy" />
            </span>
          </>
        );
        const item = 'flex h-full flex-col items-center gap-2 rounded-md px-2 py-1 text-center no-underline sm:px-8';
        return (
          <li key={p.id} className="my-2 min-w-0 flex-1 sm:flex-none">
            {p.url ? (
              <a href={p.url} target="_blank" rel="noopener noreferrer" title={p.name} className={cn(item, 'opacity-90 transition-opacity hover:opacity-100')}>{inner}</a>
            ) : <div className={item} title={p.name}>{inner}</div>}
          </li>
        );
      })}
    </ul>
  );
}
