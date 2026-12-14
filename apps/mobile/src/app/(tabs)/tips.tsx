import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ArticleCardDto, ArticleType } from '@eco/shared-types';
import { Hero, SectionHeader, s as hs } from '@/components/home';
import { Button } from '@/components/ui';
import { api, mediaUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { TIP_TABS, typeIcon } from '@/lib/tips';
import { colors } from '@/lib/theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
const TABS = TIP_TABS;

/**
 * Tips (the website's "Learn" section): search, type tabs with counts and topic chips on top.
 * With no filter it is a magazine-style landing (featured, guides carousel, latest);
 * with a search or filter it becomes a plain results list.
 */
export default function Tips() {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const [q, setQ] = React.useState('');
  const [query, setQuery] = React.useState('');
  const [type, setType] = React.useState<ArticleType | null>(null);
  const [topic, setTopic] = React.useState<string | null>(null);
  const [scrolled, setScrolled] = React.useState(false);
  React.useEffect(() => { const id = setTimeout(() => setQuery(q.trim()), 350); return () => clearTimeout(id); }, [q]);
  const filtering = !!query || !!type || !!topic;

  const topics = useQuery({ queryKey: ['article-categories'], queryFn: () => api.articles.categories(), staleTime: 3_600_000 });
  const counts = useQuery({
    queryKey: ['article-counts', locale],
    staleTime: 600_000,
    queryFn: async () => Object.fromEntries(await Promise.all(TABS.map(async (x) => [x.type, (await api.articles.list({ type: x.type, pageSize: 1, locale })).meta.total] as const))),
  });
  const guides = useQuery({ queryKey: ['articles', 'guides', locale], queryFn: () => api.articles.list({ type: 'GUIDE', pageSize: 8, locale }), enabled: !filtering });
  const list = useInfiniteQuery({
    queryKey: ['articles', locale, query, type, topic],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.articles.list({ page: pageParam, pageSize: 20, locale, q: query || undefined, type: type ?? undefined, category: topic ?? undefined }),
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const total = list.data?.pages[0]?.meta.total;
  const featured = !filtering ? items.find((a) => a.coverUrl) : undefined;
  // On the landing view, "Latest" skips what is already shown above (featured + guides carousel).
  const shown = new Set(filtering ? [] : [featured?.id, ...(guides.data?.items ?? []).map((g) => g.id)].filter(Boolean));
  const rows = items.filter((a) => !shown.has(a.id));

  const header = (
    <>
      <Hero icon="lightbulb-on-outline" overlap>
        <Text style={[hs.heroTitle, { marginTop: 4 }]} accessibilityRole="header">{t('tipsTitle')}</Text>
        <Text style={hs.heroSub}>{t('tipsSub')}</Text>
      </Hero>
      <View style={s.searchWrap}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={t('searchTips')} placeholderTextColor={colors.muted} returnKeyType="search"
          accessibilityLabel={t('searchTips')} style={s.searchInput} clearButtonMode="while-editing" />
        {!!q && <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel={t('cancel')}><Ionicons name="close-circle" size={18} color={colors.muted} /></Pressable>}
      </View>

      {/* Type tabs with counts */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        <TypeTab label={t('all')} icon="view-grid-outline" active={!type} onPress={() => setType(null)} />
        {TABS.map((x) => (
          <TypeTab key={x.type} label={t(`types_${x.type}` as never)} icon={x.icon} count={counts.data?.[x.type]} active={type === x.type} onPress={() => setType(type === x.type ? null : x.type)} />
        ))}
      </ScrollView>

      {/* Topics */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 10 }}>
        {topics.data?.map((c) => {
          const active = topic === c.slug;
          return (
            <Pressable key={c.id} onPress={() => setTopic(active ? null : c.slug)} accessibilityRole="button" accessibilityState={{ selected: active }}
              style={[s.topic, active && { backgroundColor: colors.brandDark, borderColor: colors.brandDark }]}>
              <Text style={[s.topicText, active && { color: '#fff' }]} numberOfLines={1}>{locale === 'km' ? c.nameKm : c.nameEn}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {filtering ? (
        <View style={[s.block, s.rowBetween]}>
          <Text style={s.muted}>{total != null ? `${total} ${t('results')}` : ' '}</Text>
          <Pressable onPress={() => { setQ(''); setType(null); setTopic(null); }} hitSlop={10} accessibilityRole="button"><Text style={s.link}>{t('clearFilters')}</Text></Pressable>
        </View>
      ) : (
        <>
          {featured && <View style={s.block}><SectionHeader title={t('featuredTip')} /><FeaturedCard a={featured} /></View>}
          {!!guides.data?.items.length && (
            <View style={{ marginTop: 26 }}>
              <View style={{ paddingHorizontal: 16 }}><SectionHeader title={t('guidesTitle')} onViewAll={() => setType('GUIDE')} /></View>
              <FlatList horizontal data={guides.data.items.filter((g) => g.id !== featured?.id)} keyExtractor={(a) => a.id} renderItem={({ item }) => <GuideCard a={item} />}
                showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }} />
            </View>
          )}
          <View style={s.block}><SectionHeader title={t('latest')} /></View>
        </>
      )}
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }}>
      <FlatList
        data={rows}
        keyExtractor={(a) => a.id}
        ListHeaderComponent={header}
        renderItem={({ item }) => <View style={{ paddingHorizontal: 16 }}><TipRow a={item} /></View>}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        onEndReachedThreshold={0.4}
        onRefresh={() => { void list.refetch(); void guides.refetch(); }}
        refreshing={list.isRefetching && !list.isFetchingNextPage}
        scrollEventThrottle={64}
        onScroll={(e) => { const past = e.nativeEvent.contentOffset.y > 140; if (past !== scrolled) setScrolled(past); }}
        ListEmptyComponent={
          list.isLoading ? <ActivityIndicator color={colors.brand} style={{ marginTop: 24 }} />
            : list.isError ? <View style={{ padding: 16, gap: 12 }}><Text style={s.muted}>{t('error')}</Text><Button title={t('retry')} variant="outline" onPress={() => list.refetch()} /></View>
            : <Text style={[s.muted, { textAlign: 'center', marginTop: 24 }]}>{t('noTips')}</Text>
        }
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={colors.brand} style={{ marginTop: 12 }} /> : undefined}
      />
      {scrolled && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.brandDark }} />}
    </View>
  );
}

