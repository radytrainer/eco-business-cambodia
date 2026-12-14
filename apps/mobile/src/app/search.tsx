import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as React from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, TextInput, View } from 'react-native';
import { CATEGORY_GROUPS, CATEGORY_GROUP_SLUGS, categoryGroupFromSlug, type CategoryGroup } from '@eco/shared-types';
import { BusinessRow } from '@/components/BusinessRow';
import { Button, Chip, styles } from '@/components/ui';
import { api } from '@/lib/api';
import { localizedName } from '@/lib/categories';
import { useNearMe } from '@/lib/location';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

type Params = { q?: string; category?: string; group?: string; near?: string; verified?: string; featured?: string; sort?: string };

/** Full search: text, directory group, near me, verified, category. Opened from the home screen, optionally with filters preset. */
export default function Search() {
  const { t, locale } = useI18n();
  const p = useLocalSearchParams<Params>();
  // Directory group (Food & Drink / Accommodation / Eco-Businesses), switchable here like the website's tabs.
  const [group, setGroup] = React.useState<CategoryGroup | undefined>(categoryGroupFromSlug(p.group));
  const [q, setQ] = React.useState(p.q ?? '');
  const [query, setQuery] = React.useState(p.q ?? '');
  const [category, setCategory] = React.useState<string | null>(p.category ?? null);
  const [verified, setVerified] = React.useState(p.verified === '1');
  const [featured, setFeatured] = React.useState(p.featured === '1');
  const { coords, locating, toggle: nearMe } = useNearMe();

  React.useEffect(() => { const id = setTimeout(() => setQuery(q.trim()), 350); return () => clearTimeout(id); }, [q]);

  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api.taxonomy.categories(), staleTime: 3_600_000 });
  const list = useInfiniteQuery({
    queryKey: ['businesses', locale, query, category, group, verified, featured, coords, p.sort],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.businesses.search({
      page: pageParam, pageSize: 20, locale, q: query || undefined, category: category ?? undefined, group: !category && group ? CATEGORY_GROUP_SLUGS[group] : undefined,
      verified: verified || undefined, featured: featured || undefined,
      ...(coords ? { lat: coords.lat, lng: coords.lng, radiusKm: 25, sort: 'distance' } : p.sort ? { sort: p.sort } : {}),
    }),
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
  const items = list.data?.pages.flatMap((pg) => pg.items) ?? [];
  const total = list.data?.pages[0]?.meta.total;

  // "Near me" from the home screen starts locating straight away.
  const started = React.useRef(false);
  React.useEffect(() => { if (p.near === '1' && !started.current) { started.current = true; void nearMe(); } }, [p.near, nearMe]);

  const visibleCats = (cats.data ?? []).filter((c) => !group || c.group === group);
  const chooseGroup = (g: CategoryGroup | undefined) => {
    setGroup(g);
    // Keep the chosen category only if it belongs to the new group.
    if (g && category && !(cats.data ?? []).some((c) => c.slug === category && c.group === g)) setCategory(null);
  };
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: group ? t(`group_${group}`) : t('searchShort') }} />
      <View style={{ padding: 12, gap: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line }}>
        <TextInput value={q} onChangeText={setQ} placeholder={t('searchPlaceholder')} placeholderTextColor={colors.muted} returnKeyType="search"
          autoFocus={!p.near && !p.category && !p.group && !p.verified && !p.featured && !p.sort}
          accessibilityLabel={t('searchPlaceholder')} style={styles.input} clearButtonMode="while-editing" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label={t('all')} active={!group} onPress={() => chooseGroup(undefined)} />
          {CATEGORY_GROUPS.map((g) => <Chip key={g} label={t(`group_${g}`)} active={group === g} onPress={() => chooseGroup(group === g ? undefined : g)} />)}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label={locating ? '…' : `📍 ${t('nearMe')}`} active={!!coords} onPress={nearMe} />
          <Chip label={`✓ ${t('verified')}`} active={verified} onPress={() => setVerified((v) => !v)} />
          {(featured || p.featured === '1') && <Chip label={`★ ${t('featured')}`} active={featured} onPress={() => setFeatured((v) => !v)} />}
          <Chip label={t('allCategories')} active={!category} onPress={() => setCategory(null)} />
          {visibleCats.map((c) => <Chip key={c.id} label={localizedName(c, locale)} active={category === c.slug} onPress={() => setCategory(category === c.slug ? null : c.slug)} />)}
        </ScrollView>
      </View>
      {list.isError ? (
        <View style={{ padding: 24, gap: 12 }}><Text style={styles.muted}>{t('error')}</Text><Button title={t('retry')} onPress={() => list.refetch()} /></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(b) => b.id}
          renderItem={({ item }) => <BusinessRow b={item} />}
          contentContainerStyle={{ padding: 12, gap: 8 }}
          ListHeaderComponent={total != null ? <Text style={[styles.muted, { marginBottom: 2 }]}>{total} {t('results')}</Text> : undefined}
          onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
          onEndReachedThreshold={0.4}
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          onRefresh={() => list.refetch()}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={list.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} /> : <Text style={[styles.muted, { textAlign: 'center', marginTop: 40 }]}>{t('noResults')}</Text>}
          ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={colors.brand} /> : undefined}
        />
      )}
    </View>
  );
}
