import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import * as React from 'react';
import { ActivityIndicator, Alert, Image, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ECO_ACTION_GROUPS, type BusinessDetailDto, type EcoActionDto, type EcoActionGroup } from '@eco/shared-types';
import { Button, styles as ui } from '@/components/ui';
import { api, mediaUrl, SITE_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { categoryIcon, localizedName, tint } from '@/lib/categories';
import { ECO_GROUP_META, cambodiaNow, isOpenNow, weekRows } from '@/lib/eco';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_KM = ['អាទិត្យ', 'ចន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];
const PREVIEW = 3; // eco-actions shown per area before "Show all"

export default function BusinessScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const q = useQuery({ queryKey: ['business', slug, locale], queryFn: () => api.businesses.bySlug(slug!, locale), enabled: !!slug });
  const favIds = useQuery({ queryKey: ['favorite-ids'], queryFn: () => api.get<string[]>('/favorites/ids'), enabled: !!user });
  const b = q.data;

  React.useEffect(() => { if (b) api.businesses.track(b.id, 'view').catch(() => {}); }, [b?.id]);
  useFocusEffect(React.useCallback(() => { setStatusBarStyle('light'); return () => setStatusBarStyle('dark'); }, []));

  const isFav = !!b && !!favIds.data?.includes(b.id);
  const fav = useMutation({
    mutationFn: () => (isFav ? api.favorites.remove(b!.id) : api.favorites.add(b!.id)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['favorite-ids'] }); qc.invalidateQueries({ queryKey: ['favorites'] }); },
  });

  // Scroll to an eco area when its icon in the summary is tapped.
  const scroll = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const content = React.useRef<React.ComponentRef<typeof View>>(null); // everything inside the ScrollView
  const groupRefs = React.useRef<Partial<Record<EcoActionGroup, React.ComponentRef<typeof View> | null>>>({});
  const [open, setOpen] = React.useState<Set<EcoActionGroup>>(new Set());
  const [pastCover, setPastCover] = React.useState(false); // show a solid strip behind the status bar once the cover is gone
  React.useEffect(() => {
    // Start with the two largest areas open, the rest folded, so the page stays short.
    if (!b) return;
    const sizes = ECO_ACTION_GROUPS.map((g) => [g, b.ecoActions.filter((a) => a.group === g).length] as const).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]);
    setOpen(new Set(sizes.slice(0, 2).map(([g]) => g)));
  }, [b?.id]);

  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: colors.sand }}><Stack.Screen options={{ headerShown: false }} /><ActivityIndicator style={{ marginTop: insets.top + 80 }} color={colors.brand} /></View>;
  if (!b) {
    return (
      <View style={{ flex: 1, padding: 24, paddingTop: insets.top + 60, gap: 12, backgroundColor: colors.sand }}>
        <Stack.Screen options={{ headerShown: false }} />
        <Text style={ui.muted}>{t('error')}</Text>
        <Button title={t('retry')} onPress={() => q.refetch()} />
      </View>
    );
  }

  const contact = (url: string) => { api.businesses.track(b.id, 'contact').catch(() => {}); Linking.openURL(url).catch(() => {}); };
  const directions = () => {
    const { latitude: lat, longitude: lng } = b;
    contact(Platform.OS === 'ios' ? `maps:?daddr=${lat},${lng}&q=${encodeURIComponent(b.name)}` : `geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(b.name)})`);
  };
  const share = () => Share.share({ message: `${b.name} — ${SITE_URL}/${locale}/business/${b.slug}` });
  const groups = ECO_ACTION_GROUPS.map((g) => ({ g, items: b.ecoActions.filter((a) => a.group === g) }));
  const used = groups.filter((x) => x.items.length > 0);
  const toggle = (g: EcoActionGroup) => setOpen((s) => { const n = new Set(s); if (n.has(g)) n.delete(g); else n.add(g); return n; });
  const jumpTo = (g: EcoActionGroup) => {
    setOpen((s) => new Set(s).add(g));
    // Measure the card where it is right now (other cards may have opened or closed since it was drawn),
    // after the next frame so the expanded card is laid out, then scroll its top just below the status bar.
    requestAnimationFrame(() => {
      const card = groupRefs.current[g];
      if (!card || !content.current) return;
      card.measureLayout(content.current, (_x: number, y: number) => scroll.current?.scrollTo({ y: Math.max(0, y - insets.top - 16), animated: true }), () => {});
    });
  };
  const cat = b.primaryCategory;
  const cover = mediaUrl(b.coverUrl);
  const logo = mediaUrl(b.logoUrl);

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 40 }} scrollEventThrottle={64}
        onScroll={(e) => { const past = e.nativeEvent.contentOffset.y > 200; if (past !== pastCover) setPastCover(past); }}>
        <View ref={content} collapsable={false}>
        {/* Cover (or the category colour) with round buttons on top. */}
        <View style={[s.cover, { backgroundColor: cat.color }]}>
          {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
            : <MaterialCommunityIcons name={categoryIcon(cat.icon)} size={170} color="rgba(255,255,255,0.14)" style={{ position: 'absolute', right: -10, bottom: 10 }} />}
          <View style={s.coverShade} />
          <View style={[s.coverBar, { top: insets.top + 8 }]}>
            <RoundButton icon="chevron-back" label={t('cancel')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <RoundButton icon="share-social-outline" label={t('share')} onPress={share} />
              <RoundButton icon={isFav ? 'heart' : 'heart-outline'} label={isFav ? t('saved') : t('save')} active={isFav} onPress={() => (user ? fav.mutate() : router.push('/account'))} />
            </View>
          </View>
        </View>

        {/* Identity card overlapping the cover. */}
        <View style={s.sheet}>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <View style={s.logo}>
              {logo ? <Image source={{ uri: logo }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
                : <MaterialCommunityIcons name={categoryIcon(cat.icon)} size={30} color={cat.color} />}
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={s.name} accessibilityRole="header">{b.name}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <View style={[s.tag, { backgroundColor: tint(cat.color) }]}>
                  <MaterialCommunityIcons name={categoryIcon(cat.icon)} size={13} color={cat.color} />
                  <Text style={[s.tagText, { color: cat.color }]}>{localizedName(cat, locale)}</Text>
                </View>
                {b.isVerified && (
                  <View style={[s.tag, { backgroundColor: colors.brandSoft }]}>
                    <MaterialCommunityIcons name="check-decagram" size={13} color={colors.brand} />
                    <Text style={[s.tagText, { color: colors.brandDark }]}>{t('verified')}</Text>
                  </View>
                )}
              </View>
              {b.province && (
                <Text style={s.place}><Ionicons name="location-outline" size={13} color={colors.muted} /> {[b.district && localizedName(b.district, locale), localizedName(b.province, locale)].filter(Boolean).join(', ')}</Text>
              )}
            </View>
          </View>

          <View style={s.actions}>
            {b.phone && <QuickAction icon="call-outline" label={t('call')} onPress={() => contact(`tel:${b.phone}`)} />}
            <QuickAction icon="navigate-outline" label={t('directions')} onPress={directions} />
            {b.website && <QuickAction icon="globe-outline" label={t('website')} onPress={() => contact(b.website!)} />}
            {b.facebook && <QuickAction icon="logo-facebook" label={t('facebook')} onPress={() => contact(b.facebook!)} />}
            {!b.website && !b.facebook && <QuickAction icon="share-social-outline" label={t('share')} onPress={share} />}
          </View>
        </View>

        {/* Eco summary: how much, and which of the nine areas. */}
        <View style={s.block}>
          <EcoSummary b={b} usedGroups={new Set(used.map((x) => x.g))} onPick={jumpTo} />
          {used.length > 0 && (
            <View style={{ marginTop: 22 }}>
              <View style={s.rowBetween}>
                <Text style={s.h2} accessibilityRole="header">{t('whatTheyDo')}</Text>
                <Pressable hitSlop={10} accessibilityRole="button" onPress={() => setOpen(open.size === used.length ? new Set() : new Set(used.map((x) => x.g)))}>
                  <Text style={s.link}>{open.size === used.length ? t('collapseAll') : t('expandAll')}</Text>
                </Pressable>
              </View>
              <View style={{ gap: 10, marginTop: 12 }}>
                {used.map(({ g, items }) => (
                  <View key={g} ref={(r) => { groupRefs.current[g] = r; }} collapsable={false}>
                    <EcoGroupCard group={g} items={items} expanded={open.has(g)} onToggle={() => toggle(g)} />
                  </View>
                ))}
              </View>
              <View style={s.note}>
                <MaterialCommunityIcons name={b.isVerified ? 'shield-check' : 'information-outline'} size={16} color={b.isVerified ? colors.brand : colors.muted} />
                <Text style={s.noteText}>{b.isVerified ? t('ecoNoteVerified') : t('ecoNoteReported')}</Text>
              </View>
            </View>
          )}
        </View>

        {b.description && <About text={b.description} />}
        <Hours b={b} />
        <ContactCard b={b} onDirections={directions} onContact={contact} />
        <Chips title={t('services')} items={b.services.map((x) => localizedName(x, locale))} />
        <Chips title={t('materials')} items={b.materials.map((x) => localizedName(x, locale))} icon="recycle" />

        {b.images.length > 0 && (
          <View style={s.block}>
            <Text style={[s.h2, { marginBottom: 12 }]}>{t('photosTitle')}</Text>
            <ScrollView horizontal contentContainerStyle={{ gap: 10 }} showsHorizontalScrollIndicator={false}>
              {b.images.map((img) => <Image key={img.id} source={{ uri: mediaUrl(img.url) }} style={s.photo} accessibilityLabel={img.altText ?? ''} />)}
            </ScrollView>
          </View>
        )}

        <View style={[s.block, { gap: 12 }]}>
          {b.attributionText && <Text style={[ui.muted, { fontSize: 12 }]}>{b.attributionText}</Text>}
          <ReportForm businessId={b.id} />
        </View>
        </View>
      </ScrollView>
      {pastCover && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.brandDark }} />}
    </View>
  );
}

