'use client';
import { BadgeCheck, Check, ChevronDown, LayoutGrid, Leaf, LocateFixed, Map as MapIcon, MapPin, Recycle, Search, SlidersHorizontal, Tags, Wrench, X, type LucideIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { createPortal as ReactDOMPortal } from 'react-dom';
import { toast } from 'sonner';
import { CATEGORY_GROUP_SLUGS, categoryGroupFromSlug, type CategoryDto, type EcoActionDto, type ProvinceDto, type TaxonomyItemDto } from '@eco/shared-types';
import { CATEGORY_GROUP_ICON, groupCategories } from './category-groups';
import { groupEcoActions } from './eco-action-groups';
import { usePathname, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Checkbox, Input, Label, Select } from '@/components/ui/form';
import { cn, localized } from '@/lib/utils';

export interface FilterData {
  categories: CategoryDto[];
  provinces: ProvinceDto[];
  services: TaxonomyItemDto[];
  materials: TaxonomyItemDto[];
  ecoActions: EcoActionDto[];
  /** Listings per directory group; ALL is the whole directory. */
  groupCounts?: Partial<Record<'ALL' | 'FOOD_DRINK' | 'ACCOMMODATION' | 'ECO_BUSINESS', number>>;
}

type ListKey = 'category' | 'services' | 'materials' | 'ecoActions';

/** All filter state lives in the URL, so results are shareable and server-rendered (SEO). */
export function DirectoryFilters({ data, fixedCategory, total }: { data: FilterData; fixedCategory?: string; total: number }) {
  const t = useTranslations('directory');
  const tc = useTranslations('common');
  const te = useTranslations('ecoActions');
  const tg = useTranslations('groups');
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState(sp.get('q') ?? '');
  const [pending, startTransition] = React.useTransition();

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) (v === null || v === '' ? next.delete(k) : next.set(k, v));
    next.delete('page');
    startTransition(() => router.push(`${pathname}?${next.toString()}`, { scroll: false }));
  };
  const listParam = (k: string) => (sp.get(k) ?? '').split(',').filter(Boolean);
  const toggleList = (k: string, v: string) => {
    const cur = new Set(listParam(k));
    if (cur.has(v)) cur.delete(v);
    else cur.add(v);
    update({ [k]: [...cur].join(',') || null });
  };
  // "Clear all" resets filters but keeps the chosen group tab and the list/map view.
  const clearAll = (keepLocation = false) => {
    const keep = new URLSearchParams();
    for (const k of ['group', 'view', ...(keepLocation ? ['province', 'district', 'lat', 'lng', 'radiusKm', 'q'] : [])]) if (sp.get(k)) keep.set(k, sp.get(k)!);
    startTransition(() => router.push(keep.size ? `${pathname}?${keep.toString()}` : pathname));
  };

  const group = categoryGroupFromSlug(sp.get('group') ?? undefined);
  const groupOf = (slug: string) => data.categories.find((c) => c.slug === slug)?.group ?? 'ECO_BUSINESS';
  /** Switching group drops categories that belong to another group, so the two never contradict. */
  const selectGroup = (g: typeof group) => {
    const keepCats = listParam('category').filter((c) => !g || groupOf(c) === g);
    update({ group: g ? CATEGORY_GROUP_SLUGS[g] : null, category: keepCats.join(',') || null });
  };
  const visibleCategories = group ? data.categories.filter((c) => (c.group ?? 'ECO_BUSINESS') === group) : data.categories;

  const province = data.provinces.find((p) => p.slug === sp.get('province'));
  const district = province?.districts?.find((d) => d.slug === sp.get('district'));
  const view = sp.get('view') === 'map' ? 'map' : 'list';
  const hasGeo = sp.has('lat') && sp.has('lng');
  const verified = sp.get('verified') === 'true';
  const radius = sp.get('radiusKm') ?? '10';

  const catOption = (c: CategoryDto): OptionItem => ({ value: c.slug, label: localized(c, locale), color: c.color });
  const options: Record<ListKey, OptionItem[]> = {
    category: data.categories.map(catOption),
    services: data.services.map((s) => ({ value: s.slug, label: localized(s, locale) })),
    materials: data.materials.map((m) => ({ value: m.slug, label: localized(m, locale) })),
    ecoActions: (data.ecoActions ?? []).map((a) => ({ value: a.slug, label: localized(a, locale) })),
  };
  const selected: Record<ListKey, string[]> = { category: listParam('category'), services: listParam('services'), materials: listParam('materials'), ecoActions: listParam('ecoActions') };
  const locationCount = (province ? 1 : 0) + (district ? 1 : 0) + (hasGeo ? 1 : 0);
  // Location lives in the search bar, so the sidebar/drawer count leaves it out.
  const activeCount = selected.category.length + selected.services.length + selected.materials.length + selected.ecoActions.length + (verified ? 1 : 0);

  const useMyLocation = () => {
    if (!navigator.geolocation) return toast.error(t('locationDenied'));
    navigator.geolocation.getCurrentPosition(
      // "Near me" replaces the province/district filter, so the two never conflict.
      (p) => update({ lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5), radiusKm: '10', sort: 'distance', province: null, district: null }),
      () => toast.error(t('locationDenied')),
      { timeout: 10_000 },
    );
  };
  const clearLocation = () => update({ province: null, district: null, lat: null, lng: null, radiusKm: null, sort: sp.get('sort') === 'distance' ? null : sp.get('sort') });
  const stopNearMe = () => update({ lat: null, lng: null, radiusKm: null, sort: sp.get('sort') === 'distance' ? null : sp.get('sort') });

  /** Rendered twice (desktop sidebar + mobile drawer), so ids get a prefix to stay unique. */
  const renderPanel = (p: string) => (
    <div className={cn(pending && 'opacity-70 transition-opacity')}>
      <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
        <p className="flex items-center gap-2 text-base font-semibold text-ink">
          <SlidersHorizontal className="size-4 text-ink-muted" aria-hidden />{t('filters')}
        </p>
        {activeCount > 0 && (
          <button type="button" onClick={() => clearAll(true)} className="rounded text-sm font-medium text-brand-700 hover:underline">
            {t('clearAll')} ({activeCount})
          </button>
        )}
      </div>

      <div className="divide-y divide-line">
        {!fixedCategory && (
          <FilterSection id={`${p}-category`} icon={Tags} title={t('category')} count={selected.category.length}>
            {group ? (
              <OptionList id={`${p}-category`} legend={t('category')} options={visibleCategories.map(catOption)} selected={selected.category} onToggle={(v) => toggleList('category', v)} />
            ) : (
              // No group chosen: show categories under their group headings instead of one mixed list.
              <div className="space-y-3">
                {groupCategories(data.categories).map(({ group: g, items }) => (
                  <OptionList key={g} id={`${p}-category-${g}`} legend={tg(g)} showLegend options={items.map(catOption)} selected={selected.category} onToggle={(v) => toggleList('category', v)} />
                ))}
              </div>
            )}
          </FilterSection>
        )}


        {options.services.length > 0 && (
          <FilterSection id={`${p}-services`} icon={Wrench} title={t('services')} count={selected.services.length} defaultOpen={selected.services.length > 0}>
            <OptionList id={`${p}-services`} legend={t('services')} options={options.services} selected={selected.services} onToggle={(v) => toggleList('services', v)} />
          </FilterSection>
        )}

        {options.materials.length > 0 && (
          <FilterSection id={`${p}-materials`} icon={Recycle} title={t('materials')} count={selected.materials.length} defaultOpen={selected.materials.length > 0}>
            <OptionList id={`${p}-materials`} legend={t('materials')} options={options.materials} selected={selected.materials} onToggle={(v) => toggleList('materials', v)} />
          </FilterSection>
        )}

        {(data.ecoActions ?? []).length > 0 && (
          <FilterSection id={`${p}-eco`} icon={Leaf} title={te('title')} count={selected.ecoActions.length} defaultOpen={selected.ecoActions.length > 0}>
            <p className="mb-2 text-xs text-ink-muted">{t('ecoActionsHint')}</p>
            <div className="space-y-3">
              {groupEcoActions(data.ecoActions).map(([group, list]) => (
                <OptionList
                  key={group}
                  id={`${p}-eco-${group}`}
                  legend={te(`group.${group}`)}
                  showLegend
                  options={list.map((a) => ({ value: a.slug, label: localized(a, locale) }))}
                  selected={selected.ecoActions}
                  onToggle={(v) => toggleList('ecoActions', v)}
                />
              ))}
            </div>
          </FilterSection>
        )}

        <FilterSection id={`${p}-trust`} icon={BadgeCheck} title={t('verification')} count={verified ? 1 : 0}>
          <Checkbox
            className={optionRow}
            checked={verified}
            onChange={(e) => update({ verified: e.target.checked ? 'true' : null })}
            label={<span className="block"><span className="block font-medium">{t('verifiedOnly')}</span><span className="block text-xs text-ink-muted">{t('verifiedHint')}</span></span>}
          />
        </FilterSection>
      </div>
    </div>
  );

  // Removable chips that summarise every active filter above the results.
  const nameOf = (k: ListKey, v: string) => options[k].find((o) => o.value === v)?.label ?? v;
  const chips: { key: string; label: string; remove: () => void }[] = [
    ...selected.category.map((v) => ({ key: `c-${v}`, label: nameOf('category', v), remove: () => toggleList('category', v) })),
    ...(province ? [{ key: 'prov', label: localized(province, locale), remove: () => update({ province: null, district: null }) }] : []),
    ...(district ? [{ key: 'dist', label: localized(district, locale), remove: () => update({ district: null }) }] : []),
    ...(hasGeo ? [{ key: 'geo', label: t('nearMeChip', { n: radius }), remove: stopNearMe }] : []),
    ...selected.services.map((v) => ({ key: `s-${v}`, label: nameOf('services', v), remove: () => toggleList('services', v) })),
    ...selected.materials.map((v) => ({ key: `m-${v}`, label: nameOf('materials', v), remove: () => toggleList('materials', v) })),
    ...selected.ecoActions.map((v) => ({ key: `e-${v}`, label: nameOf('ecoActions', v), remove: () => toggleList('ecoActions', v) })),
    ...(verified ? [{ key: 'ver', label: t('verifiedOnly'), remove: () => update({ verified: null }) }] : []),
  ];

  // Listings per group, counted by the server (a listing in two categories counts once).
  const groupCount = (g?: 'FOOD_DRINK' | 'ACCOMMODATION' | 'ECO_BUSINESS') => data.groupCounts?.[g ?? 'ALL'];
  const tabs = [
    { key: 'all', g: undefined, label: tg('all'), Icon: LayoutGrid, count: groupCount() },
    ...(['FOOD_DRINK', 'ACCOMMODATION', 'ECO_BUSINESS'] as const).map((g) => ({ key: g, g, label: tg(g), Icon: CATEGORY_GROUP_ICON[g], count: groupCount(g) })),
  ];

  return (
    <>
      {/* Group tabs: Food & Drink, Accommodation, Eco-Businesses (the old site's "Eco-Biz Directory"). */}
      {!fixedCategory && (
        <nav aria-label={tg('label')} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 [scrollbar-width:none]">
          <ul className="flex min-w-max gap-2 sm:grid sm:min-w-0 sm:grid-cols-4">
            {tabs.map(({ key, g, label, Icon, count }) => {
              const active = group === g;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => selectGroup(g)}
                    aria-pressed={active}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-sm transition',
                      active ? 'border-brand-600 bg-brand-600 text-white shadow-card' : 'border-line bg-white text-ink hover:border-brand-300 hover:bg-brand-50',
                    )}
                  >
                    <Icon className={cn('size-5 shrink-0', active ? 'text-white' : 'text-brand-700')} aria-hidden />
                    <span className="min-w-0 flex-1 font-medium whitespace-nowrap sm:truncate">{label}</span>
                    {count != null && <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums', active ? 'bg-brand-900/40 text-white' : 'bg-sand-100 text-ink-muted')}>{count}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      {/* Top bar: "what" (search) + "where" (location), then sort, view toggle */}
      <div className={cn('flex flex-col gap-3', pending && 'opacity-70')}>
        <form className="flex flex-1 flex-col gap-2 sm:flex-row" role="search" onSubmit={(e) => { e.preventDefault(); update({ q: q.trim() || null }); }}>
          <div className="flex min-w-0 flex-1 flex-col rounded-lg border border-line bg-white shadow-card focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20 sm:flex-row sm:items-stretch">
            <label htmlFor="dir-q" className="sr-only">{tc('search')}</label>
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
              <input id="dir-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tc('searchPlaceholder')} className="h-11 w-full rounded-lg bg-transparent pr-3 pl-9 text-sm outline-none" />
            </div>
            <span className="mx-0 h-px bg-line sm:my-2 sm:h-auto sm:w-px" aria-hidden />
            <LocationPicker
              data={data}
              locale={locale}
              province={province}
              district={district}
              hasGeo={hasGeo}
              radius={radius}
              update={update}
              onNearMe={useMyLocation}
              onStopNearMe={stopNearMe}
              onClear={clearLocation}
            />
          </div>
          <Button type="submit" className="h-11 px-5">{tc('search')}</Button>
        </form>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          {/* On phones the count gets its own line so Filters, sort and the view switch fit on one row. */}
          <p className="order-last w-full text-sm font-medium text-ink sm:order-none sm:mr-auto sm:w-auto" aria-live="polite">{tc('results', { count: total })}</p>
          <div>
            <Label htmlFor="dir-sort" className="sr-only">{t('sort')}</Label>
            <Select id="dir-sort" className="w-36 sm:w-44" value={sp.get('sort') ?? 'relevance'} onChange={(e) => update({ sort: e.target.value === 'relevance' ? null : e.target.value })} aria-label={t('sort')}>
              <option value="relevance">{t('sortRelevance')}</option>
              {hasGeo && <option value="distance">{t('sortDistance')}</option>}
              <option value="newest">{t('sortNewest')}</option>
              <option value="updated">{t('sortUpdated')}</option>
              <option value="name">{t('sortName')}</option>
            </Select>
          </div>
          <div className="inline-flex rounded-md border border-line p-0.5" role="group">
            <button type="button" aria-pressed={view === 'list'} onClick={() => update({ view: null })} className={cn('inline-flex items-center gap-1 rounded px-3 py-1.5 text-sm', view === 'list' ? 'bg-brand-600 text-white' : 'text-ink-muted')}><LayoutGrid className="size-4" aria-hidden /><span className="sr-only sm:not-sr-only">{tc('list')}</span></button>
            <button type="button" aria-pressed={view === 'map'} onClick={() => update({ view: 'map' })} className={cn('inline-flex items-center gap-1 rounded px-3 py-1.5 text-sm', view === 'map' ? 'bg-brand-600 text-white' : 'text-ink-muted')}><MapIcon className="size-4" aria-hidden /><span className="sr-only sm:not-sr-only">{tc('map')}</span></button>
          </div>
          <Button type="button" variant="outline" className="order-first mr-auto sm:mr-0 lg:hidden" onClick={() => setOpen(true)} aria-expanded={open}>
            <SlidersHorizontal aria-hidden />{t('filters')}
            {activeCount > 0 && <span className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">{activeCount}</span>}
          </Button>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label={t('activeFilters')} role="group">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={c.remove}
              aria-label={t('removeFilter', { label: c.label })}
              className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 py-1 pr-2 pl-3 text-sm text-brand-900 transition hover:border-brand-300 hover:bg-brand-100"
            >
              {c.label}<X className="size-3.5 text-brand-700" aria-hidden />
            </button>
          ))}
          <button type="button" onClick={() => clearAll()} className="rounded px-1 text-sm font-medium text-ink-muted hover:text-brand-700 hover:underline">{t('clearAll')}</button>
        </div>
      )}

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-[1000] bg-ink/40 lg:hidden" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label={t('filters')} className="absolute inset-y-0 right-0 flex w-[88%] max-w-sm flex-col bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-end border-b border-line px-3 py-2">
              <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label={tc('close')}><X /></Button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">{renderPanel('m')}</div>
            <div className="border-t border-line px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button className="w-full" onClick={() => setOpen(false)}>{t('apply')}</Button>
            </div>
          </div>
        </div>
      )}
      <DesktopPanelPortal>{renderPanel('d')}</DesktopPanelPortal>
    </>
  );
}

