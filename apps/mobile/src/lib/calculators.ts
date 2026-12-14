import type { MaterialCommunityIcons } from '@expo/vector-icons';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

/** One recognisable icon per calculator shown (same meaning as the website); unknown slugs get a generic one. */
const ICONS: Record<string, IconName> = {
  'hotel-bottles': 'bed-outline',
  'coffee-shop-cups': 'cup-outline',
};
export const calculatorIcon = (slug: string): IconName => ICONS[slug] ?? 'calculator-variant-outline';

/** "Plastic Bottle Calculator" → "Plastic Bottle" for compact cards (other languages are left as they are). */
export const shortCalcName = (name: string) => name.replace(/\s+calculator$/i, '');

/** Soft colour per calculator for the illustrated tiles (same palette as the website's calculator cards). */
const THEMES: Record<string, { bg: string; fg: string }> = {
  'hotel-bottles': { bg: '#cffafe', fg: '#0f766e' },
  'coffee-shop-cups': { bg: '#ffedd5', fg: '#9a3412' },
};
export const calculatorTheme = (slug: string) => THEMES[slug] ?? { bg: '#dcefe2', fg: '#1f5a37' };
