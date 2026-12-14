import { BookOpen, Building2, Hammer, Image as ImageIcon, PlayCircle, type LucideIcon } from 'lucide-react';
import type { ArticleType } from '@eco/shared-types';

/** Environmental Info menu, in the old site's order. */
export const LEARN_SECTIONS: { type: ArticleType; icon: LucideIcon; tint: string }[] = [
  { type: 'ARTICLE', icon: BookOpen, tint: 'bg-brand-100 text-brand-800' },
  { type: 'VIDEO', icon: PlayCircle, tint: 'bg-rose-100 text-rose-800' },
  { type: 'INFOGRAPHIC', icon: ImageIcon, tint: 'bg-sky-100 text-sky-800' },
  { type: 'GUIDE', icon: Hammer, tint: 'bg-amber-100 text-amber-800' },
  { type: 'RESOURCE', icon: Building2, tint: 'bg-violet-100 text-violet-800' },
];
