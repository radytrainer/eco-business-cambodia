import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import * as React from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

export interface NotificationRow {
  id: string; type: string; title: string; body: string | null; readAt: string | null; createdAt: string;
  data?: { businessId?: string; slug?: string } | null;
}
type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
type Kind = 'approved' | 'rejected' | 'verified' | 'change' | 'claim' | 'report' | 'other';

/** The server only stores a type and an English title; "not approved" in the title marks a negative decision. */
const negative = (n: NotificationRow) => n.type === 'business.rejected' || /not approved/i.test(n.title);
const kindOf = (n: NotificationRow): Kind =>
  ({ 'business.approved': 'approved', 'business.rejected': 'rejected', 'business.verified': 'verified', 'business.change_decided': 'change', 'business.claim_decided': 'claim', 'report.resolved': 'report' } as Record<string, Kind>)[n.type] ?? 'other';
const KIND: Record<Kind, { icon: IconName; color: string }> = {
  approved: { icon: 'check-circle', color: '#2f7d4f' },
  rejected: { icon: 'alert-circle', color: '#b42318' },
  verified: { icon: 'check-decagram', color: '#1f7fbf' },
  change: { icon: 'file-document-edit-outline', color: '#7a5c99' },
  claim: { icon: 'account-key-outline', color: '#c27803' },
  report: { icon: 'flag-checkered', color: '#0f766e' },
  other: { icon: 'bell-outline', color: '#4b5f52' },
};

/** Where a notification leads: the live page, or the editor when the owner has something to fix. */
function target(n: NotificationRow): (() => void) | null {
  const d = n.data ?? {};
  if (d.businessId && (n.type === 'business.rejected' || (n.type === 'business.change_decided' && negative(n)))) {
    return () => router.push({ pathname: '/business/new', params: { id: d.businessId! } });
  }
  if (d.slug && !negative(n)) return () => router.push({ pathname: '/business/[slug]', params: { slug: d.slug! } });
  return null;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** In-app notifications (moderation decisions, report outcomes…). Works without push, including in Expo Go. */
export default function Notifications() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  useFocusEffect(React.useCallback(() => { setStatusBarStyle('light'); return () => setStatusBarStyle('dark'); }, []));

  const list = useInfiniteQuery({
    queryKey: ['notifications'],
    initialPageParam: 1,
    enabled: !!user,
    queryFn: ({ pageParam }) => api.getPaged<NotificationRow & { unreadTotal?: number }>('/notifications', { page: pageParam, pageSize: 20 }),
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] });
  const read = useMutation({ mutationFn: (id: string) => api.send('POST', `/notifications/${id}/read`), onSuccess: refresh });
  const readAll = useMutation({ mutationFn: () => api.send('POST', '/notifications/read-all'), onSuccess: refresh });

  const all = list.data?.pages.flatMap((p) => p.items) ?? [];
  const unread = list.data?.pages[0]?.items[0]?.unreadTotal ?? all.filter((n) => !n.readAt).length;
  const items = unreadOnly ? all.filter((n) => !n.readAt) : all;

  // Group by day: Today, Yesterday, Earlier.
  const today = startOfDay(new Date());
  const sections = (['today', 'yesterday', 'earlier'] as const)
    .map((key) => ({
      key,
      title: t(key),
      data: items.filter((n) => {
        const d = startOfDay(new Date(n.createdAt));
        return key === 'today' ? d === today : key === 'yesterday' ? d === today - 86_400_000 : d < today - 86_400_000;
      }),
    }))
    .filter((sct) => sct.data.length);

  const when = (iso: string) => {
    const d = new Date(iso);
    const mins = Math.floor((Date.now() - d.getTime()) / 60_000);
    if (mins < 1) return t('justNow');
    if (mins < 60) return `${mins} ${t('minAgo')}`;
    if (startOfDay(d) === today) return `${Math.floor(mins / 60)} ${t('hAgo')}`;
    return d.toLocaleString(locale === 'km' ? 'km-KH' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  const header = (
    <View style={[s.header, { paddingTop: insets.top + 8 }]}>
      <View style={s.bar}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/account'))} accessibilityRole="button" accessibilityLabel={t('back')} hitSlop={8} style={s.round}>
          <Ionicons name="chevron-back" size={22} color="#fff" />
        </Pressable>
        {user && unread > 0 && (
          <Pressable onPress={() => readAll.mutate()} disabled={readAll.isPending} accessibilityRole="button" style={({ pressed }) => [s.readAll, pressed && { opacity: 0.8 }]}>
            {readAll.isPending ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="checkmark-done" size={18} color="#fff" />}
            <Text style={s.readAllText}>{t('markAllRead')}</Text>
          </Pressable>
        )}
      </View>
      <Text style={s.title} accessibilityRole="header">{t('inbox')}</Text>
      {user && <Text style={s.sub}>{unread > 0 ? `${unread} ${t('unreadCount')}` : t('notifEmpty')}</Text>}
      {user && (
        <View style={s.tabs} accessibilityRole="tablist">
          {[false, true].map((u) => (
            <Pressable key={String(u)} onPress={() => setUnreadOnly(u)} accessibilityRole="tab" accessibilityState={{ selected: unreadOnly === u }} style={[s.tab, unreadOnly === u && s.tabOn]}>
              <Text style={[s.tabText, unreadOnly === u && s.tabTextOn]}>{u ? t('unread') : t('allTab')}</Text>
              {u && unread > 0 && <View style={s.tabBadge}><Text style={s.tabBadgeText}>{unread}</Text></View>}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );

  if (!user) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.sand }}>
        <Stack.Screen options={{ headerShown: false }} />
        {header}
        <Empty icon="bell-outline" title={t('notifLogin')} body={t('notifEmptySub')}>
          <Button title={t('login')} onPress={() => router.navigate('/account')} />
        </Empty>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }}>
      <Stack.Screen options={{ headerShown: false }} />
      <SectionList
        sections={sections}
        keyExtractor={(n) => n.id}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 32 }}
        onRefresh={() => { void list.refetch(); }}
        refreshing={list.isRefetching && !list.isFetchingNextPage}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        renderSectionHeader={({ section }) => <Text style={s.section}>{section.title}</Text>}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        renderItem={({ item: n }) => {
          const k = kindOf(n);
          const meta = negative(n) && k !== 'rejected' ? { ...KIND[k], color: KIND.rejected.color } : KIND[k];
          const go = target(n);
          const unreadItem = !n.readAt;
          return (
            <Pressable
              onPress={() => { if (unreadItem) read.mutate(n.id); go?.(); }}
              accessibilityRole="button"
              accessibilityState={{ selected: unreadItem }}
              accessibilityHint={go ? t('tapToOpen') : unreadItem ? t('markRead') : undefined}
              style={({ pressed }) => [s.item, unreadItem && s.itemUnread, pressed && { opacity: 0.85 }]}
            >
              <View style={[s.icon, { backgroundColor: `${meta.color}1a` }]}>
                <MaterialCommunityIcons name={meta.icon} size={22} color={meta.color} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[s.kind, { color: meta.color }]}>{t(`ntype_${k}` as never)}</Text>
                  <Text style={s.time}>· {when(n.createdAt)}</Text>
                </View>
                <Text style={[s.itemTitle, unreadItem && { fontWeight: '800' }]}>{n.title}</Text>
                {n.body ? <Text style={s.body} numberOfLines={3}>{n.body}</Text> : null}
              </View>
              <View style={{ alignItems: 'center', gap: 10 }}>
                {unreadItem && <View style={s.dot} accessibilityLabel={t('unread')} />}
                {go && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          list.isLoading ? <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />
            : list.isError ? <Empty icon="wifi-off" title={t('error')}><Button title={t('retry')} variant="outline" onPress={() => list.refetch()} /></Empty>
            : <Empty icon="bell-check-outline" title={t('notifEmpty')} body={t('notifEmptySub')} />
        }
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={colors.brand} style={{ marginTop: 12 }} /> : undefined}
      />
    </View>
  );
}