/** A titled, collapsible block of the filter panel: icon, name, active count, chevron. */
function FilterSection({ id, icon: Icon, title, count, defaultOpen = true, children }: {
  id: string; icon: LucideIcon; title: string; count: number; defaultOpen?: boolean; children: React.ReactNode;
}) {
  const t = useTranslations('directory');
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <section className="py-4" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`} className="text-sm">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-body`}
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center gap-2.5 rounded-md text-left font-semibold text-ink"
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-brand-50 text-brand-700" aria-hidden><Icon className="size-4" /></span>
          <span className="min-w-0 flex-1">{title}</span>
          {count > 0 && (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">
              {count}<span className="sr-only"> {t('selected')}</span>
            </span>
          )}
          <ChevronDown className={cn('size-4 shrink-0 text-ink-muted transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </h3>
      {open && (
        <div id={`${id}-body`} className="mt-3">
          {children}
        </div>
      )}
    </section>
  );
}

interface OptionItem { value: string; label: string; color?: string }

/** One selectable row: full-width hit area (≥36px), hover + checked tint, wraps cleanly. */
const optionRow = '-mx-2 flex w-[calc(100%+1rem)] rounded-md px-2 py-2 hover:bg-sand-100 has-[:checked]:bg-brand-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-200';
const COLLAPSED_COUNT = 6;

