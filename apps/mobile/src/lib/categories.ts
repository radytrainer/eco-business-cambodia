import type { MaterialCommunityIcons } from '@expo/vector-icons';
import type { CategoryDto, CategoryGroup } from '@eco/shared-types';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

/** Category icons are stored as Lucide names (used by the website); map them to the closest mobile icon. */
const ICONS: Record<string, IconName> = {
  recycle: 'recycle', package: 'package-variant', box: 'package-variant-closed', wrench: 'wrench', leaf: 'leaf',
  repeat: 'repeat', users: 'account-group', trash: 'trash-can-outline', coffee: 'silverware-fork-knife', sprout: 'sprout',
  bed: 'bed', droplet: 'water', store: 'storefront-outline', utensils: 'silverware-fork-knife', shirt: 'tshirt-crew',
  bike: 'bike', sun: 'white-balance-sunny', 'shopping-bag': 'shopping-outline', home: 'home-outline', heart: 'heart-outline',
};
export const categoryIcon = (icon: string | null | undefined): IconName => (icon && ICONS[icon]) || 'leaf';

export const GROUP_ICON: Record<CategoryGroup, IconName> = { FOOD_DRINK: 'silverware-fork-knife', ACCOMMODATION: 'bed', ECO_BUSINESS: 'leaf' };
export const GROUP_COLOR: Record<CategoryGroup, string> = { FOOD_DRINK: '#a0522d', ACCOMMODATION: '#7a5c99', ECO_BUSINESS: '#2f7d4f' };

/** A light tint of a category colour for icon backgrounds (#rrggbb + alpha). */
export const tint = (hex: string, alpha = '1f') => (/^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${alpha}` : '#2f7d4f1f');

export const localizedName = (c: Pick<CategoryDto, 'nameEn' | 'nameKm'>, locale: 'en' | 'km') => (locale === 'km' && c.nameKm ? c.nameKm : c.nameEn);
