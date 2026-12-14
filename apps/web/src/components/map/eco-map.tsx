'use client';
import L from 'leaflet';
import { ArrowRight, BadgeCheck, LocateFixed } from 'lucide-react';
import { useTranslations } from 'next-intl';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import Supercluster from 'supercluster';
import type { MapMarkerDto } from '@eco/shared-types';
import { api } from '@/lib/api-client';
import { Link } from '@/i18n/navigation';
import { iconFor } from '@/components/business/category-icon';

export const CAMBODIA_CENTER: [number, number] = [12.2, 104.9];
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTR = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ?? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const iconCache = new Map<string, L.DivIcon>();
function markerIcon(color: string, icon: string, verified: boolean) {
  const key = `${color}|${icon}|${verified}`;
  if (!iconCache.has(key)) {
    const Icon = iconFor(icon);
    const svg = renderToStaticMarkup(<Icon width={16} height={16} color="#fff" strokeWidth={2.25} />);
    iconCache.set(
      key,
      L.divIcon({
        className: '',
        html: `<div class="eco-marker" style="width:30px;height:30px;background:${color}">${svg}</div>${verified ? '<span style="position:absolute;right:-3px;top:-3px;width:12px;height:12px;border-radius:9999px;background:#fff;border:2px solid #2f7d4f"></span>' : ''}`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -14],
      }),
    );
  }
  return iconCache.get(key)!;
}

