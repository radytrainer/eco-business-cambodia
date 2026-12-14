import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Image as ExpoImage, type ImageRef } from 'expo-image';
import * as Location from 'expo-location';
import { useFocusEffect, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import * as React from 'react';
import { Alert, FlatList, Linking, PixelRatio, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MapMarkerDto } from '@eco/shared-types';
import { BusinessRow } from '@/components/BusinessRow';
import { API_URL, api } from '@/lib/api';
import { categoryIcon, localizedName, tint } from '@/lib/categories';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

/** expo-maps is not bundled everywhere: load it lazily so the rest of the app still runs without it. */
let Maps: typeof import('expo-maps') | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Maps = require('expo-maps');
} catch {
  Maps = null;
}

// Cambodia bounding box. The country-wide marker set is small enough to load at once.
const CAMBODIA_BBOX = '102.3,9.5,107.7,14.8';
const CAMBODIA = { coordinates: { latitude: 12.4, longitude: 104.9 }, zoom: 6.4 };

/** Round pins in the category colour with its white icon, drawn by the API (same style as the website). */
const pinKey = (m: Pick<MapMarkerDto, 'icon' | 'color' | 'isVerified'>) => `${m.icon}|${m.color.replace('#', '').toLowerCase()}|${m.isVerified ? 1 : 0}`;
const pinUrl = (key: string) => {
  const [icon, color, verified] = key.split('|');
  return `${API_URL}/map-pins/${encodeURIComponent(icon!)}.png?color=${color}&scale=${Math.min(4, Math.max(2, Math.round(PixelRatio.get())))}&verified=${verified}&v=3`; // v: bump when the pin design changes (images are cached by URL)
};