function TypeTab({ label, icon, count, active, onPress }: { label: string; icon: IconName; count?: number; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: active }} style={[s.tab, active && s.tabActive]}>
      <MaterialCommunityIcons name={icon} size={17} color={active ? '#fff' : colors.brand} />
      <Text style={[s.tabText, active && { color: '#fff' }]}>{label}</Text>
      {count != null && <View style={[s.tabCount, active && { backgroundColor: 'rgba(255,255,255,0.22)' }]}><Text style={[s.tabCountText, active && { color: '#fff' }]}>{count}</Text></View>}
    </Pressable>
  );
}

const useOpen = () => {
  const router = useRouter();
  return (a: ArticleCardDto) => router.push({ pathname: '/tip/[slug]', params: { slug: a.slug } });
};

function TypeBadge({ type, light }: { type: ArticleType; light?: boolean }) {
  const { t } = useI18n();
  return (
    <View style={[s.badge, light && { backgroundColor: 'rgba(0,0,0,0.55)' }]}>
      <MaterialCommunityIcons name={typeIcon(type)} size={12} color={light ? '#fff' : colors.brandDark} />
      <Text style={[s.badgeText, light && { color: '#fff' }]}>{t(`type_${type}` as never)}</Text>
    </View>
  );
}

/** Big card with the cover photo for the newest tip. */
function FeaturedCard({ a }: { a: ArticleCardDto }) {
  const open = useOpen();
  return (
    <Pressable onPress={() => open(a)} accessibilityRole="link" accessibilityLabel={a.title} style={({ pressed }) => [s.featured, pressed && s.pressed]}>
      <View>
        <Image source={{ uri: mediaUrl(a.coverUrl) }} style={s.featuredImg} accessibilityIgnoresInvertColors />
        <View style={{ position: 'absolute', top: 12, left: 12 }}><TypeBadge type={a.type} light /></View>
        {a.type === 'VIDEO' && <View style={s.play}><Ionicons name="play" size={26} color="#fff" /></View>}
      </View>
      <View style={{ padding: 14, gap: 6 }}>
        {a.categoryName && <Text style={s.category}>{a.categoryName}</Text>}
        <Text style={s.featuredTitle} numberOfLines={3}>{a.title}</Text>
        {a.excerpt && <Text style={s.excerpt} numberOfLines={2}>{a.excerpt}</Text>}
      </View>
    </Pressable>
  );
}

