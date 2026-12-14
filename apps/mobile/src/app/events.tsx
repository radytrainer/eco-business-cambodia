import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as React from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EventCard, useCountdown } from '@/components/events';
import { Hero, s as hs } from '@/components/home';
import { Button } from '@/components/ui';
import { api, SITE_URL } from '@/lib/api';
import { addToCalendar, dateLine, dateParts, eventText, eventTitle, isMultiDay, monthLabel, timeLine, type EventItem } from '@/lib/events';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

/** Events: Upcoming / Past tabs, a "Next up" card, then the rest grouped by month. */
export default function Events() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [tab, setTab] = React.useState<'upcoming' | 'past'>('upcoming');
  const upcoming = useQuery({ queryKey: ['events', 'upcoming'], queryFn: () => api.getPaged<EventItem>('/events', { pageSize: 30 }) });
  // "past" is only sent when true: the API reads any value given as "yes".
  const past = useQuery({ queryKey: ['events', 'past'], queryFn: () => api.getPaged<EventItem>('/events', { pageSize: 30, past: true }) });
  const countdown = useCountdown();
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = React.useState(false);

  const [next, ...later] = upcoming.data?.items ?? [];
  const months = React.useMemo(() => {
    const out: { label: string; items: EventItem[] }[] = [];
    for (const e of later) {
      const label = monthLabel(e.startsAt, locale);
      const last = out.at(-1);
      if (last?.label === label) last.items.push(e);
      else out.push({ label, items: [e] });
    }
    return out;
  }, [later, locale]);

  const active = tab === 'upcoming' ? upcoming : past;
  const refresh = () => { upcoming.refetch(); past.refetch(); };
  const pageUrl = (e: EventItem) => `${SITE_URL}/${locale}/events/${e.slug}`;
  const open = (e: EventItem) => router.push({ pathname: '/event/[slug]', params: { slug: e.slug } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} scrollEventThrottle={64}
        onScroll={(ev) => { const past = ev.nativeEvent.contentOffset.y > 40; if (past !== scrolled) setScrolled(past); }}
        refreshControl={<RefreshControl refreshing={upcoming.isRefetching || past.isRefetching} onRefresh={refresh} tintColor={colors.brand} />}>
        <Hero back icon="calendar-star" overlap>
          <Text style={[hs.heroTitle, { marginTop: 8 }]} accessibilityRole="header">{t('evTitle')}</Text>
          <Text style={styles.heroSub}>{t('evSub')}</Text>
        </Hero>

        {/* Upcoming / Past */}
        <View style={styles.tabs} accessibilityRole="tablist">
          {(['upcoming', 'past'] as const).map((k) => {
            const on = tab === k;
            const n = (k === 'upcoming' ? upcoming : past).data?.meta.total;
            return (
              <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.tab, on && styles.tabOn]}>
                <Ionicons name={k === 'upcoming' ? 'calendar-outline' : 'time-outline'} size={17} color={on ? '#fff' : colors.muted} />
                <Text style={[styles.tabText, on && { color: '#fff' }]}>{t(k === 'upcoming' ? 'evUpcoming' : 'evPast')}</Text>
                {n !== undefined && <View style={[styles.count, on && { backgroundColor: 'rgba(255,255,255,0.22)' }]}><Text style={[styles.countText, on && { color: '#fff' }]}>{n}</Text></View>}
              </Pressable>
            );
          })}
        </View>

        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          {active.isLoading ? <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} /> : active.isError ? (
            <View style={{ gap: 12, marginTop: 20 }}>
              <Text style={styles.muted}>{t('error')}</Text>
              <Button title={t('retry')} variant="outline" onPress={() => active.refetch()} />
            </View>
          ) : tab === 'upcoming' ? (
            next ? (
              <>
                <Text style={styles.eyebrow}>{t('evNextUp')}</Text>
                {/* Next up */}
                <Pressable onPress={() => open(next)} accessibilityRole="button" style={({ pressed }) => [styles.next, pressed && { opacity: 0.92 }]}>
                  <View style={styles.nextTop}>
                    <MaterialCommunityIcons name="recycle" size={150} color="rgba(255,255,255,0.10)" style={{ position: 'absolute', right: -20, bottom: -30 }} />
                    <View style={styles.pill}><View style={styles.dot} /><Text style={styles.pillText}>{countdown(next)}</Text></View>
                    <View style={{ alignItems: 'center' }}>
                      <Text style={styles.bigMonth}>{dateParts(next.startsAt, locale).month}</Text>
                      <Text style={styles.bigDay}>{dateParts(next.startsAt, locale).day}</Text>
                      <Text style={styles.bigWeekday}>{dateParts(next.startsAt, locale).weekday}</Text>
                    </View>
                  </View>
                  <View style={{ padding: 16, gap: 10 }}>
                    <Text style={styles.nextTitle}>{eventTitle(next, locale)}</Text>
                    <Fact icon="calendar-outline" text={dateLine(next, locale)} />
                    <Fact icon="time-outline" text={`${timeLine(next, locale)}${isMultiDay(next) ? ` · ${t('evEachDay')}` : ''}`} />
                    {next.location && <Fact icon="location-outline" text={next.location} />}
                    {!!eventText(next, locale) && <Text style={styles.desc} numberOfLines={3}>{eventText(next, locale).split('\n')[0]}</Text>}
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                      <Pressable onPress={() => open(next)} accessibilityRole="button" style={({ pressed }) => [styles.btn, styles.btnPrimary, pressed && { opacity: 0.85 }]}>
                        <Text style={styles.btnPrimaryText}>{t('evDetails')}</Text><Ionicons name="arrow-forward" size={16} color="#fff" />
                      </Pressable>
                      <Pressable onPress={() => addToCalendar(next, locale, pageUrl(next))} accessibilityRole="button" accessibilityLabel={t('evAddCal')} style={({ pressed }) => [styles.btn, styles.btnOutline, pressed && { opacity: 0.7 }]}>
                        <MaterialCommunityIcons name="calendar-plus" size={18} color={colors.brand} /><Text style={styles.btnOutlineText} numberOfLines={1}>{t('evAddCal')}</Text>
                      </Pressable>
                    </View>
                  </View>
                </Pressable>

                {months.length > 0 && <Text style={[hs.sectionTitle, { marginTop: 16 }]} accessibilityRole="header">{t('evAlsoComing')}</Text>}
                {months.map((m) => (
                  <View key={m.label} style={{ gap: 10 }}>
                    <View style={styles.monthRow}><Text style={styles.month}>{m.label}</Text><View style={styles.rule} /></View>
                    {m.items.map((e) => <EventCard key={e.id} e={e} />)}
                  </View>
                ))}
              </>
            ) : <Empty icon="calendar-blank-outline" title={t('evNone')} text={t('evNoneSub')} action={(past.data?.meta.total ?? 0) > 0 ? { label: t('evPast'), onPress: () => setTab('past') } : undefined} />
          ) : past.data?.items.length ? (
            past.data.items.map((e) => <EventCard key={e.id} e={e} muted />)
          ) : <Empty icon="history" title={t('evNoPast')} text={t('evNoneSub')} action={{ label: t('evSeeUpcoming'), onPress: () => setTab('upcoming') }} />}

          {/* For organisers */}
          <View style={styles.cta}>
            <View style={styles.ctaIcon}><MaterialCommunityIcons name="calendar-plus" size={24} color={colors.brand} /></View>
            <Text style={styles.ctaTitle}>{t('evOrganiser')}</Text>
            <Text style={styles.muted}>{t('evOrganiserSub')}</Text>
            <Button title={t('evSuggest')} variant="outline" onPress={() => router.push({ pathname: '/contact', params: { topic: 'event' } })} />
          </View>
        </View>
      </ScrollView>
      {/* Keep the light status-bar text readable once the green header scrolls away */}
      {scrolled && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.brandDark }} />}
    </View>
  );
}