/** A checkbox list with "show all" instead of a nested scroll box; selected options always stay visible. */
function OptionList({ id, legend, options, selected, onToggle, showLegend }: { id: string; legend: string; options: OptionItem[]; selected: string[]; onToggle: (v: string) => void; showLegend?: boolean }) {
  const t = useTranslations('directory');
  const [expanded, setExpanded] = React.useState(false);
  const collapsible = options.length > COLLAPSED_COUNT + 1;
  const visible = !collapsible || expanded ? options : options.filter((o, i) => i < COLLAPSED_COUNT || selected.includes(o.value));

  return (
    <fieldset>
      <legend className={showLegend ? 'mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted' : 'sr-only'}>{legend}</legend>
      <div id={`${id}-list`} className="space-y-0.5">
        {visible.map((o) => (
          <Checkbox
            key={o.value}
            className={optionRow}
            checked={selected.includes(o.value)}
            onChange={() => onToggle(o.value)}
            label={
              <span className="flex items-start gap-2">
                {o.color && <span className="mt-1.5 size-2.5 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: o.color }} aria-hidden />}
                <span className="break-words">{o.label}</span>
              </span>
            }
          />
        ))}
      </div>
      {collapsible && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={`${id}-list`}
          onClick={() => setExpanded((x) => !x)}
          className="mt-1.5 inline-flex items-center gap-1 rounded text-sm font-medium text-brand-700 hover:underline"
        >
          <ChevronDown className={cn('size-4 transition-transform', expanded && 'rotate-180')} aria-hidden />
          {expanded ? t('showLess') : t('showAll', { n: options.length })}
        </button>
      )}
    </fieldset>
  );
}

