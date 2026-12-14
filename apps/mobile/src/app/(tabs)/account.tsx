import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import * as React from 'react';
import { Alert, Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '@eco/api-client';
import type { BusinessCardDto } from '@eco/shared-types';
import { BusinessRow } from '@/components/BusinessRow';
import { PartnerLogos } from '@/components/PartnerLogos';
import { Hero, s as hs } from '@/components/home';
import { Button } from '@/components/ui';
import { api, mediaUrl, SITE_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { categoryIcon } from '@/lib/categories';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

async function registerPush() {
  if (!Device.isDevice) throw new Error('Push notifications need a physical device.');
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'default', importance: Notifications.AndroidImportance.DEFAULT });
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') throw new Error('Permission not granted');
  const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await api.send('POST', '/notifications/push-tokens', { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' });
}

/** Log in / create account in one card with a two-tab switch. */
function AuthForm() {
  const { t, locale } = useI18n();
  const { login, register } = useAuth();
  const [mode, setMode] = React.useState<'login' | 'register'>('login');
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPw, setShowPw] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  async function submit() {
    setBusy(true); setError(null);
    try {
      if (mode === 'login') await login({ email: email.trim(), password });
      else await register({ name: name.trim(), email: email.trim(), password, locale });
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? t('loginFailed') : (e as Error).message);
    } finally { setBusy(false); }
  }
  return (
    <View style={s.card}>
      <View style={s.segment} accessibilityRole="tablist">
        {(['login', 'register'] as const).map((m) => (
          <Pressable key={m} onPress={() => { setMode(m); setError(null); }} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} style={[s.segItem, mode === m && s.segItemOn]}>
            <Text style={[s.segText, mode === m && s.segTextOn]}>{m === 'login' ? t('login') : t('register')}</Text>
          </Pressable>
        ))}
      </View>
      {error && <View style={s.error} accessibilityRole="alert"><Ionicons name="alert-circle" size={18} color={colors.danger} /><Text style={s.errorText}>{error}</Text></View>}
      {mode === 'register' && <Field icon="account-outline" label={t('name')} value={name} onChangeText={setName} autoComplete="name" />}
      <Field icon="email-outline" label={t('email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Field icon="lock-outline" label={t('password')} value={password} onChangeText={setPassword} secureTextEntry={!showPw} autoComplete={mode === 'login' ? 'password' : 'new-password'}
        right={<Pressable onPress={() => setShowPw((v) => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('password')}><Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.muted} /></Pressable>} />
      <Button title={mode === 'login' ? t('login') : t('register')} onPress={submit} loading={busy} />
      {mode === 'login' && (
        <Pressable onPress={() => Linking.openURL(`${SITE_URL}/${locale}/forgot-password`)} accessibilityRole="link" style={{ alignSelf: 'center', padding: 4 }}>
          <Text style={s.link}>{t('forgotPassword')}</Text>
        </Pressable>
      )}
    </View>
  );
}

function Field({ icon, label, right, ...props }: React.ComponentProps<typeof TextInput> & { icon: IconName; label: string; right?: React.ReactNode }) {
  return (
    <View style={s.field}>
      <MaterialCommunityIcons name={icon} size={20} color={colors.muted} />
      <TextInput placeholder={label} placeholderTextColor={colors.muted} accessibilityLabel={label} style={s.fieldInput} {...props} />
      {right}
    </View>
  );
}

export default function Account() {
  const { t, locale, setLocale } = useI18n();
  const { user, ready, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = React.useState(false);
  const favs = useQuery({ queryKey: ['favorites'], queryFn: () => api.favorites.list(), enabled: !!user });
  const mine = useQuery({ queryKey: ['my-businesses'], queryFn: () => api.businesses.mine(), enabled: !!user });
  const unread = useQuery({
    queryKey: ['notifications', 'unread'], enabled: !!user,
    queryFn: async () => ((await api.getPaged<{ unreadTotal?: number }>('/notifications', { page: 1, pageSize: 1 })).items[0]?.unreadTotal ?? 0),
  });
  const initials = (user?.name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled" scrollEventThrottle={64}
        onScroll={(e) => { const past = e.nativeEvent.contentOffset.y > 120; if (past !== scrolled) setScrolled(past); }}>
        <Hero icon={user ? 'account-circle-outline' : 'leaf'} overlap>
          {user ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 }}>
              <View style={s.avatar}><Text style={s.avatarText}>{initials}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={[hs.heroTitle, { fontSize: 22, lineHeight: 28 }]} numberOfLines={1}>{user.name}</Text>
                <Text style={hs.heroSub} numberOfLines={1}>{user.email}</Text>
              </View>
            </View>
          ) : (
            <>
              <Text style={[hs.heroTitle, { marginTop: 4 }]}>{t('accWelcome')}</Text>
              <Text style={hs.heroSub}>{t('accWelcomeSub')}</Text>
            </>
          )}
        </Hero>

        {!ready ? null : !user ? (
          <View style={{ marginTop: -24, paddingHorizontal: 16, gap: 16 }}>
            <AuthForm />
            <View style={[s.card, { gap: 12 }]}>
              {([['heart-outline', t('perkSave')], ['storefront-outline', t('perkAdd')], ['bell-outline', t('perkNotify')]] as [IconName, string][]).map(([icon, text]) => (
                <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={s.perkIcon}><MaterialCommunityIcons name={icon} size={20} color={colors.brandDark} /></View>
                  <Text style={s.perkText}>{text}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <View style={{ marginTop: -24, paddingHorizontal: 16, gap: 22 }}>
            {/* Counters */}
            <View style={[s.card, s.stats]}>
              <Stat value={favs.data?.length} label={t('statSaved')} />
              <View style={s.divider} />
              <Stat value={mine.data?.length} label={t('statMine')} />
              <View style={s.divider} />
              <Stat value={unread.data} label={t('statInbox')} highlight={(unread.data ?? 0) > 0} onPress={() => router.push('/notifications')} />
            </View>

            {/* Add a business */}
            <Pressable onPress={() => router.push('/business/new')} accessibilityRole="button" style={({ pressed }) => [s.cta, pressed && { opacity: 0.9 }]}>
              <MaterialCommunityIcons name="storefront-outline" size={120} color="rgba(255,255,255,0.08)" style={{ position: 'absolute', right: -14, bottom: -24 }} />
              <View style={s.ctaIcon}><MaterialCommunityIcons name="plus" size={26} color={colors.brandDark} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.ctaTitle}>{t('addBizCtaTitle')}</Text>
                <Text style={s.ctaBody}>{t('addBizCtaBody')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={22} color="#fff" />
            </Pressable>

            {/* My businesses */}
            <View style={{ gap: 10 }}>
              <Text style={s.h2}>{t('myBusinesses')}</Text>
              {mine.data?.length ? mine.data.map((b) => <MyBusiness key={b.id} b={b} />) : <Text style={s.muted}>{t('noMyBusinesses')}</Text>}
            </View>

            {/* Saved */}
            <View style={{ gap: 10 }}>
              <Text style={s.h2}>{t('savedBusinesses')}</Text>
              {favs.data?.length ? favs.data.map((b) => <BusinessRow key={b.id} b={b} />) : <Text style={s.muted}>{t('noSaved')}</Text>}
            </View>
          </View>
        )}

        {/* Settings (for everyone) */}
        {ready && (
          <View style={{ paddingHorizontal: 16, marginTop: 24, gap: 10 }}>
            <Text style={s.h2}>{t('settings')}</Text>
            <View style={s.list}>
              <View style={s.listRow}>
                <MaterialCommunityIcons name="translate" size={22} color={colors.brand} />
                <Text style={s.listText}>{t('language')}</Text>
                <View style={s.langSwitch}>
                  {(['en', 'km'] as const).map((l) => (
                    <Pressable key={l} onPress={() => setLocale(l)} accessibilityRole="radio" accessibilityState={{ checked: locale === l }} style={[s.langItem, locale === l && s.langItemOn]}>
                      <Text style={[s.langText, locale === l && { color: '#fff' }]}>{l === 'en' ? 'EN' : 'ខ្មែរ'}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              {user && <ListRow icon="bell-outline" label={t('inbox')} badge={unread.data || undefined} onPress={() => router.push('/notifications')} />}
              {user && <ListRow icon="cellphone-message" label={t('pushSetup')} onPress={() => registerPush().then(() => Alert.alert('✓')).catch((e) => Alert.alert((e as Error).message))} />}
              <ListRow icon="email-outline" label={t('ctTitle')} onPress={() => router.push('/contact')} />
              <ListRow icon="web" label={t('about2')} onPress={() => Linking.openURL(`${SITE_URL}/${locale}/about`)} external />
              {user && <ListRow icon="logout" label={t('logout')} onPress={logout} />}
            </View>
            {user && (
              <Pressable onPress={() => Alert.alert(t('deleteAccount'), t('deleteConfirm'), [
                { text: t('cancel'), style: 'cancel' },
                { text: t('deleteAccount'), style: 'destructive', onPress: async () => { await api.send('DELETE', '/users/me'); await logout().catch(() => {}); } },
              ])} accessibilityRole="button" style={s.danger}>
                <MaterialCommunityIcons name="delete-outline" size={20} color={colors.danger} />
                <Text style={s.dangerText}>{t('deleteAccount')}</Text>
              </Pressable>
            )}
            <View style={{ marginTop: 16 }}><PartnerLogos /></View>
            <Text style={[s.muted, { fontSize: 12, textAlign: 'center', marginTop: 8 }]}>{t('copyright')}</Text>
          </View>
        )}
      </ScrollView>
      {scrolled && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.brandDark }} />}
    </View>
  );
}

function Stat({ value, label, highlight, onPress }: { value?: number; label: string; highlight?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
      <Text style={[s.statValue, highlight && { color: colors.danger }]}>{value ?? '–'}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </Pressable>
  );
}

const STATUS_STYLE: Record<string, { bg: string; fg: string; icon: IconName }> = {
  DRAFT: { bg: '#f1f1ee', fg: '#4b5f52', icon: 'pencil-outline' },
  SUBMITTED: { bg: '#fff4e0', fg: '#9a5b00', icon: 'clock-outline' },
  PUBLISHED: { bg: '#e8f5ec', fg: '#1f4e34', icon: 'check-circle-outline' },
  REJECTED: { bg: '#fdecea', fg: '#b42318', icon: 'alert-circle-outline' },
  ARCHIVED: { bg: '#f1f1ee', fg: '#4b5f52', icon: 'archive-outline' },
};

/** One of the user's own listings with its review status. Drafts and sent-back ones open in the editor; live ones open their page. */
function MyBusiness({ b }: { b: BusinessCardDto }) {
  const { t } = useI18n();
  const st = STATUS_STYLE[b.status] ?? STATUS_STYLE.DRAFT!;
  const editable = b.status === 'DRAFT' || b.status === 'REJECTED' || b.status === 'PUBLISHED';
  const edit = () => router.push({ pathname: '/business/new', params: { id: b.id } });
  const open = () => (b.status === 'PUBLISHED'
    ? router.push({ pathname: '/business/[slug]', params: { slug: b.slug } })
    : b.status === 'SUBMITTED' ? Alert.alert(t('status_SUBMITTED'), t('inReviewNote')) : edit());
  const img = mediaUrl(b.logoUrl ?? b.coverUrl);
  return (
    <Pressable onPress={open} accessibilityRole="button" style={({ pressed }) => [s.mine, pressed && { opacity: 0.85 }]}>
      {img ? <Image source={{ uri: img }} style={s.mineImg} resizeMode={b.logoUrl ? 'contain' : 'cover'} />
        : <View style={[s.mineImg, { backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }]}><MaterialCommunityIcons name={categoryIcon(b.primaryCategory.icon)} size={24} color={b.primaryCategory.color} /></View>}
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={s.mineName} numberOfLines={1}>{b.name}</Text>
        <View style={[s.status, { backgroundColor: st.bg }]}>
          <MaterialCommunityIcons name={st.icon} size={13} color={st.fg} />
          <Text style={[s.statusText, { color: st.fg }]}>{t(`status_${b.status}` as never)}</Text>
        </View>
      </View>
      {editable ? (
        <Pressable onPress={edit} accessibilityRole="button" accessibilityLabel={`${t('edit')} ${b.name}`} hitSlop={6} style={({ pressed }) => [s.editBtn, pressed && { opacity: 0.7 }]}>
          <MaterialCommunityIcons name="pencil-outline" size={16} color={colors.brandDark} />
          <Text style={s.editText}>{t('edit')}</Text>
        </Pressable>
      ) : <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
    </Pressable>
  );
}

function ListRow({ icon, label, onPress, badge, external }: { icon: IconName; label: string; onPress: () => void; badge?: number; external?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.listRow, pressed && { backgroundColor: colors.sand }]}>
      <MaterialCommunityIcons name={icon} size={22} color={colors.brand} />
      <Text style={s.listText}>{label}</Text>
      {badge ? <View style={s.badge}><Text style={s.badgeText}>{badge}</Text></View> : null}
      <Ionicons name={external ? 'open-outline' : 'chevron-forward'} size={18} color={colors.muted} />
    </Pressable>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 };
const s = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  h2: { fontSize: 18, fontWeight: '800', color: colors.ink },
  link: { color: colors.brand, fontWeight: '700', fontSize: 14 },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 14, borderWidth: 1, borderColor: colors.line, ...shadow },
  segment: { flexDirection: 'row', backgroundColor: colors.sand, borderRadius: 12, padding: 4 },
  segItem: { flex: 1, height: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segItemOn: { backgroundColor: colors.surface, ...shadow, elevation: 1 },
  segText: { fontSize: 14.5, fontWeight: '600', color: colors.muted },
  segTextOn: { color: colors.ink, fontWeight: '800' },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 14, backgroundColor: colors.surface },
  fieldInput: { flex: 1, fontSize: 16, color: colors.ink, minHeight: 50 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: '#fdecea' },
  errorText: { flex: 1, color: colors.danger, fontSize: 14 },
  perkIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  perkText: { flex: 1, fontSize: 14.5, color: colors.ink },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 22, fontWeight: '800', color: colors.brandDark },
  stats: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.brandDark },
  statLabel: { fontSize: 12, color: colors.muted, marginTop: 2 },
  divider: { width: 1, height: 32, backgroundColor: colors.line },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, backgroundColor: colors.brand, overflow: 'hidden' },
  ctaIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  ctaTitle: { color: '#fff', fontSize: 16, fontWeight: '800' },
  ctaBody: { color: 'rgba(255,255,255,0.88)', fontSize: 13, lineHeight: 18, marginTop: 2 },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  mineImg: { width: 56, height: 56, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  mineName: { fontSize: 15.5, fontWeight: '700', color: colors.ink },
  status: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  statusText: { fontSize: 12, fontWeight: '700' },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, height: 36, borderRadius: 10, backgroundColor: colors.brandSoft },
  editText: { fontSize: 13.5, fontWeight: '700', color: colors.brandDark },
  list: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  listText: { flex: 1, fontSize: 15, color: colors.ink },
  langSwitch: { flexDirection: 'row', backgroundColor: colors.sand, borderRadius: 10, padding: 3 },
  langItem: { paddingHorizontal: 12, height: 32, borderRadius: 8, justifyContent: 'center' },
  langItemOn: { backgroundColor: colors.brand },
  langText: { fontSize: 13, fontWeight: '700', color: colors.ink },
  badge: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  danger: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: '#f3c7c2', backgroundColor: '#fff' },
  dangerText: { color: colors.danger, fontSize: 15, fontWeight: '700' },
});
