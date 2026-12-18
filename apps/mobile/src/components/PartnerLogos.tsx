import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import type { PartnerDto } from '@eco/shared-types';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { api, siteAsset } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

/**
 * The organisations behind the platform (same admin-managed list as the website footer):
 * the original owner's attribution first, then partners, each with its role caption.
 */
export function PartnerLogos() {
  const { t } = useI18n();
  const q = useQuery({ queryKey: ['settings-public'], queryFn: () => api.settings.public(), staleTime: 3_600_000 });
  const behind = [...(q.data?.attributionLogos ?? []), ...(q.data?.partners ?? [])].filter((p) => p.logoUrl);
  const supporters = (q.data?.supporters ?? []).filter((p) => p.logoUrl);
  if (!behind.length && !supporters.length) return null;
  return (
    <View style={{ gap: 24 }}>
      {behind.length > 0 && <LogoGroup title={t('behindPlatform')} items={behind} />}
      {supporters.length > 0 && <LogoGroup title={t('supportedBy')} items={supporters} />}
    </View>
  );
}

/** One white card per organisation, as on the website: logo on the left, public role and name on the right. */
function LogoGroup({ title, items }: { title: string; items: PartnerDto[] }) {
  const { locale } = useI18n();
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.heading} accessibilityRole="header">{title}</Text>
      {items.map((p) => {
        const role = locale === 'km' ? p.roleKm ?? p.roleEn : p.roleEn;
        const uri = siteAsset(p.logoUrl);
        return (
          // "Organisation — explanation": the card shows the organisation, screen readers get the full credit.
          <Pressable key={p.id} disabled={!p.url} onPress={() => p.url && Linking.openURL(p.url)} accessible accessibilityRole={p.url ? 'link' : 'text'}
            accessibilityLabel={[p.name, role].filter(Boolean).join(', ')} style={({ pressed }) => [s.card, pressed && { backgroundColor: colors.brandSoft }]}>
            {/* One box for every logo: wide logos are limited by width and round ones by height, so they look equally large. */}
            <View style={s.logoBox}>{uri ? <Image source={{ uri }} style={s.logo} resizeMode="contain" accessibilityIgnoresInvertColors /> : null}</View>
            <View style={{ flex: 1 }}>
              {role ? <Text style={s.role}>{role}</Text> : null}
              <Text style={s.name}>{p.name.split(' — ')[0]}</Text>
            </View>
            {p.url ? <Ionicons name="open-outline" size={16} color={colors.muted} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  heading: { fontSize: 16, lineHeight: 24, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  logoBox: { width: 108, height: 48 },
  logo: { width: '100%', height: '100%' },
  role: { fontSize: 12, lineHeight: 18, fontWeight: '600', color: colors.brand },
  name: { fontSize: 14.5, lineHeight: 21, fontWeight: '600', color: colors.ink },
});
