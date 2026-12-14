'use client';
import { BadgeCheck, ChevronRight, Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import * as React from 'react';
import type { CategoryDto, MapMarkerDto } from '@eco/shared-types';
import { EcoMap } from '.';
import { CategoryIcon } from '@/components/business/category-icon';
import { cn, localized } from '@/lib/utils';

const LIST_LIMIT = 80; // places listed beside the map; more means "zoom in"

/**
 * Map page: a side panel (search, categories with counts, verified switch, places in the visible area)
 * next to a full-height map. On phones the panel becomes a search box and a row of category chips.
 */
export function MapExplorer({ categories, locale }: { categories: CategoryDto[]; locale: string }) {
  const t = useTranslations();
  const [selected, setSelected] = React.useState<string[]>([]);
  const [verified, setVerified] = React.useState(false);
  const [q, setQ] = React.useState('');
  const [query, setQuery] = React.useState('');
  const [markers, setMarkers] = React.useState<MapMarkerDto[]>([]);
  const [focus, setFocus] = React.useState<{ id: string; nonce: number } | null>(null);
  React.useEffect(() => { const id = setTimeout(() => setQuery(q.trim()), 350); return () => clearTimeout(id); }, [q]);

  const bySlug = React.useMemo(() => new Map(categories.map((c) => [c.slug, c])), [categories]);
  const categoryLabel = React.useCallback((slug: string) => { const c = bySlug.get(slug); return c ? localized(c, locale) : slug; }, [bySlug, locale]);
  const shown = [...categories].filter((c) => (c.businessCount ?? 0) > 0).sort((a, b) => (b.businessCount ?? 0) - (a.businessCount ?? 0));
  const toggle = (slug: string) => setSelected((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]));
  const filtered = selected.length > 0 || verified || !!query;
  const clear = () => { setSelected([]); setVerified(false); setQ(''); };
  const list = [...markers].sort((a, b) => a.name.localeCompare(b.name)).slice(0, LIST_LIMIT);

  const searchBox = (id: string) => (
    <div className="relative">
      <label htmlFor={id} className="sr-only">{t('map.searchPlaceholder')}</label>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
      <input id={id} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('map.searchPlaceholder')}
        className="h-11 w-full rounded-xl border border-line bg-white pr-9 pl-9 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20" />
      {q && <button type="button" onClick={() => setQ('')} aria-label={t('common.clear')} className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-muted hover:bg-sand-100"><X className="size-4" /></button>}
    </div>
  );

  const verifiedSwitch = (
    <button type="button" role="switch" aria-checked={verified} onClick={() => setVerified((v) => !v)}
      className="flex w-full items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5 text-left text-sm">
      <BadgeCheck className="size-5 text-brand-600" aria-hidden />
      <span className="flex-1 font-medium text-ink">{t('directory.verifiedOnly')}</span>
      <span className={cn('relative h-6 w-10 rounded-full transition', verified ? 'bg-brand-600' : 'bg-sand-200')}>
        <span className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', verified ? 'left-[1.125rem]' : 'left-0.5')} />
      </span>
    </button>
  );

  return (
    <div className="flex h-[calc(100dvh-4rem)] min-h-[560px] flex-col lg:flex-row">
      {/* Side panel (desktop) */}
      <aside className="hidden w-[380px] shrink-0 flex-col overflow-y-auto overscroll-contain border-r border-line bg-sand-50 [scrollbar-gutter:stable] [scrollbar-width:thin] lg:flex" aria-label={t('map.title')}>
        <div className="space-y-4 border-b border-line p-5">
          <div>
            <h1 className="text-2xl leading-tight">{t('map.title')}</h1>
            <p className="mt-1 text-sm text-ink-muted">{t('map.subtitle')}</p>
          </div>
          {searchBox('map-q')}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">{t('map.categories')}</p>
              {filtered && <button type="button" onClick={clear} className="text-xs font-medium text-brand-700 hover:underline">{t('map.clear')}</button>}
            </div>
            <ul className="grid grid-cols-2 gap-1.5" role="group" aria-label={t('map.categories')}>
              {shown.map((c) => {
                const on = selected.includes(c.slug);
                return (
                  <li key={c.slug}>
                    <button type="button" aria-pressed={on} onClick={() => toggle(c.slug)} title={localized(c, locale)}
                      className={cn('flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition', on ? 'border-transparent text-white' : 'border-line bg-white text-ink hover:border-brand-300')}
                      style={on ? { background: c.color } : undefined}>
                      <span className="grid size-6 shrink-0 place-items-center rounded-md" style={on ? { background: 'rgba(255,255,255,0.2)' } : { background: `${c.color}1f`, color: c.color }}>
                        <CategoryIcon icon={c.icon} className="size-3.5" />
                      </span>
                      <span className="line-clamp-2 min-w-0 flex-1 leading-tight font-medium">{localized(c, locale)}</span>
                      <span className={cn('shrink-0 tabular-nums', on ? 'text-white/80' : 'text-ink-muted')}>{c.businessCount}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          {verifiedSwitch}
        </div>
        {/* Places in the visible area */}
        <div className="flex flex-1 flex-col">
          <div className="sticky top-0 z-10 border-b border-line/60 bg-sand-50/95 px-5 pt-4 pb-2 backdrop-blur">
            <p className="text-sm font-semibold text-ink" aria-live="polite">{t('map.inView', { n: markers.length })}</p>
            <p className="text-xs text-ink-muted">{markers.length > LIST_LIMIT ? t('map.zoomIn') : t('map.listHint')}</p>
          </div>
          <ul className="space-y-1.5 px-3 pt-2 pb-4">
            {list.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => setFocus({ id: m.id, nonce: Date.now() })}
                  className={cn('group flex w-full items-center gap-3 rounded-xl border bg-white px-3 py-2.5 text-left transition hover:border-brand-300 hover:shadow-card', focus?.id === m.id ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-line')}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full text-white" style={{ background: m.color }}><CategoryIcon icon={m.icon} className="size-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-sm font-semibold text-ink">
                      <span className="truncate">{m.name}</span>{m.isVerified && <BadgeCheck className="size-3.5 shrink-0 text-brand-600" aria-label={t('common.verified')} />}
                    </span>
                    <span className="block truncate text-xs text-ink-muted">{categoryLabel(m.categorySlug)}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink-muted transition group-hover:translate-x-0.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Phone: search + category chips above the map */}
      <div className="space-y-2 border-b border-line bg-white p-3 lg:hidden">
        <h1 className="sr-only">{t('map.title')}</h1>
        {searchBox('map-q-m')}
        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
          <button type="button" aria-pressed={verified} onClick={() => setVerified((v) => !v)}
            className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium', verified ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink')}>
            <BadgeCheck className="size-3.5" aria-hidden />{t('common.verified')}
          </button>
          {shown.map((c) => {
            const on = selected.includes(c.slug);
            return (
              <button key={c.slug} type="button" aria-pressed={on} onClick={() => toggle(c.slug)}
                className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium', on ? 'border-transparent text-white' : 'border-line bg-white text-ink')}
                style={on ? { background: c.color } : undefined}>
                <span style={on ? undefined : { color: c.color }}><CategoryIcon icon={c.icon} className="size-3.5" /></span>{localized(c, locale)}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-ink-muted" aria-live="polite">{t('map.inView', { n: markers.length })}</p>
      </div>

      <div className="relative min-h-0 min-w-0 flex-1">
        <EcoMap locale={locale} className="h-full w-full" category={selected.length ? selected : undefined} verified={verified || undefined}
          q={query || undefined} onMarkersChange={setMarkers} focus={focus} categoryLabel={categoryLabel} />
      </div>
    </div>
  );
}
