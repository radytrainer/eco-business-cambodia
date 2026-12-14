import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BusinessRow } from '@/components/BusinessRow';
import { BusinessCard, Hero, HeroIconButton, Pill, SectionHeader, s as hs } from '@/components/home';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';
import { categoryIcon, localizedName } from '@/lib/categories';
import { useI18n } from '@/lib/i18n';
import { useNearMe } from '@/lib/location';
import { colors } from '@/lib/theme';

/** One category: coloured header, quick filters, featured carousel, then every business in it. */
export default function CategoryScreen() {
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api.taxonomy.categories(), staleTime: 3_600_000 });
  const cat = cats.data?.find((c) => c.slug === slug);
  const [q, setQ] = React.useState('');
  const [query, setQuery] = React.useState('');
  const [verified, setVerified] = React.useState(false);
  const near = useNearMe();
  React.useEffect(() => { const id = setTimeout(() => setQuery(q.trim()), 350); return () => clearTimeout(id); }, [q]);

  const featured = useQuery({ queryKey: ['category', slug, 'featured', locale], queryFn: () => api.businesses.search({ category: slug, featured: true, pageSize: 10, locale }) });
  const list = useInfiniteQuery({
    queryKey: ['category', slug, locale, query, verified, near.coords],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.businesses.search({
      page: pageParam, pageSize: 20, locale, category: slug, q: query || undefined, verified: verified || undefined,
      ...(near.coords ? { lat: near.coords.lat, lng: near.coords.lng, radiusKm: 50, sort: 'distance' } : { sort: 'name' }),
    }),
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const total = list.data?.pages[0]?.meta.total;
  const filtering = !!query || verified || !!near.coords;
  const description = cat ? (locale === 'km' ? cat.descriptionKm : cat.descriptionEn) : null;

  const header = (
    <>
      <Hero back overlap color={cat?.color ?? colors.brandDark} icon={categoryIcon(cat?.icon)}
        right={<HeroIconButton icon="map-outline" label={t('map')} onPress={() => router.push('/map')} />}>
        <Text style={[hs.heroTitle, { marginTop: 12 }]}>{cat ? localizedName(cat, locale) : ' '}</Text>
        <Text style={hs.heroSub}>{description || (cat ? `${cat.businessCount ?? 0} ${t('businessesCount')}` : '')}</Text>
      </Hero>
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={t('inCategory')} placeholderTextColor={colors.muted} accessibilityLabel={t('inCategory')} style={styles.searchInput} returnKeyType="search" clearButtonMode="while-editing" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
        <Pill icon="crosshairs-gps" label={near.locating ? '…' : t('nearMe')} active={!!near.coords} onPress={near.toggle} />
        <Pill icon="check-decagram" label={t('verified')} active={verified} onPress={() => setVerified((v) => !v)} />
      </ScrollView>
      {!filtering && !!featured.data?.items.length && (
        <View style={{ marginTop: 24 }}>
          <View style={{ paddingHorizontal: 16 }}><SectionHeader title={t('featured')} /></View>
          <FlatList horizontal data={featured.data.items} keyExtractor={(b) => b.id} renderItem={({ item }) => <BusinessCard b={item} />}
            showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }} />
        </View>
      )}
      <View style={{ paddingHorizontal: 16, marginTop: 24 }}>
        <SectionHeader title={near.coords ? t('nearbyTitle') : t('all')} />
        {total != null && <Text style={styles.total}>{total} {t('results')}</Text>}
      </View>
    </>
  );

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.sand }}
      data={items}
      keyExtractor={(b) => b.id}
      ListHeaderComponent={header}
      renderItem={({ item }) => <View style={{ paddingHorizontal: 16 }}><BusinessRow b={item} /></View>}
      ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
      contentContainerStyle={{ paddingBottom: 32 }}
      keyboardShouldPersistTaps="handled"
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
      onEndReachedThreshold={0.4}
      ListEmptyComponent={
        list.isLoading ? <ActivityIndicator color={colors.brand} style={{ marginTop: 30 }} />
          : list.isError ? <View style={{ padding: 16, gap: 12 }}><Text style={styles.total}>{t('error')}</Text><Button title={t('retry')} onPress={() => list.refetch()} /></View>
          : <Text style={[styles.total, { textAlign: 'center', marginTop: 30 }]}>{t('noResults')}</Text>
      }
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={colors.brand} style={{ marginTop: 12 }} /> : undefined}
    />
  );
}

const styles = StyleSheet.create({
  searchWrap: { marginTop: -24, marginHorizontal: 16, marginBottom: 14, minHeight: 50, borderRadius: 14, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, elevation: 3, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink, minHeight: 48 },
  total: { fontSize: 13, color: colors.muted, marginTop: -6, marginBottom: 10 },
});
