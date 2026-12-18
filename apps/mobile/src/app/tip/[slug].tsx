import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import * as React from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isPublicLicence } from '@eco/shared-types';
import { Button } from '@/components/ui';
import { api, mediaUrl, SITE_URL } from '@/lib/api';
import { htmlToBlocks, type TableRow, type TextBlock } from '@/lib/html';
import { useI18n } from '@/lib/i18n';
import { typeIcon } from '@/lib/tips';
import { colors } from '@/lib/theme';

const safeUrl = (u: string | null | undefined) => (u && /^https?:\/\//i.test(u) ? u : null);

/** One tip: cover with round buttons, a card with type, topic, title and source, then the text and attribution. */
export default function Tip() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const q = useQuery({ queryKey: ['article', slug, locale], queryFn: () => api.articles.bySlug(slug, locale), enabled: !!slug });
  const blocks = React.useMemo(() => (q.data ? htmlToBlocks(q.data.body) : []), [q.data]);
  const [scrolled, setScrolled] = React.useState(false);
  useFocusEffect(React.useCallback(() => { setStatusBarStyle('light'); return () => setStatusBarStyle('dark'); }, []));

  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: colors.sand }}><Stack.Screen options={{ headerShown: false }} /><ActivityIndicator style={{ marginTop: insets.top + 80 }} color={colors.brand} /></View>;
  if (!q.data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.sand, padding: 16, paddingTop: insets.top + 60, gap: 12 }}>
        <Stack.Screen options={{ headerShown: false }} />
        <Text style={s.muted}>{t('error')}</Text>
        <Button title={t('retry')} variant="outline" onPress={() => q.refetch()} />
      </View>
    );
  }
  const a = q.data;
  const source = safeUrl(a.sourceUrl);
  const license = isPublicLicence(a.license) ? a.license : null; // the API already filters; kept as a safety net
  const norm = (x: string) => x.replace(/\s+/g, ' ').trim().toLowerCase();
  // Imported articles often repeat the summary as their first paragraph: show it once.
  const firstText = blocks.find((b): b is TextBlock => b.kind === 'p')?.text ?? '';
  const lead = a.excerpt && !norm(firstText).startsWith(norm(a.excerpt).slice(0, 60)) ? a.excerpt : null;
  const video = a.type === 'VIDEO' ? safeUrl(a.mediaUrl) : null;
  const webUrl = `${SITE_URL}/${locale}/learn/${a.slug}`;
  const date = a.publishedAt ? new Date(a.publishedAt).toLocaleDateString(locale === 'km' ? 'km-KH' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} scrollEventThrottle={64}
        onScroll={(e) => { const past = e.nativeEvent.contentOffset.y > 180; if (past !== scrolled) setScrolled(past); }}>
        <View style={s.cover}>
          {a.coverUrl ? <Image source={{ uri: mediaUrl(a.coverUrl) }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
            : <MaterialCommunityIcons name={typeIcon(a.type)} size={160} color="rgba(255,255,255,0.12)" style={{ position: 'absolute', right: -10, bottom: 10 }} />}
          <View style={s.shade} />
          <View style={[s.bar, { top: insets.top + 8 }]}>
            <Round icon="chevron-back" label={t('cancel')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/tips'))} />
            <Round icon="share-social-outline" label={t('share')} onPress={() => Share.share({ message: `${a.title} — ${webUrl}` })} />
          </View>
          {video && (
            <Pressable onPress={() => Linking.openURL(video)} accessibilityRole="button" accessibilityLabel={t('watchVideo')} style={s.play}>
              <Ionicons name="play" size={32} color="#fff" />
            </Pressable>
          )}
        </View>

        <View style={s.sheet}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <View style={s.badge}><MaterialCommunityIcons name={typeIcon(a.type)} size={13} color={colors.brandDark} /><Text style={s.badgeText}>{t(`type_${a.type}` as never)}</Text></View>
            {a.categoryName && <Text style={s.category}>{a.categoryName}</Text>}
          </View>
          <Text accessibilityRole="header" style={s.title}>{a.title}</Text>
          <Text style={s.meta}>{[a.authorName ?? a.sourceName, date].filter(Boolean).join(' · ')}</Text>
          {video && (
            <Pressable onPress={() => Linking.openURL(video)} accessibilityRole="button" style={({ pressed }) => [s.videoBtn, pressed && { opacity: 0.85 }]}>
              <Ionicons name="play-circle" size={22} color="#fff" />
              <Text style={s.videoBtnText}>{t('watchVideo')}</Text>
            </Pressable>
          )}
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 14 }}>
          {lead ? <Text style={s.lead}>{lead}</Text> : null}
          {blocks.map((b, i) =>
            b.kind === 'table' ? (
              <Table key={i} rows={b.rows} />
            ) : b.kind === 'h' ? (
              <Text key={i} accessibilityRole="header" style={s.h}>{b.text}</Text>
            ) : b.kind === 'li' ? (
              <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
                <View style={s.dot} />
                <Text style={[s.body, { flex: 1 }]}>{b.text}</Text>
              </View>
            ) : (
              <Text key={i} style={s.body}>{b.text}</Text>
            ),
          )}

          {(a.sourceName || a.sourceAuthor || license) && (
            // Attribution for third-party content must stay visible (see docs/copyright).
            <View style={s.source}>
              <MaterialCommunityIcons name="information-outline" size={18} color={colors.muted} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.sourceText}>
                  {t('source')}: {[a.sourceName, a.sourceAuthor].filter(Boolean).join(' — ')}{license ? ` (${license})` : ''}
                </Text>
                {source ? <Text style={s.sourceLink} onPress={() => Linking.openURL(source)} numberOfLines={1}>{source}</Text> : null}
              </View>
            </View>
          )}
          <Button title={t('readOnWebsite')} variant="outline" onPress={() => Linking.openURL(webUrl)} />
        </View>
      </ScrollView>
      {scrolled && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.brandDark }} />}
    </View>
  );
}