function Empty({ icon, title, body, children }: { icon: IconName; title: string; body?: string; children?: React.ReactNode }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}><MaterialCommunityIcons name={icon} size={40} color={colors.brand} /></View>
      <Text style={s.emptyTitle}>{title}</Text>
      {body ? <Text style={s.emptyBody}>{body}</Text> : null}
      {children ? <View style={{ alignSelf: 'stretch', marginTop: 6 }}>{children}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  header: { backgroundColor: colors.brandDark, paddingHorizontal: 16, paddingBottom: 16, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, marginBottom: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  readAll: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.14)' },
  readAllText: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', marginTop: 12 },
  sub: { color: 'rgba(255,255,255,0.8)', fontSize: 14, marginTop: 2 },
  tabs: { flexDirection: 'row', gap: 6, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12, padding: 4, marginTop: 14, alignSelf: 'flex-start' },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 36, borderRadius: 9 },
  tabOn: { backgroundColor: '#fff' },
  tabText: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '700' },
  tabTextOn: { color: colors.brandDark },
  tabBadge: { minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: '#f59e0b', alignItems: 'center', justifyContent: 'center' },
  tabBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  section: { fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 8 },
  item: { marginHorizontal: 16, flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  itemUnread: { backgroundColor: '#f4faf6', borderColor: colors.brandLine },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  kind: { fontSize: 12, fontWeight: '800' },
  time: { fontSize: 12, color: colors.muted },
  itemTitle: { fontSize: 15, fontWeight: '600', color: colors.ink, lineHeight: 20 },
  body: { fontSize: 13.5, color: colors.muted, lineHeight: 19 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand, marginTop: 4 },
  empty: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 48, gap: 8 },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  emptyBody: { fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 20 },
});
