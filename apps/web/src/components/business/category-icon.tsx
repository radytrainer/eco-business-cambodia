import { Bed, Box, Utensils, Droplet, Leaf, Package, Recycle, Repeat, Sprout, Trash2, Users, Wrench, type LucideIcon } from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  recycle: Recycle, package: Package, wrench: Wrench, leaf: Leaf, box: Box, repeat: Repeat, users: Users,
  trash: Trash2, coffee: Utensils, // restaurants & cafes: fork and knife reads as "food", a cup read as "drinks only"
  sprout: Sprout, bed: Bed, droplet: Droplet,
};

export function CategoryIcon({ icon, className }: { icon: string; className?: string }) {
  const Icon = ICONS[icon] ?? Leaf;
  return <Icon className={className} aria-hidden />;
}

/** SVG path data for map markers (kept in sync with ICONS above, simplified). */
export const iconFor = (icon: string) => ICONS[icon] ?? Leaf;
