import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import * as React from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DateTile, EventCard, useCountdown } from '@/components/events';
import { s as hs } from '@/components/home';
import { Button } from '@/components/ui';
import { api, mediaUrl, SITE_URL } from '@/lib/api';
import { addToCalendar, dateLine, eventText, eventTitle, hasEnded, isMultiDay, mapsUrl, timeLine, type EventItem } from '@/lib/events';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

const safeUrl = (u: string | null | undefined) => (u && /^https?:\/\//i.test(u) ? u : null);

/** One event: green header with the date, then when & where, the description and other upcoming events. */
export default function EventScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const countdown = useCountdown();
  const q = useQuery({ queryKey: ['event', slug], queryFn: () => api.get<EventItem>(`/events/${encodeURIComponent(slug)}`), enabled: !!slug });
  const others = useQuery({ queryKey: ['events', 'upcoming'], queryFn: () => api.getPaged<EventItem>('/events', { pageSize: 30 }) });
  const [scrolled, setScrolled] = React.useState(false);
  useFocusEffect(React.useCallback(() => { setStatusBarStyle('light'); return () => setStatusBarStyle('dark'); }, []));

  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: colors.sand }}><Stack.Screen options={{ headerShown: false }} /><ActivityIndicator style={{ marginTop: insets.top + 80 }} color={colors.brand} /></View>;
  if (!q.data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.sand, padding: 16, paddingTop: insets.top + 60, gap: 12 }}>
        <Stack.Screen options={{ headerShown: false }} />
        <Text style={s.muted}>{t('error')}</Text>
        <Button title={t('retry')} variant="outline" onPress={() => q.refetch()} />
        <Button title={t('evSeeUpcoming')} variant="outline" onPress={() => router.replace('/events')} />
      </View>
    );
  }
  const e = q.data;
  const ended = hasEnded(e);
  const webUrl = `${SITE_URL}/${locale}/events/${e.slug}`;
  const more = safeUrl(e.url);
  const paragraphs = eventText(e, locale).split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const rest = (others.data?.items ?? []).filter((o) => o.id !== e.id).slice(0, 3);

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} scrollEventThrottle={64}
        onScroll={(ev) => { const past = ev.nativeEvent.contentOffset.y > 40; if (past !== scrolled) setScrolled(past); }}>
        {/* Header */}
        <View style={[s.header, { paddingTop: insets.top + 8 }]}>
          {e.cover?.url ? <Image source={{ uri: mediaUrl(e.cover.url) }} style={[StyleSheet.absoluteFill, { opacity: 0.25 }]} resizeMode="cover" accessibilityIgnoresInvertColors />
            : <MaterialCommunityIcons name="calendar-star" size={170} color="rgba(255,255,255,0.08)" style={{ position: 'absolute', right: -24, bottom: -10 }} />}
          <View style={s.bar}>
            <Round icon="chevron-back" label={t('cancel')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/events'))} />
            <Round icon="share-social-outline" label={t('share')} onPress={() => Share.share({ message: `${eventTitle(e, locale)} — ${webUrl}` })} />
          </View>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start', marginTop: 14 }}>
            <DateTile iso={e.startsAt} muted={ended} large />
            <View style={{ flex: 1, gap: 8 }}>
              <View style={[s.status, ended && { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
                {!ended && <View style={s.dot} />}
                <Text style={[s.statusText, ended && { color: '#fff' }]}>{countdown(e)}</Text>
              </View>
              <Text style={s.title} accessibilityRole="header">{eventTitle(e, locale)}</Text>
            </View>
          </View>
        </View>

        {/* Main actions, overlapping the header */}
        <View style={s.actions}>
          {!ended && (
            <Pressable onPress={() => addToCalendar(e, locale, webUrl)} accessibilityRole="button" style={({ pressed }) => [s.action, pressed && { opacity: 0.7 }]}>
              <View style={s.actionIcon}><MaterialCommunityIcons name="calendar-plus" size={20} color={colors.brand} /></View>
              <Text style={s.actionText} numberOfLines={2}>{t('evAddCal')}</Text>
            </Pressable>
          )}
          {e.location && (
            <Pressable onPress={() => Linking.openURL(mapsUrl(e.location!))} accessibilityRole="button" style={({ pressed }) => [s.action, pressed && { opacity: 0.7 }]}>
              <View style={s.actionIcon}><Ionicons name="navigate-outline" size={19} color={colors.brand} /></View>
              <Text style={s.actionText} numberOfLines={2}>{t('evOpenMap')}</Text>
            </Pressable>
          )}
          <Pressable onPress={() => Share.share({ message: `${eventTitle(e, locale)} — ${webUrl}` })} accessibilityRole="button" style={({ pressed }) => [s.action, pressed && { opacity: 0.7 }]}>
            <View style={s.actionIcon}><Ionicons name="share-social-outline" size={19} color={colors.brand} /></View>
            <Text style={s.actionText} numberOfLines={2}>{t('share')}</Text>
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: 16, gap: 16, marginTop: 16 }}>
          {ended && (
            <View style={s.notice} accessibilityRole="alert">
              <Ionicons name="information-circle-outline" size={20} color={colors.muted} />
              <Text style={{ flex: 1, color: colors.ink, fontSize: 14 }}>{t('evEndedNotice')}</Text>
              <Text style={s.link} onPress={() => router.replace('/events')}>{t('evSeeUpcoming')}</Text>
            </View>
          )}

          {/* When & where */}
          <View style={s.card}>
            <Text style={s.cardTitle}>{t('evWhenWhere')}</Text>
            <Row icon="calendar-outline" label={t('evDate')} value={dateLine(e, locale)} />
            <Row icon="time-outline" label={t('evTime')} value={`${timeLine(e, locale)}${isMultiDay(e) ? ` · ${t('evEachDay')}` : ''}`} sub={t('evCambodiaTime')} />
            {e.location && <Row icon="location-outline" label={t('evPlace')} value={e.location} link={{ label: t('evOpenMap'), onPress: () => Linking.openURL(mapsUrl(e.location!)) }} />}
          </View>

          {/* About */}
          <View style={{ gap: 10 }}>
            <Text style={hs.sectionTitle} accessibilityRole="header">{t('evAbout')}</Text>
            {paragraphs.length ? paragraphs.map((p, i) => <Text key={i} style={s.body}>{p}</Text>) : <Text style={s.muted}>{t('evNoDesc')}</Text>}
            {more && <Button title={t('evMoreInfo')} variant="outline" onPress={() => Linking.openURL(more)} />}
          </View>

          {rest.length > 0 && (
            <View style={{ gap: 10, marginTop: 8 }}>
              <Text style={hs.sectionTitle} accessibilityRole="header">{t('evOthers')}</Text>
              {rest.map((o) => <EventCard key={o.id} e={o} />)}
            </View>
          )}
        </View>
      </ScrollView>
      {scrolled && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.brandDark }} />}
    </View>
  );
}