function Fact({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={styles.factIcon}><Ionicons name={icon} size={16} color={colors.brand} /></View>
      <Text style={{ flex: 1, fontSize: 14, color: colors.ink }}>{text}</Text>
    </View>
  );
}

function Empty({ icon, title, text, action }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; title: string; text: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><MaterialCommunityIcons name={icon} size={30} color={colors.muted} /></View>
      <Text style={styles.ctaTitle}>{title}</Text>
      <Text style={[styles.muted, { textAlign: 'center' }]}>{text}</Text>
      {action && <Button title={action.label} variant="outline" onPress={action.onPress} />}
    </View>
  );
}

const styles = StyleSheet.create({
  heroSub: { color: 'rgba(255,255,255,0.85)', fontSize: 15, lineHeight: 22, marginTop: 6 },
  tabs: { marginTop: -28, marginHorizontal: 16, marginBottom: 16, flexDirection: 'row', gap: 6, padding: 6, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, elevation: 3, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  tab: { flex: 1, minHeight: 44, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tabOn: { backgroundColor: colors.brand },
  tabText: { fontSize: 15, fontWeight: '700', color: colors.muted },
  count: { minWidth: 22, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, backgroundColor: colors.sand, alignItems: 'center' },
  countText: { fontSize: 12, fontWeight: '800', color: colors.muted },
  eyebrow: { fontSize: 13, fontWeight: '800', color: colors.brand, textTransform: 'uppercase', letterSpacing: 0.6 },
  next: { borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', elevation: 2, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  nextTop: { height: 170, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  pill: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.brand },
  pillText: { fontSize: 12, fontWeight: '800', color: colors.brandDark },
  bigMonth: { color: 'rgba(255,255,255,0.9)', fontSize: 13, fontWeight: '800', letterSpacing: 2, textTransform: 'uppercase' },
  bigDay: { color: '#fff', fontSize: 64, fontWeight: '800', lineHeight: 70 },
  bigWeekday: { color: 'rgba(255,255,255,0.9)', fontSize: 13 },
  nextTitle: { fontSize: 21, fontWeight: '800', color: colors.ink, lineHeight: 27 },
  factIcon: { width: 30, height: 30, borderRadius: 9, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  desc: { fontSize: 14, lineHeight: 21, color: colors.muted },
  btn: { flex: 1, minHeight: 46, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10 },
  btnPrimary: { backgroundColor: colors.brand },
  btnPrimaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  btnOutline: { borderWidth: 1, borderColor: colors.brandLine, backgroundColor: '#fff' },
  btnOutlineText: { color: colors.brandDark, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  month: { fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  rule: { flex: 1, height: 1, backgroundColor: colors.line },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 32, paddingHorizontal: 20, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line, backgroundColor: colors.surface },
  emptyIcon: { width: 60, height: 60, borderRadius: 18, backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  cta: { marginTop: 20, padding: 18, gap: 8, borderRadius: 20, backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: colors.brandLine },
  ctaIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  ctaTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
});