/** Renders the filter panel into the sidebar slot on large screens. */
function DesktopPanelPortal({ children }: { children: React.ReactNode }) {
  const [el, setEl] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => setEl(document.getElementById('filters-slot')), []);
  if (!el) return null;
  return ReactDOMPortal(children, el);
}

const POPULAR = ['phnom-penh', 'siem-reap', 'kampot', 'battambang', 'preah-sihanouk', 'kep'];
const RADII = [2, 5, 10, 25, 50];

/** "Where" picker in the search bar: near me (with distance) or a province/district. */
function LocationPicker({ data, locale, province, district, hasGeo, radius, update, onNearMe, onStopNearMe, onClear }: {
  data: FilterData;
  locale: string;
  province?: ProvinceDto;
  district?: { slug: string; nameEn: string; nameKm: string };
  hasGeo: boolean;
  radius: string;
  update: (patch: Record<string, string | null>) => void;
  onNearMe: () => void;
  onStopNearMe: () => void;
  onClear: () => void;
}) {
  const t = useTranslations('directory');
  const tc = useTranslations('common');
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const label = hasGeo
    ? t('nearMeChip', { n: radius })
    : district && province ? `${localized(district, locale)}, ${localized(province, locale)}`
    : province ? localized(province, locale) : t('allCambodia');
  const active = hasGeo || !!province;
  const pickProvince = (slug: string | null) => (slug ? update({ province: slug, district: null, lat: null, lng: null, radiusKm: null }) : onClear());
  const chip = (on: boolean) => cn('inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink hover:border-brand-300 hover:bg-brand-50');

  return (
    <div ref={ref} className="relative sm:w-64">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="dir-location-panel"
        className="flex h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm outline-none hover:bg-sand-50 focus-visible:bg-sand-50"
      >
        {hasGeo ? <LocateFixed className="size-4 shrink-0 text-brand-700" aria-hidden /> : <MapPin className={cn('size-4 shrink-0', active ? 'text-brand-700' : 'text-ink-muted')} aria-hidden />}
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] leading-none font-medium uppercase tracking-wide text-ink-muted">{t('location')}</span>
          <span className={cn('mt-0.5 block truncate', active ? 'font-medium text-ink' : 'text-ink-muted')}>{label}</span>
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-ink-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open && (
        <div id="dir-location-panel" role="dialog" aria-label={t('location')} className="absolute top-full right-0 left-0 z-[950] mt-2 w-auto rounded-xl border border-line bg-white p-4 shadow-pop sm:left-auto sm:w-[22rem]">
          {/* Near me */}
          {hasGeo ? (
            <div className="rounded-lg bg-brand-50 p-3">
              <p className="flex items-center gap-2 text-sm font-medium text-brand-900"><LocateFixed className="size-4" aria-hidden />{t('nearMeActive')}</p>
              <p className="mt-0.5 text-xs text-brand-800/80">{t('nearMeHint')}</p>
              <p className="mt-3 mb-1.5 text-xs font-medium text-ink-muted">{t('radius')}</p>
              <div className="flex flex-wrap gap-1.5">
                {RADII.map((r) => (
                  <button key={r} type="button" onClick={() => update({ radiusKm: String(r) })} className={chip(String(r) === radius)} aria-pressed={String(r) === radius}>{tc('km', { n: r })}</button>
                ))}
              </div>
              <button type="button" onClick={onStopNearMe} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-800 hover:underline"><X className="size-4" aria-hidden />{t('stopNearMe')}</button>
            </div>
          ) : (
            <button type="button" onClick={() => { onNearMe(); setOpen(false); }} className="flex w-full items-center gap-3 rounded-lg border border-line p-3 text-left transition hover:border-brand-300 hover:bg-brand-50">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-700"><LocateFixed className="size-4" aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">{t('useLocation')}</span>
                <span className="block text-xs text-ink-muted">{t('nearMeOffer')}</span>
              </span>
            </button>
          )}

          <div className="my-4 flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-ink-muted" aria-hidden>
            <span className="h-px flex-1 bg-line" />{t('orChooseArea')}<span className="h-px flex-1 bg-line" />
          </div>

          {/* Popular places */}
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => pickProvince(null)} className={chip(!province && !hasGeo)} aria-pressed={!province && !hasGeo}>{t('allCambodia')}</button>
            {POPULAR.map((slug) => data.provinces.find((p) => p.slug === slug)).filter((p): p is ProvinceDto => !!p).map((p) => (
              <button key={p.slug} type="button" onClick={() => pickProvince(p.slug)} className={chip(province?.slug === p.slug)} aria-pressed={province?.slug === p.slug}>
                {province?.slug === p.slug && <Check className="size-3.5" aria-hidden />}{localized(p, locale)}
              </button>
            ))}
          </div>

          {/* Any province / district */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="dir-province">{t('province')}</Label>
              <Select id="dir-province" value={province?.slug ?? ''} onChange={(e) => pickProvince(e.target.value || null)}>
                <option value="">{t('anyProvince')}</option>
                {data.provinces.map((pr) => <option key={pr.slug} value={pr.slug}>{localized(pr, locale)}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="dir-district">{t('district')}</Label>
              <Select id="dir-district" value={district?.slug ?? ''} disabled={!province?.districts?.length} onChange={(e) => update({ district: e.target.value || null })}>
                <option value="">{t('anyDistrict')}</option>
                {province?.districts?.map((d) => <option key={d.slug} value={d.slug}>{localized(d, locale)}</option>)}
              </Select>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
            <button type="button" onClick={onClear} className="text-sm font-medium text-ink-muted hover:text-brand-700 hover:underline" disabled={!active}>{t('clearLocation')}</button>
            <Button type="button" size="sm" onClick={() => setOpen(false)}>{t('done')}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
