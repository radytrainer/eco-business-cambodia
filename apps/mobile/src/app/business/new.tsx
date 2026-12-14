import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as React from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '@eco/api-client';
import { ECO_ACTION_GROUPS, type BusinessDetailDto, type BusinessStatus, type EcoActionGroup, type OpeningHourDto } from '@eco/shared-types';
import { businessUpsertSchema, contactFieldIssues, DESCRIPTION_MIN_LENGTH, normalizeCambodianPhone, submissionIssues, withHttps, type ContactField, type SubmissionRequirement } from '@eco/validation';
import { Button } from '@/components/ui';
import { api, mediaUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { categoryIcon, localizedName, tint } from '@/lib/categories';
import { ECO_GROUP_META } from '@/lib/eco';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

const MAX_PHOTOS = 5;
const inCambodia = (lat: number, lng: number) => lat >= 9.5 && lat <= 14.8 && lng >= 102.3 && lng <= 107.7;
/** "mycafe.com" → "https://mycafe.com" so owners do not have to type the scheme. */
const withScheme = withHttps;

type Photo = { uri: string; mimeType?: string; fileName?: string | null };
/** What the owner endpoint returns for one of the user's listings (any status). */
type OwnerDetail = BusinessDetailDto & { status: BusinessStatus; rejectionReason: string | null; logoMediaId: string | null; coverMediaId: string | null; pendingChange: { id: string; createdAt: string } | null };
/** Parts of a listing this form does not show; sent back unchanged because saving replaces the whole listing. */
type Kept = { km: { description: string | null; address: string | null } | null; otherCategoryIds: string[]; serviceIds: string[]; materialIds: string[]; openingHours: OpeningHourDto[]; logoMediaId: string | null; coverMediaId: string | null; imageIds: string[] };
type Req = SubmissionRequirement | 'name' | 'category' | 'province' | 'location' | 'contactFormat';
const STEPS = ['stepBasics', 'stepLocation', 'stepContact', 'stepEco', 'stepReview'] as const;
const STEP_ICON = ['storefront-outline', 'map-marker-outline', 'phone-outline', 'leaf', 'check-decagram-outline'] as const;
const STEP_OF: Record<Req, number> = { name: 0, category: 0, description: 0, province: 1, location: 1, address: 1, phone: 2, email: 2, contactFormat: 2, ecoActions: 3 };
const CONTACT_ROWS: { k: ContactField; icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; kb: 'phone-pad' | 'email-address' | 'url' | 'default'; ph: string }[] = [
  { k: 'phone', icon: 'phone', label: 'phone', kb: 'phone-pad', ph: '012 345 678' },
  { k: 'email', icon: 'email-outline', label: 'email2', kb: 'email-address', ph: 'hello@example.com' },
  { k: 'website', icon: 'web', label: 'website2', kb: 'url', ph: 'www.example.com' },
  { k: 'facebook', icon: 'facebook', label: 'facebook2', kb: 'url', ph: 'facebook.com/yourpage' },
  { k: 'telegram', icon: 'send-outline', label: 'telegram2', kb: 'default', ph: '@username' },
];

/** Uploads one local image (camera or library) through the API, which re-encodes it and strips EXIF/GPS. */
async function uploadPhoto(p: Photo, alt: string) {
  const fd = new FormData();
  const type = p.mimeType ?? 'image/jpeg';
  // Expo's fetch needs a real Blob; expo-file-system's File is one (RN-style { uri } parts are not supported).
  fd.append('file', new File(p.uri), p.fileName ?? `photo.${type.split('/')[1] ?? 'jpg'}`);
  fd.append('altText', alt.slice(0, 200));
  return (await api.raw<{ id: string; url: string }>('POST', '/media', fd, { isForm: true })).data;
}

/**
 * Add (or, with ?id=, edit) a business from the phone in five short steps.
 * Editing a draft or a sent-back listing saves and submits it; editing a live one sends a change request. It asks for exactly what the review needs
 * (same rules as the website and the API), checks them before sending, and never leaves duplicate drafts:
 * if submitting fails, the next try updates the draft that was already created.
 */
export default function NewBusiness() {
  const { t, locale } = useI18n();
  const { user, ready } = useAuth();
  const { id: editId } = useLocalSearchParams<{ id?: string }>();
  const existing = useQuery({ queryKey: ['me', 'business', editId, locale], queryFn: () => api.get<OwnerDetail>(`/me/businesses/${editId}`, { locale: 'en' }), enabled: !!editId && !!user });
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const scroll = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api.taxonomy.categories(), staleTime: 3_600_000 });
  const provs = useQuery({ queryKey: ['provinces'], queryFn: () => api.taxonomy.provinces(), staleTime: 3_600_000 });
  const eco = useQuery({ queryKey: ['eco-actions'], queryFn: () => api.taxonomy.ecoActions(), staleTime: 3_600_000 });

  const [step, setStep] = React.useState(0);
  const [f, setF] = React.useState({ nameEn: '', nameKm: '', description: '', address: '', phone: '', email: '', website: '', facebook: '', telegram: '' });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const [categoryId, setCategoryId] = React.useState<string | null>(null);
  const [provinceId, setProvinceId] = React.useState<string | null>(null);
  const [districtId, setDistrictId] = React.useState<string | null>(null);
  const [coords, setCoords] = React.useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = React.useState(false);
  const [ecoIds, setEcoIds] = React.useState<Set<string>>(new Set());
  const [openGroup, setOpenGroup] = React.useState<EcoActionGroup | null>(null);
  const [photos, setPhotos] = React.useState<Photo[]>([]);
  const [busy, setBusy] = React.useState<null | 'uploading' | 'saving'>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [createdId, setCreatedId] = React.useState<string | null>(null);
  const [showErrors, setShowErrors] = React.useState(false);
  const [existingImages, setExistingImages] = React.useState<{ id: string; url: string }[]>([]);
  const [kept, setKept] = React.useState<Kept | null>(null);
  const [touched, setTouched] = React.useState<Set<ContactField>>(new Set());
  const live = existing.data?.status === 'PUBLISHED';
  const locked = existing.data?.status === 'SUBMITTED'; // in review: wait for the decision

  // Fill the form once from the saved listing (English text is the one edited here).
  const hydrated = React.useRef(false);
  React.useEffect(() => {
    const b = existing.data;
    if (!b || hydrated.current) return;
    hydrated.current = true;
    const en = b.translations.find((x) => x.locale === 'en');
    const km = b.translations.find((x) => x.locale === 'km');
    setF({ nameEn: en?.name ?? b.name, nameKm: km?.name ?? '', description: en?.description ?? '', address: en?.address ?? '', phone: b.phone ?? '', email: b.email ?? '', website: b.website ?? '', facebook: b.facebook ?? '', telegram: b.telegram ?? '' });
    setCategoryId(b.primaryCategory.id);
    setProvinceId(b.province?.id ?? null);
    setDistrictId(b.district?.id ?? null);
    setCoords({ lat: b.latitude, lng: b.longitude });
    setEcoIds(new Set(b.ecoActions.map((a) => a.id)));
    setExistingImages(b.images.map((i) => ({ id: i.id, url: i.url })));
    setCreatedId(b.id);
    setKept({
      km: km ? { description: km.description, address: km.address } : null,
      otherCategoryIds: b.categories.map((c) => c.id).filter((cid) => cid !== b.primaryCategory.id),
      serviceIds: b.services.map((x) => x.id), materialIds: b.materials.map((x) => x.id),
      openingHours: b.openingHours, logoMediaId: b.logoMediaId, coverMediaId: b.coverMediaId, imageIds: b.images.map((i) => i.id),
    });
  }, [existing.data]);

  const districts = provs.data?.find((p) => p.id === provinceId)?.districts ?? [];

  // Everything still missing, across all steps (same rules as the review on the server).
  const missing: Req[] = [
    ...(!f.nameEn.trim() ? (['name'] as Req[]) : []),
    ...(!categoryId ? (['category'] as Req[]) : []),
    ...(!provinceId ? (['province'] as Req[]) : []),
    ...(!coords ? (['location'] as Req[]) : []),
    ...submissionIssues({ descriptionEn: f.description, addressEn: f.address, phone: f.phone, email: f.email, website: f.website, facebook: f.facebook, telegram: f.telegram, ecoActionCount: ecoIds.size }),
  ];
  // Filled-in contact details that are not in a usable format (e.g. a phone number that is not Cambodian).
  const badContacts = contactFieldIssues(f);
  if (badContacts.length) missing.push('contactFormat');
  const missingHere = missing.filter((m) => STEP_OF[m] === step);

  const goto = (n: number) => { setStep(n); setShowErrors(false); scroll.current?.scrollTo({ y: 0, animated: false }); };
  // Missing items: highlight the fields in red and scroll to the summary at the bottom so it is never missed.
  const next = () => (missingHere.length ? (setShowErrors(true), setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50)) : goto(step + 1));

  async function locate() {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return Alert.alert(t('locationDenied'));
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      if (!inCambodia(pos.coords.latitude, pos.coords.longitude)) return Alert.alert(t('outsideCambodia'));
      setCoords({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) });
    } catch {
      Alert.alert(t('locationUnavailable'));
    } finally {
      setLocating(false);
    }
  }

  async function addPhoto(source: 'camera' | 'library') {
    if (existingImages.length + photos.length >= MAX_PHOTOS) return;
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, exif: false, allowsEditing: false };
    let res: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return Alert.alert(t('cameraDenied'));
      res = await ImagePicker.launchCameraAsync(opts);
    } else {
      res = await ImagePicker.launchImageLibraryAsync({ ...opts, allowsMultipleSelection: true, selectionLimit: MAX_PHOTOS - existingImages.length - photos.length });
    }
    if (res.canceled) return;
    setPhotos((cur) => [...cur, ...res.assets.map((a) => ({ uri: a.uri, mimeType: a.mimeType, fileName: a.fileName }))].slice(0, MAX_PHOTOS - existingImages.length));
  }

  async function submit() {
    setError(null);
    if (missing.length) { setShowErrors(true); return; }
    const body = {
      translations: [
        { locale: 'en' as const, name: f.nameEn.trim(), description: f.description.trim(), address: f.address.trim() },
        ...(f.nameKm.trim() ? [{ locale: 'km' as const, name: f.nameKm.trim(), description: kept?.km?.description ?? undefined, address: kept?.km?.address ?? undefined }] : []),
      ],
      primaryCategoryId: categoryId!,
      categoryIds: [categoryId!, ...(kept?.otherCategoryIds ?? []).filter((c) => c !== categoryId)].slice(0, 5),
      serviceIds: kept?.serviceIds ?? [],
      materialIds: kept?.materialIds ?? [],
      openingHours: kept?.openingHours ?? [],
      logoMediaId: kept?.logoMediaId ?? null,
      ecoActionIds: [...ecoIds],
      provinceId: provinceId!,
      districtId,
      latitude: coords!.lat,
      longitude: coords!.lng,
      phone: f.phone.trim() ? normalizeCambodianPhone(f.phone) ?? f.phone.trim() : null,
      email: f.email.trim() || null,
      website: withScheme(f.website) || null,
      facebook: withScheme(f.facebook) || null,
      telegram: f.telegram.trim() || null,
    };
    const parsed = businessUpsertSchema.safeParse(body); // same schema as the API, which re-validates
    if (!parsed.success) return setError(parsed.error.issues.map((i) => (i.path[0] === 'phone' ? t('errPhone') : `${String(i.path[0])}: ${i.message}`)).join('\n'));
    try {
      setBusy('uploading');
      const media = [];
      for (const p of photos) media.push(await uploadPhoto(p, f.nameEn.trim()));
      setBusy('saving');
      const imageIds = [...existingImages.map((i) => i.id), ...media.map((m) => m.id)];
      // Keep the saved cover unless the owner removed that photo here.
      const removed = new Set((kept?.imageIds ?? []).filter((x) => !existingImages.some((i) => i.id === x)));
      const keptCover = kept?.coverMediaId && !removed.has(kept.coverMediaId) ? kept.coverMediaId : null;
      const payload = { ...body, imageMediaIds: imageIds, coverMediaId: keptCover ?? imageIds[0] ?? null };
      let id = createdId;
      if (id) await api.businesses.update(id, payload);
      else { id = (await api.businesses.create(payload)).id; setCreatedId(id); }
      await qc.invalidateQueries({ queryKey: ['my-businesses'] });
      await qc.invalidateQueries({ queryKey: ['me', 'business', id] });
      if (live) {
        // A live listing is not re-submitted: the update above became a change request for moderators.
        Alert.alert(t('changesSentTitle'), t('changesSentBody'), [{ text: 'OK', onPress: () => router.back() }]);
        return;
      }
      await api.businesses.submit(id);
      await qc.invalidateQueries({ queryKey: ['my-businesses'] });
      Alert.alert(t('submittedTitle'), t('submittedBody'), [{ text: 'OK', onPress: () => router.back() }]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (!ready) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />;
  if (!user) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.sand, padding: 20, gap: 16, justifyContent: 'center' }}>
        <Stack.Screen options={{ title: t('addBusiness') }} />
        <View style={[s.iconTile, { alignSelf: 'center', width: 72, height: 72, borderRadius: 22 }]}><MaterialCommunityIcons name="storefront-outline" size={36} color={colors.brandDark} /></View>
        <Text style={[s.h1, { textAlign: 'center' }]}>{t('addBizCtaTitle')}</Text>
        <Text style={[s.muted, { textAlign: 'center' }]}>{t('addBusinessIntro')}</Text>
        <Button title={t('loginToAdd')} onPress={() => router.navigate('/account')} />
      </View>
    );
  }

  if (editId && existing.isLoading) return <View style={{ flex: 1, backgroundColor: colors.sand }}><Stack.Screen options={{ title: t('editBusiness') }} /><ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} /></View>;
  if (editId && (existing.isError || locked)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.sand, padding: 20, gap: 14, justifyContent: 'center' }}>
        <Stack.Screen options={{ title: t('editBusiness') }} />
        <MaterialCommunityIcons name={locked ? 'clock-outline' : 'alert-circle-outline'} size={44} color={locked ? '#9a5b00' : colors.danger} style={{ alignSelf: 'center' }} />
        <Text style={[s.muted, { textAlign: 'center' }]}>{locked ? t('inReviewNote') : t('error')}</Text>
        <Button title={t('back')} variant="outline" onPress={() => router.back()} />
      </View>
    );
  }

  const err = (r: Req) => showErrors && missing.includes(r);
  const progress = (step + 1) / STEPS.length;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.sand }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: editId ? t('editBusiness') : t('addBusiness') }} />
      {/* Stepper: icon per step, joined by a line; done steps can be revisited */}
      <View style={s.stepper}>
        <View style={s.stepRow}>
          <View style={s.stepLine} />
          <View style={[s.stepLine, s.stepLineOn, { width: `${(step / (STEPS.length - 1)) * 80}%` }]} />
          {STEPS.map((k, i) => {
            const done = i < step;
            const active = i === step;
            const hasErr = showErrors && missingHere.length > 0 && active;
            return (
              <Pressable key={k} onPress={() => done && goto(i)} disabled={!done} accessibilityRole="button" accessibilityLabel={`${t('stepOf')} ${i + 1}: ${t(k)}`} accessibilityState={{ selected: active }} style={s.stepItem}>
                <View style={[s.stepCircle, (done || active) && s.stepCircleOn, active && s.stepCircleActive, hasErr && { backgroundColor: colors.danger, borderColor: colors.danger }]}>
                  <MaterialCommunityIcons name={done ? 'check' : STEP_ICON[i]!} size={active ? 20 : 17} color={done || active ? '#fff' : colors.muted} />
                </View>
                <Text style={[s.stepName, active && { color: colors.brandDark, fontWeight: '800' }]} numberOfLines={1}>{t(k)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {/* Step header */}
        <View style={s.stepHead}>
          <View style={s.stepHeadIcon}><MaterialCommunityIcons name={STEP_ICON[step]!} size={24} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.stepHeadKicker}>{t('stepOf')} {step + 1} {t('of')} {STEPS.length} · {Math.round(progress * 100)}%</Text>
            <Text style={s.stepHeadTitle}>{t(STEPS[step])}</Text>
            <Text style={s.stepHeadHelp}>{t(`${STEPS[step]}Help` as never)}</Text>
          </View>
        </View>
        {step === 0 && !editId && (
          <View style={s.perks}>
            {([['gift-outline', 'perkFree'], ['shield-check-outline', 'perkReviewed'], ['translate', 'perkBilingual']] as const).map(([icon, key]) => (
              <View key={key} style={s.perk}><MaterialCommunityIcons name={icon} size={16} color={colors.brandDark} /><Text style={s.perkText}>{t(key)}</Text></View>
            ))}
          </View>
        )}
        {step === 0 && existing.data?.status === 'REJECTED' && existing.data.rejectionReason && (
          <View style={[s.note, { borderColor: '#f3c7c2', backgroundColor: '#fdecea' }]}>
            <MaterialCommunityIcons name="message-alert-outline" size={20} color={colors.danger} />
            <View style={{ flex: 1 }}><Text style={[s.noteTitle, { color: colors.danger }]}>{t('rejectedReason')}</Text><Text style={s.noteText}>{existing.data.rejectionReason}</Text></View>
          </View>
        )}
        {step === 0 && live && (
          <View style={s.note}>
            <MaterialCommunityIcons name="information-outline" size={20} color={colors.brandDark} />
            <Text style={[s.noteText, { flex: 1 }]}>{existing.data?.pendingChange ? t('pendingNote') : t('liveNote')}</Text>
          </View>
        )}
        {step === 0 && (
          <>
            <Field label={t('nameEn')} required error={err('name')}>
              <TextInput value={f.nameEn} onChangeText={set('nameEn')} maxLength={160} style={s.input} accessibilityLabel={t('nameEn')} />
            </Field>
            <Field label={t('nameKm')}>
              <TextInput value={f.nameKm} onChangeText={set('nameKm')} maxLength={160} style={s.input} accessibilityLabel={t('nameKm')} />
            </Field>
            <Field label={t('category')} required error={err('category')}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {cats.data?.map((c) => {
                  const on = categoryId === c.id;
                  return (
                    <Pressable key={c.id} onPress={() => setCategoryId(c.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                      style={[s.option, on && { borderColor: c.color, backgroundColor: tint(c.color, '18') }]}>
                      <MaterialCommunityIcons name={categoryIcon(c.icon)} size={18} color={c.color} />
                      <Text style={[s.optionText, on && { fontWeight: '700' }]}>{localizedName(c, locale)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Field>
            <Field label={t('description')} required error={err('description')} hint={t('descHint')}>
              <TextInput value={f.description} onChangeText={set('description')} multiline maxLength={5000} style={[s.input, { minHeight: 120, textAlignVertical: 'top', paddingTop: 12 }]} accessibilityLabel={t('description')} />
              <Text style={[s.counter, f.description.trim().length >= DESCRIPTION_MIN_LENGTH && { color: colors.brand }]}>
                {f.description.trim().length} / {DESCRIPTION_MIN_LENGTH} {t('chars')}
              </Text>
            </Field>
          </>
        )}

        {step === 1 && (
          <>
            <Field label={t('location')} required error={err('location')}>
              <Pressable onPress={locate} disabled={locating} accessibilityRole="button" style={[s.locate, coords && { borderColor: colors.brand, backgroundColor: colors.brandSoft }]}>
                <View style={[s.iconTile, coords && { backgroundColor: colors.brand }]}>
                  {locating ? <ActivityIndicator color={colors.brand} /> : <MaterialCommunityIcons name={coords ? 'check' : 'crosshairs-gps'} size={24} color={coords ? '#fff' : colors.brandDark} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.locateTitle}>{coords ? t('locationSet') : locating ? t('locating') : t('useMyLocation')}</Text>
                  <Text style={s.muted}>{coords ? `${coords.lat}, ${coords.lng}` : t('locateHint')}</Text>
                </View>
              </Pressable>
            </Field>
            <Field label={t('province')} required error={err('province')}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {provs.data?.map((p) => (
                  <Chip key={p.id} label={localizedName(p, locale)} on={provinceId === p.id} onPress={() => { setProvinceId(p.id); setDistrictId(null); }} />
                ))}
              </View>
            </Field>
            {districts.length > 0 && (
              <Field label={t('district')}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {districts.map((d) => <Chip key={d.id} label={localizedName(d, locale)} on={districtId === d.id} onPress={() => setDistrictId(districtId === d.id ? null : d.id)} />)}
                </View>
              </Field>
            )}
            <Field label={t('address')} required error={err('address')} hint={t('addressHint')}>
              <TextInput value={f.address} onChangeText={set('address')} maxLength={300} style={s.input} accessibilityLabel={t('address')} />
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <View style={[s.contactBanner, (err('phone') || err('email')) && { borderColor: colors.danger, backgroundColor: '#fdf2f2' }]}>
              <MaterialCommunityIcons name={err('phone') || err('email') ? 'alert-circle-outline' : 'information-outline'} size={18} color={err('phone') || err('email') ? colors.danger : colors.brandDark} />
              <Text style={[s.noteText, { flex: 1 }, (err('phone') || err('email')) && { color: colors.danger, fontWeight: '600' }]}>{t('contactHint')}</Text>
            </View>
            {CONTACT_ROWS.map(({ k, icon, label, kb, ph }) => {
              const filled = !!f[k].trim();
              const bad = badContacts.includes(k);
              const required = k === 'phone' || k === 'email';
              const showMissing = required && err(k);
              const showBad = (bad && (touched.has(k) || showErrors)) || showMissing;
              return (
                <View key={k} style={{ gap: 6 }}>
                  <Text style={[s.contactLabel, showBad && { color: colors.danger }]}>{t(label as never)}{required ? <Text style={{ color: colors.danger }}> *</Text> : null}</Text>
                  <View style={[s.contactRow, showBad && { borderColor: colors.danger, backgroundColor: '#fdf2f2' }, filled && !bad && { borderColor: colors.brandLine }]}>
                    <MaterialCommunityIcons name={icon} size={20} color={showBad ? colors.danger : colors.brand} />
                    {k === 'phone' && <View style={s.flag}><Text style={s.flagText}>🇰🇭</Text></View>}
                    <TextInput value={f[k]} onChangeText={set(k)} placeholder={ph} placeholderTextColor={colors.muted} keyboardType={kb} autoCapitalize="none"
                      autoCorrect={false} style={s.contactInput} accessibilityLabel={t(label as never)} maxLength={k === 'phone' ? 30 : 500}
                      onBlur={() => {
                        setTouched((x) => new Set(x).add(k));
                        if (k === 'phone') { const n = normalizeCambodianPhone(f.phone); if (n) set('phone')(n); }
                        if ((k === 'website' || k === 'facebook') && f[k].trim()) set(k)(withScheme(f[k]));
                      }} />
                    {filled && !bad && <MaterialCommunityIcons name="check-circle" size={20} color={colors.brand} />}
                  </View>
                  {showBad ? <Text accessibilityRole="alert" style={s.fieldError}>{showMissing ? t(`req_${k}` as never) : t(`err_${k}` as never)}</Text>
                    : k === 'phone' ? <Text style={s.hint2}>{t('phoneHelp')}</Text> : null}
                </View>
              );
            })}
          </>
        )}

        {step === 3 && (
          <>
            <View style={s.rowBetween}>
              <Text style={[s.muted, { flex: 1 }, err('ecoActions') && { color: colors.danger, fontWeight: '600' }]}>{t('ecoHint')}</Text>
              <View style={s.countPill}><Text style={s.countText}>{ecoIds.size} {t('selected')}</Text></View>
            </View>
            {!eco.data && <ActivityIndicator color={colors.brand} />}
            {ECO_ACTION_GROUPS.map((g) => {
              const items = (eco.data ?? []).filter((a) => a.group === g);
              if (!items.length) return null;
              const meta = ECO_GROUP_META[g];
              const n = items.filter((a) => ecoIds.has(a.id)).length;
              const open = openGroup === g;
              return (
                <View key={g} style={s.group}>
                  <Pressable onPress={() => setOpenGroup(open ? null : g)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={[s.groupHead, { backgroundColor: tint(meta.color, '0d') }]}>
                    <View style={[s.groupIcon, { backgroundColor: tint(meta.color, '22') }]}><MaterialCommunityIcons name={meta.icon} size={20} color={meta.color} /></View>
                    <Text style={s.groupName}>{t(`eco_${g}`)}</Text>
                    {n > 0 && <View style={[s.groupBadge, { backgroundColor: meta.color }]}><Text style={s.groupBadgeText}>{n}</Text></View>}
                    <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
                  </Pressable>
                  {open && items.map((a) => {
                    const on = ecoIds.has(a.id);
                    return (
                      <Pressable key={a.id} onPress={() => setEcoIds((x) => { const nx = new Set(x); if (on) nx.delete(a.id); else nx.add(a.id); return nx; })}
                        accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={s.ecoItem}>
                        <MaterialCommunityIcons name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={on ? meta.color : colors.muted} />
                        <Text style={s.ecoText}>{localizedName(a, locale)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </>
        )}

        {step === 4 && (
          <>
            <Field label={`${t('photos')} (${existingImages.length + photos.length}/${MAX_PHOTOS})`} hint={t('photosHint')}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {existingImages.map((p, i) => (
                  <View key={p.id}>
                    <Image source={{ uri: mediaUrl(p.url) }} style={s.photo} />
                    <Pressable onPress={() => setExistingImages((cur) => cur.filter((x) => x.id !== p.id))} accessibilityRole="button" accessibilityLabel={`${t('remove')} ${i + 1}`} style={s.photoX}>
                      <Ionicons name="close" size={16} color="#fff" />
                    </Pressable>
                  </View>
                ))}
                {photos.map((p, i) => (
                  <View key={p.uri}>
                    <Image source={{ uri: p.uri }} style={s.photo} />
                    <Pressable onPress={() => setPhotos((cur) => cur.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`${t('remove')} ${i + 1}`} style={s.photoX}>
                      <Ionicons name="close" size={16} color="#fff" />
                    </Pressable>
                  </View>
                ))}
                {existingImages.length + photos.length < MAX_PHOTOS && (
                  <>
                    <PhotoButton icon="camera-outline" label={t('takePhoto')} onPress={() => addPhoto('camera')} />
                    <PhotoButton icon="image-multiple-outline" label={t('choosePhoto')} onPress={() => addPhoto('library')} />
                  </>
                )}
              </View>
            </Field>
            <View style={s.checklist}>
              <Text style={s.checklistTitle}>{t('checklist')}</Text>
              {(['name', 'category', 'description', 'location', 'province', 'address', 'phone', 'email', 'ecoActions'] as Req[]).map((r) => {
                const ok = !missing.includes(r);
                return (
                  <Pressable key={r} onPress={() => !ok && goto(STEP_OF[r])} disabled={ok} style={s.checkRow} accessibilityRole={ok ? undefined : 'button'}>
                    <MaterialCommunityIcons name={ok ? 'check-circle' : 'alert-circle-outline'} size={20} color={ok ? colors.brand : colors.danger} />
                    <Text style={[s.checkText, !ok && { color: colors.danger, fontWeight: '600' }]}>{t(`req_${r}` as never)}</Text>
                    {!ok && <Ionicons name="chevron-forward" size={16} color={colors.danger} />}
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {showErrors && missingHere.length > 0 && (
          <View accessibilityRole="alert" style={s.errorBox}>
            <Text style={s.errorTitle}>{t('fixErrors')}:</Text>
            {missingHere.map((m) => <Text key={m} style={s.errorText}>• {t(`req_${m}` as never)}</Text>)}
          </View>
        )}
        {error && <View accessibilityRole="alert" style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}
      </ScrollView>

      {/* Footer navigation */}
      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {step > 0 && <View style={{ flex: 1 }}><Button title={t('back')} variant="outline" onPress={() => goto(step - 1)} /></View>}
        <View style={{ flex: 2 }}>
          {step < STEPS.length - 1
            ? <Button title={t('next')} onPress={next} />
            : <Button title={busy === 'uploading' ? t('uploading') : live ? t('sendChanges') : editId ? t('saveAndSubmit') : t('submitForReview')} onPress={submit} loading={!!busy} disabled={missing.length > 0} />}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Field({ label, required, error, hint, children }: { label: string; required?: boolean; error?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={[s.label, error && { color: colors.danger }]}>{label}{required ? <Text style={{ color: colors.danger }}> *</Text> : null}</Text>
      {hint ? <Text style={[s.hint, error && { color: colors.danger }]}>{hint}</Text> : null}
      {children}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[s.option, on && { borderColor: colors.brand, backgroundColor: colors.brandSoft }]}>
      <Text style={[s.optionText, on && { fontWeight: '700', color: colors.brandDark }]}>{label}</Text>
    </Pressable>
  );
}

function PhotoButton({ icon, label, onPress }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.photoBtn, pressed && { opacity: 0.7 }]}>
      <MaterialCommunityIcons name={icon} size={26} color={colors.brand} />
      <Text style={s.photoBtnText} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: 22, fontWeight: '800', color: colors.ink },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  stepper: { backgroundColor: colors.surface, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 10, borderBottomWidth: 1, borderColor: colors.line },
  stepRow: { flexDirection: 'row', justifyContent: 'space-between' },
  stepLine: { position: 'absolute', left: '10%', right: '10%', top: 17, height: 2, backgroundColor: colors.line },
  stepLineOn: { right: undefined, backgroundColor: colors.brand },
  stepItem: { flex: 1, alignItems: 'center', gap: 5 },
  stepCircle: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepCircleOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  stepCircleActive: { borderColor: colors.brandLine, borderWidth: 3, transform: [{ scale: 1.08 }] },
  stepName: { fontSize: 11, color: colors.muted, fontWeight: '600', paddingHorizontal: 2 },
  stepHead: { flexDirection: 'row', gap: 14, padding: 16, borderRadius: 18, backgroundColor: colors.brandDark, overflow: 'hidden' },
  stepHeadIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  stepHeadKicker: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  stepHeadTitle: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 1 },
  stepHeadHelp: { color: 'rgba(255,255,255,0.88)', fontSize: 13.5, lineHeight: 19, marginTop: 3 },
  perks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -6 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: colors.brandLine },
  perkText: { fontSize: 12.5, fontWeight: '700', color: colors.brandDark },
  contactBanner: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.brandLine, backgroundColor: colors.brandSoft },
  contactLabel: { fontSize: 14, fontWeight: '700', color: colors.ink },
  flag: { paddingRight: 8, borderRightWidth: 1, borderColor: colors.line, marginRight: -4 },
  flagText: { fontSize: 18 },
  fieldError: { color: colors.danger, fontSize: 13, lineHeight: 18 },
  hint2: { color: colors.muted, fontSize: 12.5, lineHeight: 17 },
  stepLabel: { fontSize: 13, fontWeight: '700', color: colors.muted },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.brand },
  dot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  label: { fontSize: 15, fontWeight: '700', color: colors.ink },
  hint: { fontSize: 13, color: colors.muted, marginTop: -4 },
  input: { minHeight: 52, borderWidth: 1.5, borderColor: colors.lineStrong, borderRadius: 12, paddingHorizontal: 14, fontSize: 16, color: colors.ink, backgroundColor: colors.surface },
  counter: { fontSize: 12, color: colors.muted, textAlign: 'right' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 40, borderRadius: 12, borderWidth: 1.5, borderColor: '#c3cec6', backgroundColor: colors.surface },
  optionText: { fontSize: 14, color: colors.ink },
  iconTile: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  locate: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: colors.lineStrong, backgroundColor: colors.surface },
  locateTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderWidth: 1.5, borderColor: colors.lineStrong, borderRadius: 12, paddingHorizontal: 14, backgroundColor: colors.surface },
  contactInput: { flex: 1, fontSize: 16, color: colors.ink, minHeight: 50 },
  countPill: { paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: colors.brandSoft, justifyContent: 'center' },
  countText: { fontSize: 12.5, fontWeight: '800', color: colors.brandDark },
  group: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  groupIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  groupName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  groupBadge: { minWidth: 24, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  groupBadgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  ecoItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: 1, borderColor: colors.line },
  ecoText: { flex: 1, fontSize: 14.5, color: colors.ink },
  photo: { width: 100, height: 100, borderRadius: 14, backgroundColor: colors.line },
  photoX: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  photoBtn: { width: 100, height: 100, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.brandLine, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 6 },
  photoBtnText: { fontSize: 11.5, fontWeight: '600', color: colors.brandDark, textAlign: 'center' },
  checklist: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 4 },
  checklistTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, marginBottom: 6 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  checkText: { flex: 1, fontSize: 14, color: colors.ink },
  errorBox: { borderWidth: 1, borderColor: colors.danger, borderRadius: 12, padding: 12, gap: 4, backgroundColor: '#fdf2f2' },
  errorTitle: { color: colors.danger, fontWeight: '700' },
  errorText: { color: colors.danger },
  note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.brandLine, backgroundColor: colors.brandSoft },
  noteTitle: { fontSize: 14, fontWeight: '800' },
  noteText: { fontSize: 13.5, color: colors.ink, lineHeight: 19 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.line },
});
