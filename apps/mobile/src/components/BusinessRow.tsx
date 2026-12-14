import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BusinessCardDto } from '@eco/shared-types';
import { mediaUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { colors, radius } from '@/lib/theme';

export function BusinessRow({ b }: { b: BusinessCardDto }) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const cat = locale === 'km' ? b.primaryCategory.nameKm : b.primaryCategory.nameEn;
  const place = b.province ? (locale === 'km' ? b.province.nameKm : b.province.nameEn) : '';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/business/[slug]', params: { slug: b.slug } })}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
      accessibilityRole="link"
      accessibilityLabel={`${b.name}, ${cat}`}
    >
      {b.logoUrl || b.coverUrl ? (
        <Image source={{ uri: mediaUrl(b.logoUrl ?? b.coverUrl) }} style={[styles.thumb, b.logoUrl ? { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line } : null]} resizeMode={b.logoUrl ? "contain" : "cover"} />
      ) : (
        <View style={[styles.thumb, { backgroundColor: b.primaryCategory.color, alignItems: 'center', justifyContent: 'center' }]}>
          <Ionicons name="leaf" size={22} color="#fff" />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={styles.name} numberOfLines={1}>{b.name}</Text>
          {b.isVerified && <Ionicons name="checkmark-circle" size={16} color={colors.brand} accessibilityLabel={t('verified')} />}
        </View>
        <Text style={styles.meta} numberOfLines={1}>{[cat, place].filter(Boolean).join(' · ')}</Text>
        {b.distanceMeters != null && <Text style={styles.meta}>{(b.distanceMeters / 1000).toFixed(1)} {t('km')}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line },
  thumb: { width: 52, height: 52, borderRadius: radius.sm },
  name: { fontSize: 16, fontWeight: '600', color: colors.ink, flexShrink: 1 },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2, lineHeight: 20 },
});
