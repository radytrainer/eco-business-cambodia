import type { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ArticleType } from '@eco/shared-types';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

/** Tabs shown on the Tips screen, with one icon per content type. */
export const TIP_TABS: { type: ArticleType; icon: IconName }[] = [
  { type: 'GUIDE', icon: 'book-open-page-variant-outline' },
  { type: 'ARTICLE', icon: 'newspaper-variant-outline' },
  { type: 'VIDEO', icon: 'play-circle-outline' },
  { type: 'INFOGRAPHIC', icon: 'chart-box-outline' },
];
export const typeIcon = (t: ArticleType): IconName => TIP_TABS.find((x) => x.type === t)?.icon ?? 'leaf';