function clusterIcon(count: number) {
  const size = count < 10 ? 34 : count < 50 ? 42 : 52;
  return L.divIcon({ className: '', html: `<div class="eco-cluster" style="width:${size}px;height:${size}px">${count}</div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
}

type Feature = Supercluster.PointFeature<MapMarkerDto>;

function Clusters({ markers, locale, refs, categoryLabel }: { markers: MapMarkerDto[]; locale: string; refs: React.RefObject<Map<string, L.Marker>>; categoryLabel?: (slug: string) => string }) {
  const map = useMap();
  const t = useTranslations('map');
  const [view, setView] = React.useState(() => ({ bounds: map.getBounds(), zoom: map.getZoom() }));
  useMapEvents({ moveend: () => setView({ bounds: map.getBounds(), zoom: map.getZoom() }) });

  const index = React.useMemo(() => {
    const sc = new Supercluster<MapMarkerDto>({ radius: 50, maxZoom: 16 });
    sc.load(markers.map<Feature>((m) => ({ type: 'Feature', properties: m, geometry: { type: 'Point', coordinates: [m.longitude, m.latitude] } })));
    return sc;
  }, [markers]);

  const b = view.bounds;
  const clusters = index.getClusters([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], Math.round(view.zoom));
  return (
    <>
      {clusters.map((c) => {
        const [lng, lat] = c.geometry.coordinates as [number, number];
        if ('cluster' in c.properties && c.properties.cluster) {
          const id = c.id as number;
          return (
            <Marker key={`c${id}`} position={[lat, lng]} icon={clusterIcon(c.properties.point_count)} keyboard
              eventHandlers={{ click: () => map.flyTo([lat, lng], Math.min(index.getClusterExpansionZoom(id), 17)) }} />
          );
        }
        const m = c.properties as MapMarkerDto;
        return (
          <Marker key={m.id} position={[lat, lng]} icon={markerIcon(m.color, m.icon, m.isVerified)} title={m.name} keyboard
            ref={(r) => { if (r) refs.current.set(m.id, r); else refs.current.delete(m.id); }}>
            <Popup>
              <div className="min-w-48">
                {categoryLabel && (
                  <p className="!m-0 flex items-center gap-1.5 text-xs font-semibold" style={{ color: m.color }}>
                    <span className="size-2 rounded-full" style={{ background: m.color }} aria-hidden />{categoryLabel(m.categorySlug)}
                  </p>
                )}
                <p className="!mt-1 !mb-0 flex items-center gap-1 text-sm font-semibold text-ink">
                  {m.name}{m.isVerified && <BadgeCheck className="size-4 shrink-0 text-brand-600" aria-label="verified" />}
                </p>
                <Link href={`/business/${m.slug}`} locale={locale as 'en' | 'km'} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-700 no-underline hover:underline">{t('viewProfile')}<ArrowRight className="size-3.5" aria-hidden /></Link>
              </div>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}

/** Loads markers for the visible bbox (debounced), so the map scales to any number of listings. */
function BboxLoader({ filters, onData }: { filters: { category?: string[]; verified?: boolean; q?: string; locale: string }; onData: (m: MapMarkerDto[]) => void }) {
  const map = useMap();
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const load = React.useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const b = map.getBounds();
      const bbox = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((n) => n.toFixed(4)).join(',');
      try {
        onData(await api.businesses.map({ bbox, category: filters.category, verified: filters.verified, q: filters.q, locale: filters.locale }));
      } catch {
        /* keep previous markers */
      }
    }, 250);
  }, [map, filters.category, filters.verified, filters.q, filters.locale, onData]);
  React.useEffect(() => {
    load();
  }, [load]);
  useMapEvents({ moveend: load });
  return null;
}

/** Flies to a chosen marker and opens its popup once the map has settled and the marker is drawn. */
function FocusHandler({ focus, markers, refs }: { focus?: { id: string; nonce: number } | null; markers: MapMarkerDto[]; refs: React.RefObject<Map<string, L.Marker>> }) {
  const map = useMap();
  React.useEffect(() => {
    if (!focus) return;
    const m = markers.find((x) => x.id === focus.id);
    if (!m) return;
    map.flyTo([m.latitude, m.longitude], 17, { duration: 0.8 });
    map.once('moveend', () => setTimeout(() => refs.current.get(m.id)?.openPopup(), 150));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);
  return null;
}

function LocateControl() {
  const map = useMap();
  const t = useTranslations('directory');
  const [busy, setBusy] = React.useState(false);
  return (
    <div className="leaflet-top leaflet-right">
      <div className="leaflet-control">
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-2 text-sm shadow-card hover:bg-sand-50"
          onClick={() => {
            if (!navigator.geolocation) return;
            setBusy(true);
            navigator.geolocation.getCurrentPosition(
              (p) => { map.flyTo([p.coords.latitude, p.coords.longitude], 14); setBusy(false); },
              () => { alert(t('locationDenied')); setBusy(false); },
              { enableHighAccuracy: false, timeout: 10_000 },
            );
          }}
        >
          <LocateFixed className="size-4" aria-hidden />
          {busy ? t('locating') : t('useLocation')}
        </button>
      </div>
    </div>
  );
}

export interface EcoMapProps {
  locale: string;
  center?: [number, number];
  zoom?: number;
  category?: string[];
  verified?: boolean;
  q?: string;
  className?: string;
  /** Static markers (e.g. a single business). When set, bbox loading is disabled. */
  staticMarkers?: MapMarkerDto[];
  scrollWheelZoom?: boolean;
  showLocate?: boolean;
  /** Called with the markers loaded for the visible area (for a side list). */
  onMarkersChange?: (markers: MapMarkerDto[]) => void;
  /** Fly to this marker and open its popup; change `nonce` to focus the same one again. */
  focus?: { id: string; nonce: number } | null;
  /** Category name for a slug, shown in popups. */
  categoryLabel?: (slug: string) => string;
}

export default function EcoMap({ locale, center = CAMBODIA_CENTER, zoom = 7, category, verified, q, className, staticMarkers, scrollWheelZoom = true, showLocate = true, onMarkersChange, focus, categoryLabel }: EcoMapProps) {
  const [markers, setMarkersState] = React.useState<MapMarkerDto[]>(staticMarkers ?? []);
  const refs = React.useRef(new Map<string, L.Marker>());
  // Keep the latest callback in a ref so `setMarkers` stays stable: the bbox loader depends on it,
  // and a new function on every parent render would otherwise refetch in a loop.
  const onChange = React.useRef(onMarkersChange);
  onChange.current = onMarkersChange;
  const setMarkers = React.useCallback((m: MapMarkerDto[]) => { setMarkersState(m); onChange.current?.(m); }, []);
  const filters = React.useMemo(() => ({ category, verified, q, locale }), [category, verified, q, locale]);
  return (
    <MapContainer center={center} zoom={zoom} scrollWheelZoom={scrollWheelZoom} className={className ?? 'h-[480px] w-full rounded-lg'} maxBounds={[[8.5, 101.5], [15.5, 108.5]]} minZoom={6}>
      <TileLayer url={TILE_URL} attribution={TILE_ATTR} maxZoom={19} />
      {!staticMarkers && <BboxLoader filters={filters} onData={setMarkers} />}
      <Clusters markers={staticMarkers ?? markers} locale={locale} refs={refs} categoryLabel={categoryLabel} />
      <FocusHandler focus={focus} markers={staticMarkers ?? markers} refs={refs} />
      {showLocate && <LocateControl />}
    </MapContainer>
  );
}
