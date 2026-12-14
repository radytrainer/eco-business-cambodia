import { BedDouble, Leaf, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { CATEGORY_GROUPS, CATEGORY_GROUP_SLUGS, type CategoryGroup } from '@eco/shared-types';

/** Visual identity for the three directory groups (Food & Drink, Accommodation, Eco-Businesses). */
export const CATEGORY_GROUP_ICON: Record<CategoryGroup, LucideIcon> = {
  FOOD_DRINK: UtensilsCrossed,
  ACCOMMODATION: BedDouble,
  ECO_BUSINESS: Leaf,
};

export const CATEGORY_GROUP_TINT: Record<CategoryGroup, string> = {
  FOOD_DRINK: 'bg-amber-100 text-amber-800',
  ACCOMMODATION: 'bg-sky-100 text-sky-800',
  ECO_BUSINESS: 'bg-brand-100 text-brand-800',
};

export const GROUP_LINKS = CATEGORY_GROUPS.map((g) => ({ group: g, slug: CATEGORY_GROUP_SLUGS[g], href: `/directory?group=${CATEGORY_GROUP_SLUGS[g]}` }));

/** Splits categories into the three groups, keeping the original order inside each group. */
export function groupCategories<T extends { group?: CategoryGroup | null }>(items: T[]) {
  return CATEGORY_GROUPS.map((g) => ({ group: g, items: items.filter((c) => (c.group ?? 'ECO_BUSINESS') === g) })).filter((x) => x.items.length > 0);
}
