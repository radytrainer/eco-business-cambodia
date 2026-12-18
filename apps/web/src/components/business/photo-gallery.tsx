'use client';
import * as D from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, Expand, Images, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface GalleryPhoto {
  id: string;
  url: string;
  alt: string;
  caption?: string | null;
}

/** Photos shown on the page itself; the rest are reached through the viewer. */
const MAX_TILES = 5;

/** Grid and first-tile classes by number of tiles, so that no layout leaves an empty cell. */
const LAYOUTS: Record<number, { grid: string; first: string; tile: string }> = {
  1: { grid: 'grid-cols-1', first: 'aspect-[3/2] sm:aspect-[2/1]', tile: '' },
  2: { grid: 'grid-cols-2', first: 'aspect-[4/3]', tile: 'aspect-[4/3]' },
  3: { grid: 'grid-cols-2 sm:aspect-[9/4] sm:grid-cols-3 sm:grid-rows-2', first: 'col-span-2 aspect-[3/2] sm:row-span-2 sm:aspect-auto', tile: 'aspect-[3/2] sm:aspect-auto' },
  4: { grid: 'grid-cols-3 sm:aspect-[2/1] sm:grid-cols-4 sm:grid-rows-3', first: 'col-span-3 aspect-[3/2] sm:row-span-3 sm:aspect-auto', tile: 'aspect-[4/3] sm:aspect-auto' },
  5: { grid: 'grid-cols-2 sm:aspect-[5/2] sm:grid-cols-4 sm:grid-rows-2', first: 'col-span-2 aspect-[3/2] sm:row-span-2 sm:aspect-auto', tile: 'aspect-[3/2] sm:aspect-auto' },
};

