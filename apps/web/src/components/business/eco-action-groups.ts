import { BedDouble, Droplets, Package, PackageX, Recycle, ShoppingBag, Users, UtensilsCrossed, Zap, type LucideIcon } from 'lucide-react';
import { ECO_ACTION_GROUPS, type EcoActionGroup } from '@eco/shared-types';

/** Icon per eco-action group; shared by the profile, the owner form, the directory filter and admin. */
export const ECO_GROUP_ICON: Record<EcoActionGroup, LucideIcon> = {
  ENERGY: Zap,
  WATER: Droplets,
  PLASTIC: PackageX,
  TAKEAWAY: ShoppingBag,
  DINING: UtensilsCrossed,
  ROOMS: BedDouble,
  PRODUCTS: Package,
  WASTE: Recycle,
  COMMUNITY: Users,
};

/** A colour per group so each area is recognisable at a glance (same values as the mobile app). */
export const ECO_GROUP_COLOR: Record<EcoActionGroup, string> = {
  ENERGY: '#c27803', WATER: '#1f7fbf', PLASTIC: '#0f766e', TAKEAWAY: '#c2410c', DINING: '#a0522d',
  ROOMS: '#7a5c99', PRODUCTS: '#8a6d3b', WASTE: '#2f7d4f', COMMUNITY: '#4a6fa5',
};

/** Group items by eco-action group in display order, dropping empty groups. */
export function groupEcoActions<T extends { group: EcoActionGroup }>(items: T[]): [EcoActionGroup, T[]][] {
  return ECO_ACTION_GROUPS.map((g) => [g, items.filter((i) => i.group === g)] as [EcoActionGroup, T[]]).filter(([, list]) => list.length > 0);
}