/** Fills the screen width; with many columns it scrolls sideways instead of squeezing the text. */
function Table({ rows }: { rows: TableRow[] }) {
  const { width } = useWindowDimensions();
  const cell = Math.max(110, Math.floor((width - 42) / rows[0].cells.length)); // 20 padding each side + 1 outer border
  return (
    <ScrollView horizontal>
      <View style={s.table}>
        {rows.map((r, y) => (
          <View key={y} style={[s.row, y > 0 && s.rowLine, r.header && { backgroundColor: colors.brandSoft }]}>
            {r.cells.map((text, x) => (
              <Text key={x} style={[s.cell, { width: cell }, x > 0 && s.cellLine, r.header && { fontWeight: '700' }]}>{text}</Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Round({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => [s.round, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={22} color="#fff" />
    </Pressable>
  );
}

const s = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14 },
  cover: { height: 260, backgroundColor: colors.brandDark, overflow: 'hidden' },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.22)' },
  bar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.38)', alignItems: 'center', justifyContent: 'center' },
  play: { position: 'absolute', top: '50%', left: '50%', marginTop: -32, marginLeft: -32, width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  sheet: { marginTop: -28, marginHorizontal: 12, backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 8, borderWidth: 1, borderColor: colors.line, elevation: 3, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.brandSoft },
  badgeText: { fontSize: 12, fontWeight: '700', color: colors.brandDark },
  category: { fontSize: 13, fontWeight: '600', color: colors.brand },
  title: { fontSize: 23, fontWeight: '800', color: colors.ink, lineHeight: 30 },
  meta: { fontSize: 13, color: colors.muted },
  videoBtn: { marginTop: 6, minHeight: 46, borderRadius: 12, backgroundColor: colors.brand, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  videoBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  lead: { fontSize: 17, lineHeight: 27, color: colors.ink, fontWeight: '500' },
  h: { fontSize: 19, fontWeight: '800', color: colors.ink, marginTop: 8 },
  body: { fontSize: 16, lineHeight: 26, color: colors.ink },
  table: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surface },
  row: { flexDirection: 'row' },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  cell: { padding: 10, fontSize: 15, lineHeight: 22, color: colors.ink },
  cellLine: { borderLeftWidth: 1, borderLeftColor: colors.line },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.brand, marginTop: 10 },
  source: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, marginTop: 8 },
  sourceText: { fontSize: 13, color: colors.muted, lineHeight: 19 },
  sourceLink: { fontSize: 13, color: colors.brandDark },
});