export function PhotoGallery({ photos, title }: { photos: GalleryPhoto[]; title: string }) {
  const t = useTranslations('business');
  const [start, setStart] = React.useState<number | null>(null);
  const opener = React.useRef<HTMLElement | null>(null);
  const tiles = photos.slice(0, MAX_TILES);
  const hidden = photos.length - tiles.length;
  const layout = LAYOUTS[tiles.length];
  if (!layout) return null;

  const open = (i: number) => (e: React.MouseEvent<HTMLElement>) => {
    opener.current = e.currentTarget;
    setStart(i);
  };

  return (
    <section id="photos" className="scroll-mt-32">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="text-xl">{t('photos')}</h2>
        {photos.length > 1 && (
          <button type="button" onClick={open(0)} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-medium text-ink hover:bg-sand-50">
            <Images className="size-4 text-brand-700" aria-hidden />
            {t('photosViewAll', { count: photos.length })}
          </button>
        )}
      </div>

      <ul className={cn('grid gap-2 sm:gap-3', layout.grid)}>
        {tiles.map((p, i) => {
          const more = hidden > 0 && i === tiles.length - 1;
          return (
            <li key={p.id} className={cn('relative min-h-0 min-w-0', i === 0 ? layout.first : layout.tile)}>
              <button type="button" onClick={open(i)} aria-label={t('photoOpen', { number: i + 1, total: photos.length })} className="group absolute inset-0 cursor-pointer overflow-hidden rounded-xl bg-sand-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={p.alt} loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
                {more ? (
                  <span className="absolute inset-0 grid place-items-center bg-black/55 text-2xl font-semibold text-white">+{hidden + 1}</span>
                ) : (
                  <span className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/15" aria-hidden>
                    <span className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                      <Expand className="size-4" />
                    </span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <D.Root open={start !== null} onOpenChange={(o) => !o && setStart(null)}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-[1000] bg-black" />
          <D.Content
            aria-describedby={undefined}
            className="fixed inset-0 z-[1001] text-white outline-none"
            onCloseAutoFocus={(e) => { e.preventDefault(); opener.current?.focus(); }}
          >
            <Viewer photos={photos} title={title} start={start ?? 0} onClose={() => setStart(null)} />
          </D.Content>
        </D.Portal>
      </D.Root>
    </section>
  );
}

const roundButton = 'grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white/10 text-white hover:bg-white/25 focus-visible:outline-white';

/** Full-screen viewer. The photos sit in a scroll-snap row, so swiping on a phone is the browser's own scrolling. */
function Viewer({ photos, title, start, onClose }: { photos: GalleryPhoto[]; title: string; start: number; onClose: () => void }) {
  const t = useTranslations('business');
  const [index, setIndex] = React.useState(start);
  const track = React.useRef<HTMLUListElement>(null);
  const thumbs = React.useRef<HTMLUListElement>(null);
  const current = React.useRef(start); // photo to keep in place when the window is resized or the phone is turned
  const width = React.useRef(0);
  const last = photos.length - 1;

  React.useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const align = () => {
      width.current = el.clientWidth;
      el.scrollTo({ left: current.current * el.clientWidth, behavior: 'instant' });
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    thumbs.current?.children[index]?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [index]);

  const go = (i: number) => {
    const el = track.current;
    if (!el || i < 0 || i > last) return;
    current.current = i;
    setIndex(i);
    el.scrollTo({ left: i * el.clientWidth, behavior: 'instant' });
  };

  const onScroll = () => {
    const el = track.current;
    if (!el || el.clientWidth !== width.current) return; // mid-resize: the observer puts the photo back
    const i = Math.min(last, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)));
    current.current = i;
    setIndex(i);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last }[e.key];
    if (target === undefined) return;
    e.preventDefault();
    go(target);
  };

  const caption = photos[index]?.caption;

  return (
    <div className="flex h-dvh flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" onKeyDown={onKeyDown}>
      <div className="flex items-center gap-3 px-3 py-3 sm:px-5">
        <D.Title className="min-w-0 flex-1 truncate text-base font-medium text-white">{title}</D.Title>
        <p className="text-sm text-white/80 tabular-nums" aria-live="polite">
          <span aria-hidden>{index + 1} / {photos.length}</span>
          <span className="sr-only">{t('photoPosition', { number: index + 1, total: photos.length })}</span>
        </p>
        <D.Close className={roundButton} aria-label={t('photoClose')}><X className="size-5" aria-hidden /></D.Close>
      </div>

      <div className="relative min-h-0 flex-1">
        <ul ref={track} onScroll={onScroll} className="flex h-full snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overflow-y-hidden overscroll-x-contain [&::-webkit-scrollbar]:hidden">
          {photos.map((p, i) => (
            <li key={p.id} aria-hidden={i !== index} className="grid h-full w-full shrink-0 snap-center snap-always grid-rows-[minmax(0,1fr)] place-items-center px-2 sm:px-20" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={p.alt} loading={Math.abs(i - index) <= 1 ? 'eager' : 'lazy'} className="max-h-full max-w-full rounded-lg object-contain" />
            </li>
          ))}
        </ul>
        {photos.length > 1 && (
          <>
            {/* aria-disabled, not disabled: a disabled button would lose the focus and with it the arrow keys. */}
            <button type="button" onClick={() => go(index - 1)} aria-disabled={index === 0} aria-label={t('photoPrevious')} className={cn(roundButton, 'absolute top-1/2 left-4 hidden -translate-y-1/2 aria-disabled:cursor-default aria-disabled:opacity-30 sm:grid')}><ChevronLeft className="size-6" aria-hidden /></button>
            <button type="button" onClick={() => go(index + 1)} aria-disabled={index === last} aria-label={t('photoNext')} className={cn(roundButton, 'absolute top-1/2 right-4 hidden -translate-y-1/2 aria-disabled:cursor-default aria-disabled:opacity-30 sm:grid')}><ChevronRight className="size-6" aria-hidden /></button>
          </>
        )}
      </div>

      {caption && <p className="mx-auto max-w-prose px-4 pt-3 text-center text-sm text-white/90">{caption}</p>}

      {photos.length > 1 && (
        <ul ref={thumbs} className="mx-auto flex max-w-full gap-2 overflow-x-auto px-4 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {photos.map((p, i) => (
            <li key={p.id} className="shrink-0">
              <button type="button" onClick={() => go(i)} aria-current={i === index} aria-label={t('photoOpen', { number: i + 1, total: photos.length })} className={cn('block h-12 w-16 cursor-pointer overflow-hidden rounded-md transition-opacity focus-visible:outline-white sm:h-14 sm:w-20', i === index ? 'ring-2 ring-white' : 'opacity-50 hover:opacity-100')}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" loading="lazy" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