function RoundButton({ icon, label, onPress, active }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => [s.round, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={22} color={active ? '#ff8a8a' : '#fff'} />
    </Pressable>
  );
}

function QuickAction({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.quick, pressed && { opacity: 0.7 }]}>
      <View style={s.quickIcon}><Ionicons name={icon} size={20} color={colors.brandDark} /></View>
      <Text style={s.quickText} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** Big number of practices plus the nine areas as icons: coloured when the business does something there. */
function EcoSummary({ b, usedGroups, onPick }: { b: BusinessDetailDto; usedGroups: Set<EcoActionGroup>; onPick: (g: EcoActionGroup) => void }) {
  const { t } = useI18n();
  const n = b.ecoActions.length;
  return (
    <View style={s.eco}>
      <MaterialCommunityIcons name="leaf" size={140} color="rgba(255,255,255,0.07)" style={{ position: 'absolute', right: -20, top: -24 }} />
      <Text style={s.ecoKicker}>{t('ecoActions')}</Text>
      {n === 0 ? <Text style={s.ecoEmpty}>{t('ecoNone')}</Text> : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 18, marginTop: 6 }}>
            <View>
              <Text style={s.ecoBig}>{n}</Text>
              <Text style={s.ecoSmall}>{t('ecoPractices')}</Text>
            </View>
            <View style={{ paddingBottom: 4 }}>
              <Text style={s.ecoMid}>{usedGroups.size}<Text style={s.ecoSmall}> / {ECO_ACTION_GROUPS.length}</Text></Text>
              <Text style={s.ecoSmall}>{t('ecoAreasOf')}</Text>
            </View>
          </View>
          <View style={s.ecoGrid}>
            {ECO_ACTION_GROUPS.map((g) => {
              const on = usedGroups.has(g);
              const count = b.ecoActions.filter((a) => a.group === g).length;
              return (
                <Pressable key={g} disabled={!on} onPress={() => onPick(g)} accessibilityRole="button" accessibilityState={{ disabled: !on }}
                  accessibilityLabel={`${t(`eco_${g}`)}: ${on ? `${count} ${t('actionsCount')}` : t('notListed')}`} style={({ pressed }) => [s.ecoCell, pressed && { opacity: 0.7 }]}>
                  <View style={[s.ecoIcon, on ? { backgroundColor: '#fff' } : s.ecoIconOff]}>
                    <MaterialCommunityIcons name={ECO_GROUP_META[g].icon} size={22} color={on ? ECO_GROUP_META[g].color : 'rgba(255,255,255,0.45)'} />
                    {on && <View style={s.ecoCount}><Text style={s.ecoCountText}>{count}</Text></View>}
                  </View>
                  <Text style={[s.ecoLabel, !on && { opacity: 0.5 }]} numberOfLines={2}>{t(`eco_${g}`)}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={s.ecoHint}>{t('ecoTapArea')}</Text>
        </>
      )}
    </View>
  );
}

/** One area: tinted header with meaning and count; tap to fold. Long lists show the first few, then "Show all". */
function EcoGroupCard({ group, items, expanded, onToggle }: { group: EcoActionGroup; items: EcoActionDto[]; expanded: boolean; onToggle: () => void }) {
  const { t, locale } = useI18n();
  const [all, setAll] = React.useState(false);
  const meta = ECO_GROUP_META[group];
  const shown = all ? items : items.slice(0, PREVIEW);
  return (
    <View style={s.card}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded }} style={[s.groupHead, { backgroundColor: tint(meta.color, '0d') }, expanded && s.groupHeadOpen]}>
        <View style={[s.groupIcon, { backgroundColor: tint(meta.color, '22') }]}>
          <MaterialCommunityIcons name={meta.icon} size={22} color={meta.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.groupName}>{t(`eco_${group}`)}</Text>
          <Text style={s.groupDesc} numberOfLines={2}>{t(`eco_${group}_desc` as never)}</Text>
        </View>
        <View style={[s.badge, { backgroundColor: tint(meta.color, '22') }]}><Text style={[s.badgeText, { color: meta.color }]}>{items.length}</Text></View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
      </Pressable>
      {expanded && (
        <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
          {shown.map((a) => (
            <View key={a.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <MaterialCommunityIcons name="check-circle" size={18} color={meta.color} style={{ marginTop: 1 }} />
              <Text style={s.item}>{localizedName(a, locale)}</Text>
            </View>
          ))}
          {items.length > PREVIEW && (
            <Pressable onPress={() => setAll((v) => !v)} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'flex-start', marginTop: 2 }}>
              <Text style={[s.link, { color: meta.color }]}>{all ? t('showLess') : `${t('showAll')} (${items.length})`}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

function About({ text }: { text: string }) {
  const { t } = useI18n();
  const [more, setMore] = React.useState(false);
  const long = text.length > 260;
  return (
    <View style={s.block}>
      <Text style={[s.h2, { marginBottom: 8 }]} accessibilityRole="header">{t('about')}</Text>
      <Text style={s.body} numberOfLines={more || !long ? undefined : 5}>{text}</Text>
      {long && <Pressable onPress={() => setMore((v) => !v)} hitSlop={8} style={{ marginTop: 6 }}><Text style={s.link}>{more ? t('showLess') : t('readMore')}</Text></Pressable>}
    </View>
  );
}

function Hours({ b }: { b: BusinessDetailDto }) {
  const { t, locale } = useI18n();
  if (!b.openingHours.length) return null;
  const days = locale === 'km' ? DAYS_KM : DAYS_EN;
  const openNow = isOpenNow(b.openingHours);
  const today = cambodiaNow().day;
  return (
    <View style={s.block}>
      <View style={s.rowBetween}>
        <Text style={s.h2} accessibilityRole="header">{t('hours')}</Text>
        {openNow != null && (
          <View style={[s.tag, { backgroundColor: openNow ? colors.brandSoft : '#fdecea' }]}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: openNow ? colors.brand : colors.danger }} />
            <Text style={[s.tagText, { color: openNow ? colors.brandDark : colors.danger }]}>{openNow ? t('openNow') : t('closedNow')}</Text>
          </View>
        )}
      </View>
      <View style={[s.card, { marginTop: 10, paddingVertical: 6 }]}>
        {weekRows(b.openingHours).map(({ day, text }) => (
          <View key={day} style={[s.hourRow, day === today && { backgroundColor: colors.brandSoft }]}>
            <Text style={[s.hourDay, day === today && { fontWeight: '700', color: colors.brandDark }]}>{days[day]}{day === today ? ` · ${t('today')}` : ''}</Text>
            <Text style={[s.hourTime, !text && { color: colors.muted }]}>{text === '24h' ? t('open24') : text ?? t('closed')}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function ContactCard({ b, onDirections, onContact }: { b: BusinessDetailDto; onDirections: () => void; onContact: (url: string) => void }) {
  const { t } = useI18n();
  const rows: { icon: keyof typeof Ionicons.glyphMap; text: string; onPress: () => void }[] = [];
  if (b.address) rows.push({ icon: 'location-outline', text: b.address, onPress: onDirections });
  if (b.phone) rows.push({ icon: 'call-outline', text: b.phone, onPress: () => onContact(`tel:${b.phone}`) });
  if (b.email) rows.push({ icon: 'mail-outline', text: b.email, onPress: () => onContact(`mailto:${b.email}`) });
  if (b.website) rows.push({ icon: 'globe-outline', text: b.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), onPress: () => onContact(b.website!) });
  if (b.telegram) rows.push({ icon: 'paper-plane-outline', text: b.telegram, onPress: () => onContact(b.telegram!.startsWith('http') ? b.telegram! : `https://t.me/${b.telegram!.replace(/^@/, '')}`) });
  if (!rows.length) return null;
  return (
    <View style={s.block}>
      <Text style={[s.h2, { marginBottom: 10 }]} accessibilityRole="header">{t('contactLocation')}</Text>
      <View style={s.card}>
        {rows.map((r, i) => (
          <Pressable key={i} onPress={r.onPress} accessibilityRole="link" style={({ pressed }) => [s.contactRow, i > 0 && { borderTopWidth: 1, borderColor: colors.line }, pressed && { backgroundColor: colors.sand }]}>
            <Ionicons name={r.icon} size={20} color={colors.brand} />
            <Text style={s.contactText} numberOfLines={2}>{r.text}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Chips({ title, items, icon = 'tag-outline' }: { title: string; items: string[]; icon?: keyof typeof MaterialCommunityIcons.glyphMap }) {
  if (!items.length) return null;
  return (
    <View style={s.block}>
      <Text style={[s.h2, { marginBottom: 10 }]} accessibilityRole="header">{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {items.map((x) => (
          <View key={x} style={s.chip}><MaterialCommunityIcons name={icon} size={14} color={colors.brand} /><Text style={s.chipText}>{x}</Text></View>
        ))}
      </View>
    </View>
  );
}

function ReportForm({ businessId }: { businessId: string }) {
  const { t } = useI18n();
  const [text, setText] = React.useState('');
  const [openForm, setOpenForm] = React.useState(false);
  const report = useMutation({
    mutationFn: () => api.businesses.report(businessId, { type: 'INCORRECT_INFO', message: text }),
    onSuccess: () => { setOpenForm(false); setText(''); Alert.alert(t('reportSent')); },
    onError: (e) => Alert.alert((e as Error).message),
  });
  if (!openForm) return <Button title={t('report')} variant="outline" onPress={() => setOpenForm(true)} />;
  return (
    <View style={{ gap: 8 }}>
      <TextInput value={text} onChangeText={setText} placeholder={t('reportPlaceholder')} placeholderTextColor={colors.muted} multiline
        style={[ui.input, { minHeight: 100, textAlignVertical: 'top', paddingTop: 10 }]} accessibilityLabel={t('report')} />
      <Button title={t('send')} onPress={() => report.mutate()} loading={report.isPending} disabled={text.trim().length < 5} />
      <Button title={t('cancel')} variant="outline" onPress={() => setOpenForm(false)} />
    </View>
  );
}

const s = StyleSheet.create({
  cover: { height: 250, overflow: 'hidden' },
  coverShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.22)' },
  coverBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.38)', alignItems: 'center', justifyContent: 'center' },
  sheet: { marginTop: -32, marginHorizontal: 12, backgroundColor: colors.surface, borderRadius: 22, padding: 16, gap: 16, borderWidth: 1, borderColor: colors.line, elevation: 3, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  logo: { width: 68, height: 68, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  name: { fontSize: 22, fontWeight: '800', color: colors.ink, lineHeight: 28 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  tagText: { fontSize: 12, fontWeight: '700' },
  place: { fontSize: 13, color: colors.muted },
  actions: { flexDirection: 'row', borderTopWidth: 1, borderColor: colors.line, paddingTop: 12 },
  quick: { flex: 1, alignItems: 'center', gap: 6, minHeight: 56 },
  quickIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  quickText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  block: { paddingHorizontal: 16, marginTop: 26 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h2: { fontSize: 19, fontWeight: '700', color: colors.ink },
  link: { fontSize: 14, fontWeight: '700', color: colors.brand },
  body: { fontSize: 15, lineHeight: 23, color: colors.ink },
  eco: { backgroundColor: colors.brandDark, borderRadius: 22, padding: 18, overflow: 'hidden' },
  ecoKicker: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  ecoEmpty: { color: '#fff', fontSize: 15, lineHeight: 22, marginTop: 8 },
  ecoBig: { color: '#fff', fontSize: 48, fontWeight: '800', lineHeight: 52 },
  ecoMid: { color: '#fff', fontSize: 28, fontWeight: '800' },
  ecoSmall: { color: 'rgba(255,255,255,0.8)', fontSize: 13 },
  ecoGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 18, rowGap: 14 },
  ecoCell: { width: '33.33%', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  ecoIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  ecoIconOff: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.25)', borderStyle: 'dashed' },
  ecoCount: { position: 'absolute', top: -6, right: -8, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: '#f59e0b', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.brandDark },
  ecoCountText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  ecoLabel: { color: '#fff', fontSize: 11.5, fontWeight: '600', textAlign: 'center', lineHeight: 15 },
  ecoHint: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 16, textAlign: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  groupHeadOpen: { borderBottomWidth: 1, borderColor: colors.line },
  groupIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  groupName: { fontSize: 16, fontWeight: '700', color: colors.ink },
  groupDesc: { fontSize: 12.5, color: colors.muted, marginTop: 2, lineHeight: 17 },
  badge: { minWidth: 28, height: 24, paddingHorizontal: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 13, fontWeight: '800' },
  item: { flex: 1, fontSize: 14.5, color: colors.ink, lineHeight: 21 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 12 },
  noteText: { flex: 1, fontSize: 12.5, color: colors.muted },
  hourRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 9 },
  hourDay: { fontSize: 14.5, color: colors.ink },
  hourTime: { fontSize: 14.5, color: colors.ink, fontVariant: ['tabular-nums'] },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14 },
  contactText: { flex: 1, fontSize: 14.5, color: colors.ink },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  chipText: { fontSize: 13.5, color: colors.ink },
  photo: { width: 200, height: 140, borderRadius: 14, backgroundColor: colors.line },
});