function Round({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => [s.round, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={22} color="#fff" />
    </Pressable>
  );
}

function Row({ icon, label, value, sub, link }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; sub?: string; link?: { label: string; onPress: () => void } }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <View style={s.rowIcon}><Ionicons name={icon} size={18} color={colors.brand} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>{value}</Text>
        {sub && <Text style={{ fontSize: 12, color: colors.muted }}>{sub}</Text>}
        {link && <Text style={[s.link, { marginTop: 2 }]} onPress={link.onPress} accessibilityRole="link">{link.label}</Text>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14 },
  header: { backgroundColor: colors.brandDark, paddingHorizontal: 16, paddingBottom: 52, overflow: 'hidden' },
  bar: { flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  status: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.brand },
  statusText: { fontSize: 12, fontWeight: '800', color: colors.brandDark },
  title: { color: '#fff', fontSize: 24, fontWeight: '800', lineHeight: 31 },
  actions: { marginTop: -32, marginHorizontal: 16, flexDirection: 'row', gap: 4, padding: 10, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, elevation: 3, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  action: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 4, minHeight: 64 },
  actionIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 12, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: 12, borderRadius: 14, backgroundColor: '#f3f1ec', borderWidth: 1, borderColor: colors.line },
  link: { color: colors.brand, fontSize: 14, fontWeight: '700' },
  card: { padding: 16, gap: 14, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  rowIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  body: { fontSize: 16, lineHeight: 26, color: colors.ink },
});