function usePinImages(markers: MapMarkerDto[]) {
  const [pins, setPins] = React.useState<Map<string, ImageRef>>(new Map());
  const keys = React.useMemo(() => [...new Set(markers.map(pinKey))].sort().join(','), [markers]);
  React.useEffect(() => {
    let alive = true;
    const missing = keys ? keys.split(',').filter((k) => !pins.has(k)) : [];
    if (!missing.length) return;
    Promise.all(missing.map((k) => ExpoImage.loadAsync(pinUrl(k)).then((ref) => [k, ref] as const).catch(() => null))).then((loaded) => {
      if (!alive) return;
      setPins((prev) => { const next = new Map(prev); for (const x of loaded) if (x) next.set(x[0], x[1]); return next; });
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);
  return pins;
}

type MapRef = { setCameraPosition: (c: { coordinates?: { latitude: number; longitude: number }; zoom?: number; duration?: number }) => Promise<void> };

/** Full-screen map with floating search and category filters; tapping a pin opens a preview card. */
export default function MapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, locale } = useI18n();
  const map = React.useRef<MapRef | null>(null);
  const [category, setCategory] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<MapMarkerDto | null>(null);
  const [me, setMe] = React.useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = React.useState(false);
  useFocusEffect(React.useCallback(() => { setStatusBarStyle('dark'); }, []));

  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api.taxonomy.categories(), staleTime: 3_600_000 });
  const markers = useQuery({ queryKey: ['map', category], queryFn: () => api.businesses.map({ bbox: CAMBODIA_BBOX, category: category ?? undefined }) });
  const list = markers.data ?? [];
  const bySlug = React.useMemo(() => new Map(list.map((m) => [m.slug, m])), [list]);
  const catBySlug = React.useMemo(() => new Map((cats.data ?? []).map((c) => [c.slug, c])), [cats.data]);
  const pins = usePinImages(list);
  // Until a pin image has loaded the default marker is shown, so the map is never empty.
  const data = list.map((m) => ({ id: m.slug, coordinates: { latitude: m.latitude, longitude: m.longitude }, showCallout: false, zIndex: selected?.slug === m.slug ? 10 : 0, icon: pins.get(pinKey(m)), anchor: { x: 0.5, y: 0.5 } }));

  const move = (coordinates: { latitude: number; longitude: number }, zoom: number) => { map.current?.setCameraPosition({ coordinates, zoom, duration: 500 }).catch(() => {}); };
  const pick = (slug?: string) => {
    const m = slug ? bySlug.get(slug) : undefined;
    if (!m) return;
    setSelected(m);
    move({ latitude: m.latitude, longitude: m.longitude }, 14);
  };
  const choose = (slug: string | null) => { setCategory(slug); setSelected(null); move(CAMBODIA.coordinates, CAMBODIA.zoom); };

  async function locate() {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return Alert.alert(t('locationDenied'));
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const c = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      setMe(c);
      move(c, 13);
    } catch {
      Alert.alert(t('locationUnavailable'));
    } finally {
      setLocating(false);
    }
  }

  const directions = (m: MapMarkerDto) => {
    const url = Platform.OS === 'ios' ? `maps:?daddr=${m.latitude},${m.longitude}&q=${encodeURIComponent(m.name)}` : `geo:${m.latitude},${m.longitude}?q=${m.latitude},${m.longitude}(${encodeURIComponent(m.name)})`;
    Linking.openURL(url).catch(() => {});
  };

  const native = !!Maps && Platform.OS !== 'web';
  const padding = { top: insets.top + 120, bottom: selected ? 190 : 24, start: 0, end: 0 };

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }}>
      {native && Maps ? (
        Platform.OS === 'ios' ? (
          <Maps.AppleMaps.View ref={map as never} style={StyleSheet.absoluteFill} cameraPosition={CAMBODIA}
            markers={list.map((m) => ({ id: m.slug, coordinates: { latitude: m.latitude, longitude: m.longitude }, tintColor: m.color, systemImage: 'leaf.fill' }))}
            properties={{ isMyLocationEnabled: !!me }} uiSettings={{ myLocationButtonEnabled: false }}
            onMarkerClick={(m) => pick(m.id)} onMapClick={() => setSelected(null)} />
        ) : (
          <Maps.GoogleMaps.View ref={map as never} style={StyleSheet.absoluteFill} cameraPosition={CAMBODIA} markers={data}
            properties={{ isMyLocationEnabled: !!me }} contentPadding={padding}
            uiSettings={{ zoomControlsEnabled: false, myLocationButtonEnabled: false, mapToolbarEnabled: false, compassEnabled: true }}
            onMarkerClick={(m) => pick(m.id)} onMapClick={() => setSelected(null)} />
        )
      ) : (
        <View style={{ flex: 1, paddingTop: insets.top + 120 }}><FallbackList category={category} /></View>
      )}

      {/* Light strip so the status bar stays readable over the map. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: 'rgba(255,255,255,0.85)' }} />
      {/* Floating search and category filters. */}
      <View style={[s.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <Pressable onPress={() => router.push('/search')} accessibilityRole="search" accessibilityLabel={t('searchPlaceholder')} style={({ pressed }) => [s.search, pressed && { opacity: 0.9 }]}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <Text style={s.searchText} numberOfLines={1}>{t('searchPlaceholder')}</Text>
          <View style={s.countPill}><Text style={s.countText}>{markers.isLoading ? '…' : list.length}</Text></View>
        </Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
          <FilterChip label={t('all')} icon="map-marker-multiple" color={colors.brand} active={!category} onPress={() => choose(null)} />
          {cats.data?.map((c) => (
            <FilterChip key={c.id} label={localizedName(c, locale)} icon={categoryIcon(c.icon)} color={c.color} active={category === c.slug} onPress={() => choose(category === c.slug ? null : c.slug)} />
          ))}
        </ScrollView>
      </View>

      {/* Map controls on the right. */}
      {native && (
        <View style={[s.controls, { bottom: selected ? 200 : 24 }]} pointerEvents="box-none">
          <RoundButton icon={locating ? 'hourglass-outline' : 'locate'} label={t('nearMe')} onPress={locate} active={!!me} />
          <RoundButton icon="expand-outline" label="Cambodia" onPress={() => { setSelected(null); move(CAMBODIA.coordinates, CAMBODIA.zoom); }} />
        </View>
      )}

      {/* Preview of the tapped place. */}
      {selected && (
        <View style={s.cardWrap} pointerEvents="box-none">
          <View style={s.card}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <View style={[s.cardIcon, { backgroundColor: tint(selected.color, '22') }]}>
                <MaterialCommunityIcons name={categoryIcon(selected.icon)} size={26} color={selected.color} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={s.cardName} numberOfLines={2}>{selected.name}</Text>
                  {selected.isVerified && <MaterialCommunityIcons name="check-decagram" size={16} color={colors.brand} accessibilityLabel={t('verified')} />}
                </View>
                {catBySlug.get(selected.categorySlug) && (
                  <Text style={[s.cardCat, { color: selected.color }]} numberOfLines={1}>{localizedName(catBySlug.get(selected.categorySlug)!, locale)}</Text>
                )}
              </View>
              <Pressable onPress={() => setSelected(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('cancel')}>
                <Ionicons name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Pressable onPress={() => router.push({ pathname: '/business/[slug]', params: { slug: selected.slug } })} accessibilityRole="button"
                style={({ pressed }) => [s.btn, s.btnPrimary, pressed && { opacity: 0.85 }]}>
                <Text style={s.btnPrimaryText}>{t('viewDetails')}</Text>
                <Ionicons name="arrow-forward" size={18} color="#fff" />
              </Pressable>
              <Pressable onPress={() => directions(selected)} accessibilityRole="button" style={({ pressed }) => [s.btn, s.btnOutline, pressed && { opacity: 0.85 }]}>
                <Ionicons name="navigate-outline" size={18} color={colors.brandDark} />
                <Text style={s.btnOutlineText}>{t('directions')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

function FilterChip({ label, icon, color, active, onPress }: { label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; color: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }}
      style={({ pressed }) => [s.chip, active && { backgroundColor: color, borderColor: color }, pressed && { opacity: 0.85 }]}>
      <MaterialCommunityIcons name={icon} size={16} color={active ? '#fff' : color} />
      <Text style={[s.chipText, active && { color: '#fff' }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function RoundButton({ icon, label, onPress, active }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.round, pressed && { opacity: 0.8 }]}>
      <Ionicons name={icon} size={22} color={active ? colors.brand : colors.ink} />
    </Pressable>
  );
}

/** Shown where the native map is unavailable (web): the same places as a list. */
function FallbackList({ category }: { category: string | null }) {
  const { locale } = useI18n();
  const q = useQuery({ queryKey: ['map-list', category, locale], queryFn: () => api.businesses.search({ category: category ?? undefined, pageSize: 50, locale }) });
  return (
    <FlatList data={q.data?.items ?? []} keyExtractor={(b) => b.id} renderItem={({ item }) => <BusinessRow b={item} />} contentContainerStyle={{ padding: 12, gap: 8 }} />
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 4 };
const s = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  search: { marginHorizontal: 16, minHeight: 50, borderRadius: 14, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, ...shadow },
  searchText: { flex: 1, fontSize: 15, color: colors.muted },
  countPill: { minWidth: 34, height: 26, paddingHorizontal: 8, borderRadius: 13, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 12, fontWeight: '800', color: colors.brandDark },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 38, borderRadius: 19, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, ...shadow, elevation: 2 },
  chipText: { fontSize: 13.5, fontWeight: '600', color: colors.ink, maxWidth: 190 },
  controls: { position: 'absolute', right: 16, gap: 10 },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...shadow },
  cardWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, ...shadow, elevation: 6 },
  cardIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  cardName: { fontSize: 17, fontWeight: '800', color: colors.ink, flexShrink: 1 },
  cardCat: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  btn: { flex: 1, minHeight: 46, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  btnPrimary: { backgroundColor: colors.brand },
  btnPrimaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  btnOutline: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  btnOutlineText: { color: colors.brandDark, fontSize: 15, fontWeight: '700' },
});
