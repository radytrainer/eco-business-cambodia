import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CATEGORY_GROUPS, categoryGroupFromSlug, type CategoryDto } from '@eco/shared-types';
import { Hero, s as hs } from '@/components/home';
import { api } from '@/lib/api';
import { GROUP_COLOR, GROUP_ICON, categoryIcon, localizedName, tint } from '@/lib/categories';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

/** Every category, grouped by directory group, with a search box. ?group=food-drink shows one group. */
export default function Categories() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const params = useLocalSearchParams<{ group?: string }>();
  const only = categoryGroupFromSlug(params.group);
  const [q, setQ] = React.useState('');
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api.taxonomy.categories(), staleTime: 3_600_000 });
  const needle = q.trim().toLowerCase();
  const match = (c: CategoryDto) => !needle || [c.nameEn, c.nameKm ?? '', c.descriptionEn ?? ''].some((v) => v.toLowerCase().includes(needle));
  const groups = (only ? [only] : CATEGORY_GROUPS).map((g) => ({ g, items: (cats.data ?? []).filter((c) => c.group === g && match(c)) })).filter((x) => x.items.length);

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }}>
      <Hero back overlap color={only ? GROUP_COLOR[only] : colors.brandDark} icon={only ? GROUP_ICON[only] : 'view-grid-outline'}>
        <Text style={[hs.heroTitle, { marginTop: 12 }]}>{only ? t(`group_${only}`) : t('allCategories')}</Text>
        <Text style={hs.heroSub}>{only ? t(`group_${only}_sub`) : t('heroTitle')}</Text>
      </Hero>
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={t('searchCategories')} placeholderTextColor={colors.muted} accessibilityLabel={t('searchCategories')} style={styles.searchInput} clearButtonMode="while-editing" />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 22 }} keyboardShouldPersistTaps="handled">
        {cats.isLoading && <ActivityIndicator color={colors.brand} style={{ marginTop: 30 }} />}
        {!cats.isLoading && !groups.length && <Text style={styles.empty}>{t('noResults')}</Text>}
        {groups.map(({ g, items }) => (
          <View key={g} style={{ gap: 10 }}>
            {!only && (
              <View style={styles.groupHead}>
                <MaterialCommunityIcons name={GROUP_ICON[g]} size={18} color={GROUP_COLOR[g]} />
                <Text style={styles.groupTitle} accessibilityRole="header">{t(`group_${g}`)}</Text>
              </View>
            )}
            {items.map((c) => (
              <Pressable key={c.id} onPress={() => router.push({ pathname: '/category/[slug]', params: { slug: c.slug } })} accessibilityRole="button"
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}>
                <View style={[styles.icon, { backgroundColor: tint(c.color, '26') }]}>
                  <MaterialCommunityIcons name={categoryIcon(c.icon)} size={24} color={c.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>{localizedName(c, locale)}</Text>
                  <Text style={styles.sub} numberOfLines={1}>
                    {(locale === 'km' ? c.descriptionKm : c.descriptionEn) || `${c.businessCount ?? 0} ${t('businessesCount')}`}
                  </Text>
                </View>
                <View style={styles.count}><Text style={styles.countText}>{c.businessCount ?? 0}</Text></View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  searchWrap: { marginTop: -24, marginHorizontal: 16, marginBottom: 12, minHeight: 50, borderRadius: 14, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, elevation: 3, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink, minHeight: 48 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line },
  icon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16, fontWeight: '700', color: colors.ink },
  sub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  count: { minWidth: 30, paddingHorizontal: 8, height: 24, borderRadius: 12, backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 12, fontWeight: '700', color: colors.muted },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 30 },
});
