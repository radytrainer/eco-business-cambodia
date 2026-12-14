import type { MaterialCommunityIcons } from '@expo/vector-icons';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

/** One recognisable icon per calculator (same meaning as the website); unknown slugs get a generic one. */
const ICONS: Record<string, IconName> = {
  'plastic-bottles': 'bottle-soda-outline',
  'coffee-cups': 'coffee-outline',
  'plastic-bags': 'shopping-outline',
  'waste-reduction': 'recycle',
  'reusable-packaging': 'package-variant-closed',
  'hotel-bottles': 'bed-outline',
  'coffee-shop-cups': 'cup-outline',
};
export const calculatorIcon = (slug: string): IconName => ICONS[slug] ?? 'calculator-variant-outline';

/** "Plastic Bottle Calculator" → "Plastic Bottle" for compact cards (other languages are left as they are). */
export const shortCalcName = (name: string) => name.replace(/\s+calculator$/i, '');

/** Soft colour per calculator for the illustrated tiles (same palette as the website's calculator cards). */
const THEMES: Record<string, { bg: string; fg: string }> = {
  'plastic-bottles': { bg: '#dbeafe', fg: '#0369a1' },
  'coffee-cups': { bg: '#fdecc8', fg: '#92400e' },
  'plastic-bags': { bg: '#ffe0e6', fg: '#be123c' },
  'waste-reduction': { bg: '#dcefe2', fg: '#1f5a37' },
  'reusable-packaging': { bg: '#ede4fe', fg: '#6d28d9' },
  'hotel-bottles': { bg: '#cffafe', fg: '#0f766e' },
  'coffee-shop-cups': { bg: '#ffedd5', fg: '#9a3412' },
};
export const calculatorTheme = (slug: string) => THEMES[slug] ?? { bg: '#dcefe2', fg: '#1f5a37' };
