import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CATEGORY_GROUPS, CATEGORY_GROUP_SLUGS, type BusinessCardDto, type CategoryDto, type CategoryGroup } from '@eco/shared-types';
import { EventCard } from '@/components/events';
import { BusinessCard, CategoryTile, Hero, HeroIconButton, HeroPillButton, MoreTile, Pill, SectionHeader, s as hs } from '@/components/home';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { GROUP_ICON, GROUP_COLOR } from '@/lib/categories';
import type { EventItem } from '@/lib/events';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

const GRID = 8; // 8 categories + "All categories" = a 3 × 3 grid

/** Home: greeting, search, quick actions, a category grid and carousels of businesses. */
export default function Home() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api.taxonomy.categories(), staleTime: 3_600_000 });
  const stats = useQuery({ queryKey: ['stats'], queryFn: () => api.get<{ businesses: number; verified: number; categories: number; provinces: number }>('/stats/public'), staleTime: 300_000 });
  const featured = useQuery({ queryKey: ['home', 'featured', locale], queryFn: () => api.businesses.search({ featured: true, pageSize: 10, locale }) });
  const recent = useQuery({ queryKey: ['home', 'recent', locale], queryFn: () => api.businesses.search({ sort: 'newest', pageSize: 10, locale }) });
  const events = useQuery({ queryKey: ['events', 'upcoming'], queryFn: () => api.getPaged<EventItem>('/events', { pageSize: 30 }) });
  const unread = useQuery({
    queryKey: ['notifications', 'unread'], enabled: !!user,
    queryFn: async () => ((await api.getPaged<{ unreadTotal?: number }>('/notifications', { page: 1, pageSize: 1 })).items[0]?.unreadTotal ?? 0),
  });

  const top = React.useMemo(() => [...(cats.data ?? [])].sort((a, b) => (b.businessCount ?? 0) - (a.businessCount ?? 0)).slice(0, GRID), [cats.data]);
  const rows: (CategoryDto | 'more')[][] = [];
  const tiles: (CategoryDto | 'more')[] = [...top, 'more'];
  for (let i = 0; i < tiles.length; i += 3) rows.push(tiles.slice(i, i + 3));

  const refreshing = cats.isRefetching || featured.isRefetching || recent.isRefetching;
  const refresh = () => { cats.refetch(); stats.refetch(); events.refetch(); featured.refetch(); recent.refetch(); };
  const openCategory = (slug: string) => router.push({ pathname: '/category/[slug]', params: { slug } });
  const firstName = user?.name?.split(' ')[0];
  // A group with a single category (e.g. Food & Drink) goes straight to that category.
  const openGroup = (g: CategoryGroup) => {
    const inGroup = (cats.data ?? []).filter((c) => c.group === g);
    if (inGroup.length === 1) openCategory(inGroup[0]!.slug);
    else router.push({ pathname: '/categories', params: { group: CATEGORY_GROUP_SLUGS[g] } });
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.sand }} contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} />}>
      <Hero right={<>
        {user && <HeroIconButton icon="notifications-outline" label={t('inbox')} badge={(unread.data ?? 0) > 0} onPress={() => router.push('/notifications')} />}
        <HeroPillButton label={t('addShort')} a11yLabel={t('addBusiness')} onPress={() => router.push('/business/new')} />
      </>}>
        <Text style={styles.hello}>{firstName ? `${t('hello')}, ${firstName}!` : t('welcome')}</Text>
        <Text style={hs.heroTitle}>{t('heroTitle')}</Text>
        <Pressable onPress={() => router.push('/search')} accessibilityRole="search" accessibilityLabel={t('searchPlaceholder')} style={({ pressed }) => [styles.search, pressed && { opacity: 0.9 }]}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <Text style={styles.searchText} numberOfLines={1}>{t('searchPlaceholder')}</Text>
        </Pressable>
      </Hero>

      {/* Summary card overlapping the hero: numbers + the two most common actions. */}
      <View style={styles.summary}>
        <View style={styles.statsRow}>
          <Stat value={stats.data?.businesses} label={t('statBusinesses')} />
          <View style={styles.divider} />
          <Stat value={stats.data?.categories} label={t('statCategories')} />
          <View style={styles.divider} />
          <Stat value={stats.data?.provinces} label={t('statProvinces')} />
        </View>
        <View style={styles.actions}>
          <Action icon="crosshairs-gps" color={colors.brand} label={t('nearMe')} onPress={() => router.push({ pathname: '/search', params: { near: '1' } })} />
          <Action icon="map-outline" color="#1f7fbf" label={t('map')} onPress={() => router.push('/map')} />
        </View>
      </View>

      <View style={styles.block}>
        <SectionHeader title={t('browse')} onViewAll={() => router.push('/categories')} />
        {cats.isLoading ? <ActivityIndicator color={colors.brand} style={{ marginVertical: 40 }} /> : (
          <View style={{ gap: 10 }}>
            {rows.map((row, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
                {row.map((c) => (c === 'more' ? <MoreTile key="more" onPress={() => router.push('/categories')} /> : <CategoryTile key={c.id} c={c} onPress={() => openCategory(c.slug)} />))}
                {Array.from({ length: 3 - row.length }).map((_, k) => <View key={`pad${k}`} style={{ flex: 1 }} />)}
              </View>
            ))}
          </View>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingTop: 16 }}>
        {CATEGORY_GROUPS.map((g) => (
          <Pill key={g} icon={GROUP_ICON[g]} color={GROUP_COLOR[g]} label={t(`group_${g}`)} onPress={() => openGroup(g)} />
        ))}
        <Pill icon="check-decagram" label={t('verified')} onPress={() => router.push({ pathname: '/search', params: { verified: '1' } })} />
      </ScrollView>

      {/* Upcoming events: the next few, swipeable */}
      {!!events.data?.items.length && (
        <View style={{ marginTop: 28 }}>
          <View style={{ paddingHorizontal: 16 }}><SectionHeader title={t('evUpcomingTitle')} onViewAll={() => router.push('/events')} /></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
            {events.data.items.slice(0, 3).map((e) => <EventCard key={e.id} e={e} compact />)}
          </ScrollView>
        </View>
      )}

      <Carousel title={t('featured')} items={featured.data?.items} onViewAll={() => router.push({ pathname: '/search', params: { featured: '1' } })} />
      <Carousel title={t('recentlyAdded')} items={recent.data?.items} onViewAll={() => router.push({ pathname: '/search', params: { sort: 'newest' } })} />
    </ScrollView>
  );
}

