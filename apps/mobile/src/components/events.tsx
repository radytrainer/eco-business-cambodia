import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dateLine, dateParts, daysUntil, eventTitle, hasEnded, isMultiDay, timeLine, type EventItem } from '@/lib/events';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

/** "In 8 days", "Tomorrow", "Today", "Happening now" or "Ended". */
export function useCountdown() {
  const { t } = useI18n();
  return React.useCallback((e: EventItem) => {
    if (hasEnded(e)) return t('evEnded');
    const d = daysUntil(e);
    return d === null ? t('evNow') : d === 0 ? t('today') : d === 1 ? t('evTomorrow') : t('evInDays').replace('{n}', String(d));
  }, [t]);
}

/** Calendar-page style date: coloured month strip, big day number, weekday. */
export function DateTile({ iso, muted, large }: { iso: string; muted?: boolean; large?: boolean }) {
  const { locale } = useI18n();
  const d = dateParts(iso, locale);
  return (
    <View style={[s.tile, large && s.tileLg, muted && { borderColor: colors.line }]} accessible accessibilityLabel={`${d.weekday} ${d.day} ${d.month}`}>
      <Text style={[s.tileMonth, large && { fontSize: 12, paddingVertical: 4 }, muted && s.tileMonthMuted]} numberOfLines={1}>{d.month}</Text>
      <Text style={[s.tileDay, large && { fontSize: 32, paddingTop: 6 }, muted && { color: colors.muted }]}>{d.day}</Text>
      <Text style={[s.tileWeekday, large && { fontSize: 12, paddingBottom: 8 }]} numberOfLines={1}>{d.weekday}</Text>
    </View>
  );
}

/** One event as a tappable card: date tile, status, title, time and place. */
export function EventCard({ e, muted, compact }: { e: EventItem; muted?: boolean; compact?: boolean }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const countdown = useCountdown();
  const multi = isMultiDay(e);
  return (
    <Pressable onPress={() => router.push({ pathname: '/event/[slug]', params: { slug: e.slug } })} accessibilityRole="button"
      style={({ pressed }) => [s.card, muted && { backgroundColor: colors.sand }, compact && { width: 290 }, pressed && { opacity: 0.85 }]}>
      <DateTile iso={e.startsAt} muted={muted} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <View style={[s.badge, muted && { backgroundColor: '#efece5' }]}><Text style={[s.badgeText, muted && { color: colors.muted }]}>{countdown(e)}</Text></View>
          {multi && <View style={[s.badge, { backgroundColor: '#efece5', flexDirection: 'row', alignItems: 'center', gap: 3 }]}><MaterialCommunityIcons name="repeat" size={11} color={colors.muted} /><Text style={[s.badgeText, { color: colors.muted }]}>{t('evMultiDay')}</Text></View>}
        </View>
        <Text style={[s.title, muted && { color: colors.muted }]} numberOfLines={2}>{eventTitle(e, locale)}</Text>
        <View style={s.metaRow}><Ionicons name="time-outline" size={14} color={colors.muted} /><Text style={s.meta} numberOfLines={1}>{multi ? dateLine(e, locale) : timeLine(e, locale)}</Text></View>
        {e.location && <View style={s.metaRow}><Ionicons name="location-outline" size={14} color={colors.muted} /><Text style={s.meta} numberOfLines={1}>{e.location}</Text></View>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} style={{ alignSelf: 'center' }} />
    </Pressable>
  );
}

export const s = StyleSheet.create({
  tile: { width: 58, alignSelf: 'flex-start', borderRadius: 12, borderWidth: 1, borderColor: colors.brandLine, backgroundColor: '#fff', overflow: 'hidden', alignItems: 'center' },
  tileLg: { width: 84, borderColor: 'rgba(255,255,255,0.4)' },
  tileMonth: { alignSelf: 'stretch', textAlign: 'center', backgroundColor: colors.brand, color: '#fff', fontSize: 11, fontWeight: '800', paddingVertical: 2, textTransform: 'uppercase', letterSpacing: 0.5 },
  tileMonthMuted: { backgroundColor: '#efece5', color: colors.muted },
  tileDay: { fontSize: 22, fontWeight: '800', color: colors.ink, paddingTop: 4, fontVariant: ['tabular-nums'] },
  tileWeekday: { fontSize: 11, color: colors.muted, paddingBottom: 6 },
  card: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.brandSoft },
  badgeText: { fontSize: 12, fontWeight: '700', color: colors.brandDark },
  title: { fontSize: 16, fontWeight: '700', color: colors.ink, lineHeight: 21 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  meta: { flex: 1, fontSize: 13, color: colors.muted },
});
