import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import * as React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BusinessCardDto, CategoryDto } from '@eco/shared-types';
import { mediaUrl } from '@/lib/api';
import { categoryIcon, localizedName, tint } from '@/lib/categories';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

/**
 * Coloured top area for full-screen pages: safe-area padding, two soft decorative rings,
 * an optional large watermark icon and an optional back button.
 */
export function Hero({ color = colors.brandDark, icon, back, right, overlap, children }: { color?: string; icon?: IconName; back?: boolean; right?: React.ReactNode; overlap?: boolean; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useI18n();
  // Light status-bar text over the coloured header while this screen is in front.
  useFocusEffect(React.useCallback(() => { setStatusBarStyle('light'); return () => setStatusBarStyle('dark'); }, []));
  return (
    <View style={[s.hero, { backgroundColor: color, paddingTop: insets.top + 8 }, overlap && { paddingBottom: 48 }]}>
      <View pointerEvents="none" style={[s.ring, { width: 260, height: 260, right: -90, top: -70 }]} />
      <View pointerEvents="none" style={[s.ring, { width: 180, height: 180, left: -70, bottom: -40, opacity: 0.5 }]} />
      {icon && <MaterialCommunityIcons pointerEvents="none" name={icon} size={150} color="rgba(255,255,255,0.12)" style={{ position: 'absolute', right: -14, bottom: 6 }} />}
      <View style={s.heroBar}>
        {back ? (
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={t('cancel')} hitSlop={12} style={s.heroBtn}>
            <Ionicons name="chevron-back" size={24} color="#fff" />
          </Pressable>
        ) : <View />}
        <View style={{ flexDirection: 'row', gap: 10 }}>{right}</View>
      </View>
      {children}
    </View>
  );
}

export function HeroIconButton({ icon, label, onPress, badge }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; badge?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => [s.heroBtn, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={22} color="#fff" />
      {badge && <View style={s.badge} />}
    </Pressable>
  );
}

/** White pill with a "+" and a short label: the "add your business" action in the header. */
export function HeroPillButton({ label, a11yLabel, onPress }: { label: string; a11yLabel: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11yLabel} hitSlop={6} style={({ pressed }) => [s.addPill, pressed && { opacity: 0.85 }]}>
      <View style={s.addPillPlus}><Ionicons name="add" size={18} color="#fff" /></View>
      <Text style={s.addPillText} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** Square tile with a tinted icon, used for the category grid. */
export function CategoryTile({ c, onPress }: { c: CategoryDto; onPress: () => void }) {
  const { locale, t } = useI18n();
  const name = localizedName(c, locale);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${name}, ${c.businessCount ?? 0} ${t('businessesCount')}`}
      style={({ pressed }) => [s.tile, pressed && s.pressed]}>
      <View style={[s.tileIcon, { backgroundColor: tint(c.color) }]}>
        <MaterialCommunityIcons name={categoryIcon(c.icon)} size={28} color={c.color} />
      </View>
      <Text style={s.tileLabel} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} textBreakStrategy="simple">{name}</Text>
      {c.businessCount != null && <Text style={s.tileCount}>{c.businessCount}</Text>}
    </Pressable>
  );
}

/** The last grid tile: opens the full category list. */
export function MoreTile({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t('allCategories')} style={({ pressed }) => [s.tile, pressed && s.pressed]}>
      <View style={[s.tileIcon, { backgroundColor: colors.brandSoft }]}>
        <MaterialCommunityIcons name="view-grid-outline" size={28} color={colors.brand} />
      </View>
      <Text style={s.tileLabel} numberOfLines={2}>{t('allCategories')}</Text>
    </Pressable>
  );
}

export function SectionHeader({ title, onViewAll, light }: { title: string; onViewAll?: () => void; light?: boolean }) {
  const { t } = useI18n();
  return (
    <View style={s.sectionHead}>
      <Text style={[s.sectionTitle, light && { color: '#fff' }]} accessibilityRole="header">{title}</Text>
      {onViewAll && (
        <Pressable onPress={onViewAll} accessibilityRole="button" hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Text style={s.viewAll}>{t('viewAll')}</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.brand} />
        </Pressable>
      )}
    </View>
  );
}

/** Rounded pill with an icon: quick filters and shortcuts. */
export function Pill({ icon, label, active, onPress, color = colors.brand }: { icon: IconName; label: string; active?: boolean; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }}
      style={({ pressed }) => [s.pill, active && { backgroundColor: colors.brandSoft, borderColor: colors.brand }, pressed && s.pressed]}>
      <MaterialCommunityIcons name={icon} size={18} color={color} />
      <Text style={[s.pillText, active && { color: colors.brandDark }]}>{label}</Text>
    </Pressable>
  );
}

/** Card for horizontal carousels (featured / recently added). */
export function BusinessCard({ b }: { b: BusinessCardDto }) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const cat = localizedName(b.primaryCategory, locale);
  const img = mediaUrl(b.coverUrl ?? b.logoUrl);
  return (
    <Pressable onPress={() => router.push({ pathname: '/business/[slug]', params: { slug: b.slug } })} accessibilityRole="link" accessibilityLabel={`${b.name}, ${cat}`}
      style={({ pressed }) => [s.card, pressed && s.pressed]}>
      {img ? (
        <Image source={{ uri: img }} style={s.cardImg} resizeMode={b.coverUrl ? 'cover' : 'contain'} />
      ) : (
        <View style={[s.cardImg, { backgroundColor: tint(b.primaryCategory.color, '33'), alignItems: 'center', justifyContent: 'center' }]}>
          <MaterialCommunityIcons name={categoryIcon(b.primaryCategory.icon)} size={36} color={b.primaryCategory.color} />
        </View>
      )}
      <View style={{ padding: 10, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={s.cardName} numberOfLines={1}>{b.name}</Text>
          {b.isVerified && <Ionicons name="checkmark-circle" size={15} color={colors.brand} accessibilityLabel={t('verified')} />}
        </View>
        <Text style={s.cardMeta} numberOfLines={1}>{[cat, b.province && localizedName(b.province, locale)].filter(Boolean).join(' · ')}</Text>
      </View>
    </Pressable>
  );
}

export const s = StyleSheet.create({
  addPill: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 40, paddingLeft: 5, paddingRight: 14, borderRadius: 20, backgroundColor: '#fff' },
  addPillPlus: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  addPillText: { color: colors.brandDark, fontSize: 14, fontWeight: '800' },
  hero: { paddingHorizontal: 20, paddingBottom: 28, overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 28, borderColor: 'rgba(255,255,255,0.07)' },
  heroBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  heroBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: '#f59e0b', borderWidth: 1.5, borderColor: '#fff' },
  heroTitle: { color: '#fff', fontSize: 26, fontWeight: '700', lineHeight: 34 },
  heroSub: { color: 'rgba(255,255,255,0.85)', fontSize: 15, lineHeight: 22, marginTop: 4 },
  tile: { flex: 1, minHeight: 116, backgroundColor: colors.surface, borderRadius: 18, padding: 10, alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: colors.line },
  tileIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { alignSelf: 'stretch', fontSize: 13, fontWeight: '600', color: colors.ink, textAlign: 'center', lineHeight: 18 },
  tileCount: { position: 'absolute', top: 8, right: 10, fontSize: 11, fontWeight: '600', color: colors.muted },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontSize: 19, fontWeight: '700', color: colors.ink },
  viewAll: { fontSize: 14, fontWeight: '700', color: colors.brand },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, minHeight: 44, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  pillText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  card: { width: 200, backgroundColor: colors.surface, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  cardImg: { width: '100%', height: 110, backgroundColor: colors.sand },
  cardName: { fontSize: 15, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  cardMeta: { fontSize: 12, color: colors.muted },
});
