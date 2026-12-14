import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { CalculatorDto } from '@eco/shared-types';
import { CalculatorPanel } from '@/components/calculator-panel';
import { Hero, SectionHeader, s as hs } from '@/components/home';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';
import { calculatorIcon, calculatorTheme, shortCalcName } from '@/lib/calculators';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

/**
 * Calculators hub. Every calculator is a small illustrated card in a row at the top (business calculators first);
 * tapping one opens it right below, like a tab. ?calc=<slug> opens a given calculator.
 */
export default function Calculators() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { calc: wanted } = useLocalSearchParams<{ calc?: string }>();
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = React.useState(false); // solid strip behind the status bar once the header is gone
  const q = useQuery({ queryKey: ['calculators', locale], queryFn: () => api.calculators.list(locale) });
  const calcs = React.useMemo(() => {
    const all = q.data ?? [];
    return [...all.filter((c) => c.audience === 'BUSINESS'), ...all.filter((c) => c.audience !== 'BUSINESS')];
  }, [q.data]);
  // The chosen calculator lives in the route (?calc=), so links into the tab and taps share one source of truth.
  const calc = calcs.find((c) => c.slug === wanted) ?? calcs[0];

  const tabScroll = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const tabX = React.useRef<Record<string, number>>({});
  const select = (slug: string) => {
    if (slug === calc?.slug) return;
    router.setParams({ calc: slug });
    tabScroll.current?.scrollTo({ x: Math.max(0, (tabX.current[slug] ?? 0) - 24), animated: true });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.sand }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 32 }} scrollEventThrottle={64} keyboardShouldPersistTaps="handled"
        onScroll={(e) => { const past = e.nativeEvent.contentOffset.y > 120; if (past !== scrolled) setScrolled(past); }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { void q.refetch(); }} tintColor={colors.brand} />}>
        <Hero icon="calculator-variant-outline">
          <Text style={[hs.heroTitle, { marginTop: 4 }]} accessibilityRole="header">{t('calculators')}</Text>
          <Text style={hs.heroSub}>{t('calcSub')}</Text>
        </Hero>

        {q.isLoading && <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />}
        {q.isError && <View style={{ padding: 16, gap: 12 }}><Text style={s.muted}>{t('error')}</Text><Button title={t('retry')} onPress={() => q.refetch()} /></View>}

        {calc && (
          <>
            {/* Calculator cards, used as tabs */}
            <ScrollView ref={tabScroll} horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={t('chooseCalc')}
              style={{ marginTop: -26 }} contentContainerStyle={s.tabRow}>
              {calcs.map((c) => (
                <TabCard key={c.slug} c={c} on={c.slug === calc.slug} onPress={() => select(c.slug)} onLayout={(x) => { tabX.current[c.slug] = x; }} />
              ))}
            </ScrollView>

            {/* The chosen calculator */}
            <View>
              <ActiveHeader c={calc} />
              <CalculatorPanel key={calc.slug} calc={calc} />
            </View>

            <View style={s.block}>
              <SectionHeader title={t('howItWorks')} />
              <View style={s.steps}>
                {[['numeric-1-circle', t('calcStep1')], ['numeric-2-circle', t('calcStep2')], ['book-open-variant', t('calcStep3')]].map(([icon, text], i) => (
                  <View key={i} style={[s.step, i > 0 && { borderTopWidth: 1, borderColor: colors.line }]}>
                    <MaterialCommunityIcons name={icon as keyof typeof MaterialCommunityIcons.glyphMap} size={22} color={colors.brand} />
                    <Text style={s.stepText}>{text}</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        )}
      </ScrollView>
      {scrolled && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.brandDark }} />}
    </KeyboardAvoidingView>
  );
}

/** Small illustrated card: coloured tile with the calculator's icon, short name and who it is for. */
function TabCard({ c, on, onPress, onLayout }: { c: CalculatorDto; on: boolean; onPress: () => void; onLayout: (x: number) => void }) {
  const { t } = useI18n();
  const th = calculatorTheme(c.slug);
  const business = c.audience === 'BUSINESS';
  return (
    <Pressable onPress={onPress} onLayout={(e) => onLayout(e.nativeEvent.layout.x)} accessibilityRole="tab" accessibilityState={{ selected: on }}
      accessibilityLabel={c.name} style={({ pressed }) => [s.tab, on && s.tabOn, pressed && !on && { opacity: 0.85 }]}>
      <View style={[s.tile, { backgroundColor: th.bg }]}>
        {/* soft "illustration" circles behind the icon */}
        <View style={[s.bubble, { top: -10, right: -10, width: 30, height: 30 }]} />
        <View style={[s.bubble, { bottom: -6, left: -6, width: 20, height: 20, opacity: 0.6 }]} />
        <MaterialCommunityIcons name={calculatorIcon(c.slug)} size={28} color={th.fg} />
      </View>
      <Text style={[s.tabName, on && { color: colors.brandDark }]} numberOfLines={3}>{shortCalcName(c.name)}</Text>
      <View style={[s.aud, business ? { backgroundColor: '#fff4dc' } : { backgroundColor: colors.sand }]}>
        <MaterialCommunityIcons name={business ? 'storefront-outline' : 'account-outline'} size={11} color={business ? '#92400e' : colors.muted} />
        <Text style={[s.audText, business && { color: '#92400e' }]} numberOfLines={1}>{business ? t('forBusinesses') : t('forYouShort')}</Text>
      </View>
    </Pressable>
  );
}

/** Title strip above the open calculator. */
function ActiveHeader({ c }: { c: CalculatorDto }) {
  const th = calculatorTheme(c.slug);
  return (
    <View style={s.head}>
      <View style={[s.headIcon, { backgroundColor: th.bg }]}><MaterialCommunityIcons name={calculatorIcon(c.slug)} size={24} color={th.fg} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.headTitle} accessibilityRole="header">{c.name}</Text>
        <Text style={s.headDesc}>{c.description}</Text>
      </View>
    </View>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 3 };
const s = StyleSheet.create({
  block: { paddingHorizontal: 16, marginTop: 24 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  // With only a few calculators the cards share the full width; with more they keep 116 and scroll.
  tabRow: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12, gap: 10 },
  tab: { flexGrow: 1, flexBasis: 116, alignItems: 'center', gap: 8, paddingTop: 14, paddingBottom: 12, paddingHorizontal: 8, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, ...shadow },
  tabOn: { borderColor: colors.brand, borderWidth: 2.5, paddingTop: 12.5, paddingBottom: 10.5, paddingHorizontal: 6.5 },
  tile: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.5)' },
  tabName: { fontSize: 13, fontWeight: '700', color: colors.ink, textAlign: 'center', lineHeight: 17, minHeight: 34 },
  aud: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, maxWidth: '100%' },
  audText: { fontSize: 10.5, fontWeight: '600', color: colors.muted },
  head: { flexDirection: 'row', gap: 12, alignItems: 'center', marginHorizontal: 16, marginTop: 6, marginBottom: 12 },
  headIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  headTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, lineHeight: 23 },
  headDesc: { fontSize: 13.5, color: colors.muted, lineHeight: 19, marginTop: 2 },
  steps: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  stepText: { flex: 1, fontSize: 14.5, color: colors.ink },
});
