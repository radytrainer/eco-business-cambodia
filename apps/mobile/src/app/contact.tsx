import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as React from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CONTACT_TOPICS, contactSchema, type ContactTopic } from '@eco/validation';
import { Hero, s as hs } from '@/components/home';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
const TOPIC_ICON: Record<ContactTopic, IconName> = {
  general: 'help-circle-outline', listing: 'storefront-outline', correction: 'pencil-outline', event: 'calendar-star', partnership: 'handshake-outline', press: 'newspaper-variant-outline',
};
const MAX = 3000;
const SOCIAL: { key: 'facebook' | 'instagram' | 'youtube' | 'telegram'; label: string; icon: keyof typeof Ionicons.glyphMap; color: string }[] = [
  { key: 'facebook', label: 'Facebook', icon: 'logo-facebook', color: '#1877f2' },
  { key: 'instagram', label: 'Instagram', icon: 'logo-instagram', color: '#d62976' },
  { key: 'youtube', label: 'YouTube', icon: 'logo-youtube', color: '#ff0000' },
  { key: 'telegram', label: 'Telegram', icon: 'paper-plane', color: '#229ed9' },
];

/** Contact form: topic, name, email and message. Same rules and endpoint as the website's form. */
export default function Contact() {
  const { t } = useI18n();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ topic?: string }>();
  const start = (CONTACT_TOPICS as readonly string[]).includes(params.topic ?? '') ? (params.topic as ContactTopic) : 'general';
  const settings = useQuery({ queryKey: ['settings-public'], queryFn: () => api.settings.public(), staleTime: 3_600_000 });

  const [topic, setTopic] = React.useState<ContactTopic>(start);
  const [name, setName] = React.useState(user?.name ?? '');
  const [email, setEmail] = React.useState(user?.email ?? '');
  const [message, setMessage] = React.useState('');
  const [errors, setErrors] = React.useState<Partial<Record<'name' | 'email' | 'message', string>>>({});
  const [scrolled, setScrolled] = React.useState(false);
  const send = useMutation({ mutationFn: () => api.contact({ topic, name, email, message }) });

  const submit = () => {
    const r = contactSchema.safeParse({ topic, name, email, message });
    if (!r.success) {
      const bad = new Set(r.error.issues.map((i) => String(i.path[0])));
      setErrors({ name: bad.has('name') ? t('ctErrName') : undefined, email: bad.has('email') ? t('ctErrEmail') : undefined, message: bad.has('message') ? t('ctErrMessage') : undefined });
      return;
    }
    setErrors({});
    send.mutate();
  };
  const again = () => { send.reset(); setMessage(''); setTopic('general'); };

  const s = settings.data;
  const socials = SOCIAL.filter((x) => s?.social?.[x.key]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled" scrollEventThrottle={64}
          onScroll={(ev) => { const past = ev.nativeEvent.contentOffset.y > 40; if (past !== scrolled) setScrolled(past); }}>
          <Hero back icon="message-text-outline" overlap>
            <Text style={[hs.heroTitle, { marginTop: 8 }]} accessibilityRole="header">{t('ctTitle')}</Text>
            <Text style={st.heroSub}>{t('ctSub')}</Text>
          </Hero>

          <View style={st.card}>
            {send.isSuccess ? (
              <View style={{ alignItems: 'center', gap: 10, paddingVertical: 20 }} accessibilityLiveRegion="polite">
                <View style={st.done}><Ionicons name="checkmark" size={34} color={colors.brand} /></View>
                <Text style={st.doneTitle}>{t('ctSentTitle')}</Text>
                <Text style={[st.muted, { textAlign: 'center' }]}>{t('ctSent')}</Text>
                <View style={{ alignSelf: 'stretch', marginTop: 8 }}><Button title={t('ctAnother')} variant="outline" onPress={again} /></View>
              </View>
            ) : (
              <View style={{ gap: 16 }}>
                <View style={{ gap: 8 }}>
                  <Text style={st.label}>{t('ctTopic')}</Text>
                  <View style={st.topics} accessibilityRole="radiogroup">
                    {CONTACT_TOPICS.map((k) => {
                      const on = topic === k;
                      return (
                        <Pressable key={k} onPress={() => setTopic(k)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[st.topic, on && st.topicOn]}>
                          <MaterialCommunityIcons name={TOPIC_ICON[k]} size={18} color={on ? colors.brand : colors.muted} />
                          <Text style={[st.topicText, on && { color: colors.brandDark, fontWeight: '700' }]} numberOfLines={2}>{t(`ctTopic_${k}`)}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <Field label={t('ctName')} error={errors.name}>
                  <TextInput value={name} onChangeText={setName} autoComplete="name" textContentType="name" maxLength={120} accessibilityLabel={t('ctName')}
                    style={[st.input, errors.name && st.inputBad]} placeholderTextColor={colors.muted} />
                </Field>
                <Field label={t('email')} error={errors.email}>
                  <TextInput value={email} onChangeText={setEmail} autoComplete="email" textContentType="emailAddress" keyboardType="email-address" autoCapitalize="none" maxLength={254}
                    accessibilityLabel={t('email')} style={[st.input, errors.email && st.inputBad]} placeholderTextColor={colors.muted} />
                </Field>
                <Field label={t('ctMessage')} error={errors.message} hint={`${message.length} / ${MAX} ${t('ctChars')}`}>
                  <TextInput value={message} onChangeText={setMessage} multiline maxLength={MAX} textAlignVertical="top" placeholder={t(`ctPh_${topic}`)}
                    accessibilityLabel={t('ctMessage')} style={[st.input, { minHeight: 140, paddingTop: 12 }, errors.message && st.inputBad]} placeholderTextColor={colors.muted} />
                </Field>

                {send.isError && <View style={st.alert} accessibilityRole="alert"><Ionicons name="alert-circle-outline" size={18} color={colors.danger} /><Text style={{ flex: 1, color: colors.danger, fontSize: 14 }}>{t('ctErrSend')}</Text></View>}
                <Pressable onPress={submit} disabled={send.isPending} accessibilityRole="button" accessibilityState={{ busy: send.isPending }} style={({ pressed }) => [st.send, (pressed || send.isPending) && { opacity: 0.8 }]}>
                  <Ionicons name="send" size={18} color="#fff" />
                  <Text style={st.sendText}>{t('ctSend')}</Text>
                </Pressable>
                <Text style={[st.muted, { fontSize: 12, textAlign: 'center' }]}>{t('ctPrivacy')}</Text>
              </View>
            )}
          </View>

          {/* Other ways to reach us */}
          {(s?.contactEmail || socials.length > 0) && (
            <View style={{ paddingHorizontal: 16, marginTop: 20, gap: 12 }}>
              {s?.contactEmail && (
                <Pressable onPress={() => Linking.openURL(`mailto:${s.contactEmail}`)} accessibilityRole="link" style={({ pressed }) => [st.row, pressed && { opacity: 0.8 }]}>
                  <View style={st.rowIcon}><Ionicons name="mail-outline" size={20} color={colors.brand} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={st.muted}>{t('ctEmailUs')}</Text>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: colors.brandDark }} numberOfLines={1}>{s.contactEmail}</Text>
                  </View>
                  <Ionicons name="open-outline" size={18} color={colors.muted} />
                </Pressable>
              )}
              {socials.length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={st.label}>{t('ctFollow')}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {socials.map((x) => (
                      <Pressable key={x.key} onPress={() => Linking.openURL(s!.social[x.key]!)} accessibilityRole="link" style={({ pressed }) => [st.social, pressed && { opacity: 0.7 }]}>
                        <Ionicons name={x.icon} size={18} color={x.color} /><Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>{x.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      {scrolled && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.brandDark }} />}
    </View>
  );
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={st.label}>{label} <Text style={{ color: colors.danger }}>*</Text></Text>
      {children}
      {error ? <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text> : hint ? <Text style={{ color: colors.muted, fontSize: 12 }}>{hint}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  heroSub: { color: 'rgba(255,255,255,0.85)', fontSize: 15, lineHeight: 22, marginTop: 6 },
  card: { marginTop: -32, marginHorizontal: 16, padding: 16, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, elevation: 3, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  topic: { width: '48.5%', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff' },
  topicOn: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  topicText: { flex: 1, fontSize: 13, color: colors.ink },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', paddingHorizontal: 12, fontSize: 16, color: colors.ink },
  inputBad: { borderColor: colors.danger },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: '#fdecea' },
  send: { minHeight: 50, borderRadius: 14, backgroundColor: colors.brand, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  sendText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  done: { width: 68, height: 68, borderRadius: 34, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 20, fontWeight: '800', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  rowIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  social: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, minHeight: 42, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
});
