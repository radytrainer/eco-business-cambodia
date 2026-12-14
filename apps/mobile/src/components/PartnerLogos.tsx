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
    <View style={{ gap: 22 }}>
      {behind.length > 0 && <LogoGroup title={t('behindPlatform')} items={behind} />}
      {supporters.length > 0 && <LogoGroup title={t('supportedBy')} items={supporters} />}
    </View>
  );
}

/** A quiet, standard partner strip: role label above each logo (when it has one), logos at one height, thin dividers between. */
function LogoGroup({ title, items }: { title: string; items: PartnerDto[] }) {
  const { locale } = useI18n();
  return (
    <View style={{ gap: 12 }}>
      <Text style={s.heading} accessibilityRole="header">{title}</Text>
      <View style={s.row}>
        {items.map((p, i) => {
          const role = locale === 'km' ? p.roleKm ?? p.roleEn : p.roleEn;
          const uri = siteAsset(p.logoUrl);
          return (
            <Pressable key={p.id} disabled={!p.url} onPress={() => p.url && Linking.openURL(p.url)} accessibilityRole={p.url ? 'link' : 'image'}
              accessibilityLabel={[p.name, role].filter(Boolean).join(', ')} style={({ pressed }) => [s.item, i > 0 && s.divider, pressed && { opacity: 0.6 }]}>
              {role ? <Text style={s.role} numberOfLines={2}>{role}</Text> : null}
              <View style={s.logoBox}>{uri ? <Image source={{ uri }} style={s.logo} resizeMode="contain" accessibilityIgnoresInvertColors /> : null}</View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  heading: { fontSize: 11, fontWeight: '700', color: colors.muted, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1.4 },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  item: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', gap: 8, paddingHorizontal: 8, paddingVertical: 2 },
  divider: { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: colors.lineStrong },
  logoBox: { width: '100%', height: 32, alignItems: 'center', justifyContent: 'center', marginTop: 'auto' },
  logo: { width: '90%', height: '100%' },
  role: { fontSize: 9.5, fontWeight: '600', color: colors.muted, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.6, lineHeight: 13 },
});