/** Compact card for the guides carousel. */
function GuideCard({ a }: { a: ArticleCardDto }) {
  const open = useOpen();
  return (
    <Pressable onPress={() => open(a)} accessibilityRole="link" accessibilityLabel={a.title} style={({ pressed }) => [s.guide, pressed && s.pressed]}>
      {a.coverUrl ? <Image source={{ uri: mediaUrl(a.coverUrl) }} style={s.guideImg} accessibilityIgnoresInvertColors />
        : <View style={[s.guideImg, s.placeholder]}><MaterialCommunityIcons name={typeIcon(a.type)} size={30} color={colors.brand} /></View>}
      <View style={{ padding: 10, gap: 3 }}>
        {a.categoryName && <Text style={s.category} numberOfLines={1}>{a.categoryName}</Text>}
        <Text style={s.guideTitle} numberOfLines={2}>{a.title}</Text>
      </View>
    </Pressable>
  );
}

/** List row: thumbnail left, type, title and source/date right. */
function TipRow({ a }: { a: ArticleCardDto }) {
  const open = useOpen();
  const { locale } = useI18n();
  const date = a.publishedAt ? new Date(a.publishedAt).toLocaleDateString(locale === 'km' ? 'km-KH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
  return (
    <Pressable onPress={() => open(a)} accessibilityRole="link" accessibilityLabel={a.title} style={({ pressed }) => [s.row, pressed && s.pressed]}>
      <View>
        {a.coverUrl ? <Image source={{ uri: mediaUrl(a.coverUrl) }} style={s.thumb} accessibilityIgnoresInvertColors />
          : <View style={[s.thumb, s.placeholder]}><MaterialCommunityIcons name={typeIcon(a.type)} size={28} color={colors.brand} /></View>}
        {a.type === 'VIDEO' && <View style={s.playSm}><Ionicons name="play" size={14} color="#fff" /></View>}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <TypeBadge type={a.type} />
          {a.categoryName && <Text style={s.category} numberOfLines={1}>{a.categoryName}</Text>}
        </View>
        <Text style={s.rowTitle} numberOfLines={2}>{a.title}</Text>
        <Text style={s.meta} numberOfLines={1}>{[a.sourceName, date].filter(Boolean).join(' · ')}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  block: { paddingHorizontal: 16, marginTop: 24 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  muted: { color: colors.muted, fontSize: 14 },
  link: { color: colors.brand, fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.85 },
  searchWrap: { marginTop: -24, marginHorizontal: 16, marginBottom: 14, minHeight: 50, borderRadius: 14, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, elevation: 3, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink, minHeight: 48 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  tabActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  tabText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  tabCount: { minWidth: 22, paddingHorizontal: 6, height: 20, borderRadius: 10, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  tabCountText: { fontSize: 11, fontWeight: '800', color: colors.brandDark },
  topic: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.sand, justifyContent: 'center' },
  topicText: { fontSize: 13, color: colors.ink, fontWeight: '500' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.brandSoft },
  badgeText: { fontSize: 11, fontWeight: '700', color: colors.brandDark },
  category: { fontSize: 12, fontWeight: '600', color: colors.brand },
  featured: { backgroundColor: colors.surface, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  featuredImg: { width: '100%', height: 190, backgroundColor: colors.line },
  featuredTitle: { fontSize: 19, fontWeight: '800', color: colors.ink, lineHeight: 25 },
  excerpt: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  play: { position: 'absolute', top: '50%', left: '50%', marginTop: -26, marginLeft: -26, width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  guide: { width: 180, backgroundColor: colors.surface, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  guideImg: { width: '100%', height: 104, backgroundColor: colors.line },
  guideTitle: { fontSize: 14, fontWeight: '700', color: colors.ink, lineHeight: 19 },
  placeholder: { backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 12, padding: 10, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  thumb: { width: 92, height: 92, borderRadius: 10, backgroundColor: colors.line },
  playSm: { position: 'absolute', right: 6, bottom: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.ink, lineHeight: 20 },
  meta: { fontSize: 12, color: colors.muted },
});