function Stat({ value, label }: { value?: number; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={styles.statValue}>{value ?? '–'}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function Action({ icon, label, color, onPress }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}>
      <View style={[styles.actionIcon, { borderColor: color }]}><MaterialCommunityIcons name={icon} size={18} color={color} /></View>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

function Carousel({ title, items, onViewAll }: { title: string; items?: BusinessCardDto[]; onViewAll: () => void }) {
  if (!items?.length) return null;
  return (
    <View style={{ marginTop: 28 }}>
      <View style={{ paddingHorizontal: 16 }}><SectionHeader title={title} onViewAll={onViewAll} /></View>
      <FlatList horizontal data={items} keyExtractor={(b) => b.id} renderItem={({ item }) => <BusinessCard b={item} />}
        showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  hello: { color: 'rgba(255,255,255,0.85)', fontSize: 16, fontWeight: '600', marginTop: 10, marginBottom: 4 },
  search: { marginTop: 18, marginBottom: 34, minHeight: 50, borderRadius: 14, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  searchText: { flex: 1, fontSize: 15, color: colors.muted },
  summary: { marginTop: -36, marginHorizontal: 16, backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 14, borderWidth: 1, borderColor: colors.line, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  statsRow: { flexDirection: 'row', alignItems: 'center' },
  divider: { width: 1, height: 30, backgroundColor: colors.line },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.brandDark },
  statLabel: { fontSize: 12, color: colors.muted, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 10, borderTopWidth: 1, borderColor: colors.line, paddingTop: 14 },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44 },
  actionIcon: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  block: { paddingHorizontal: 16, marginTop: 24 },
});
