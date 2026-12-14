import { BedDouble, Calculator, Coffee, CupSoda, Milk, Package, Recycle, ShoppingBag, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** One recognisable icon per calculator; unknown slugs fall back to a generic calculator. */
const ICONS: Record<string, LucideIcon> = {
  'plastic-bottles': Milk,
  'coffee-cups': Coffee,
  'plastic-bags': ShoppingBag,
  'waste-reduction': Recycle,
  'reusable-packaging': Package,
  'hotel-bottles': BedDouble,
  'coffee-shop-cups': CupSoda,
};

export function calculatorIcon(slug: string): LucideIcon {
  return ICONS[slug] ?? Calculator;
}

/** Soft colour per calculator for the illustrated tiles on the hub (background gradient + icon colour). */
const THEMES: Record<string, { bg: string; fg: string }> = {
  'plastic-bottles': { bg: 'from-sky-100 to-sky-200', fg: 'text-sky-700' },
  'coffee-cups': { bg: 'from-amber-100 to-orange-200', fg: 'text-amber-800' },
  'plastic-bags': { bg: 'from-rose-100 to-rose-200', fg: 'text-rose-700' },
  'waste-reduction': { bg: 'from-brand-100 to-brand-200', fg: 'text-brand-800' },
  'reusable-packaging': { bg: 'from-violet-100 to-violet-200', fg: 'text-violet-700' },
  'hotel-bottles': { bg: 'from-cyan-100 to-teal-200', fg: 'text-teal-700' },
  'coffee-shop-cups': { bg: 'from-orange-100 to-amber-200', fg: 'text-orange-800' },
};

export function calculatorTheme(slug: string) {
  return THEMES[slug] ?? { bg: 'from-brand-50 to-brand-100', fg: 'text-brand-700' };
}

/** Rounded icon tile used on cards and the calculator header. */
export function CalculatorIconTile({ slug, size = 'md', className }: { slug: string; size?: 'md' | 'lg'; className?: string }) {
  const Icon = calculatorIcon(slug);
  return (
    <span
      aria-hidden
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100',
        size === 'lg' ? 'size-14 [&_svg]:size-7' : 'size-11 [&_svg]:size-5',
        className,
      )}
    >
      <Icon />
    </span>
  );
}
