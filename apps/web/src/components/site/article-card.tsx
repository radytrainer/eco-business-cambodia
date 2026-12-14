import { BookOpen, Image as ImageIcon, Play } from 'lucide-react';
import type { ArticleCardDto } from '@eco/shared-types';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { formatDate, cn } from '@/lib/utils';
import { videoThumbnail } from '@/lib/video';

export function ArticleCard({ a, locale, typeLabel }: { a: ArticleCardDto; locale: string; typeLabel: string }) {
  const isVideo = a.type === 'VIDEO';
  const isInfographic = a.type === 'INFOGRAPHIC';
  const image = a.coverUrl ?? (isVideo ? videoThumbnail(a.mediaUrl) : null);
  const Fallback = isVideo ? Play : isInfographic ? ImageIcon : BookOpen;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-lg border border-line bg-white shadow-card transition hover:shadow-pop">
      <div className={cn('relative grid place-items-center overflow-hidden bg-brand-50', isInfographic ? 'h-56 bg-sand-50' : 'aspect-video')}>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className={cn('h-full w-full transition duration-300 group-hover:scale-[1.03]', isInfographic ? 'object-contain p-2' : 'object-cover')} loading="lazy" />
        ) : (
          <Fallback className="size-8 text-brand-400" aria-hidden />
        )}
        {isVideo && image && (
          <span className="absolute inset-0 grid place-items-center bg-ink/10 transition group-hover:bg-ink/25" aria-hidden>
            <span className="grid size-12 place-items-center rounded-full bg-white/95 text-brand-700 shadow-pop"><Play className="ml-0.5 size-5 fill-current" /></span>
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Badge tone="brand">{typeLabel}</Badge>
          {a.categoryName && <span className="text-xs font-medium text-ink-muted">{a.categoryName}</span>}
          {a.publishedAt && <span className="text-xs text-ink-muted">· {formatDate(a.publishedAt, locale)}</span>}
        </div>
        <h3 className="text-base leading-snug">
          <Link href={`/learn/${a.slug}`} className="text-ink no-underline after:absolute after:inset-0 hover:text-brand-700">{a.title}</Link>
        </h3>
        {a.excerpt && <p className="mt-1.5 line-clamp-2 text-sm text-ink-muted">{a.excerpt}</p>}
        {a.sourceName && !isInfographic && <p className="mt-auto pt-3 text-xs text-ink-muted">{a.sourceName}</p>}
      </div>
    </article>
  );
}
