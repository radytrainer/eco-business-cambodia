import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { getCalculator } from '@eco/calculators';
import { CalculatorPanel } from '@/components/calculator-panel';
import { Hero, s as hs } from '@/components/home';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';
import { calculatorIcon } from '@/lib/calculators';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

/** One calculator on its own screen (deep links such as /calculator/hotel-bottles); the Calculators tab shows the same panel. */
export default function CalculatorScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const router = useRouter();
  const q = useQuery({ queryKey: ['calculator', slug, locale], queryFn: () => api.calculators.bySlug(slug!, locale), enabled: !!slug });
  const def = slug ? getCalculator(slug) : undefined;

  if (!def || !q.data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.sand }}>
        <Stack.Screen options={{ headerShown: false }} />
        {q.isError || (slug && !def)
          // An unknown slug, e.g. an old link to a calculator that is no longer shown: point to the ones there are.
          ? <View style={{ marginTop: 120, paddingHorizontal: 24, alignItems: 'center', gap: 16 }}>
              <Text style={{ textAlign: 'center', color: colors.muted }}>{slug && !def ? t('calcUnavailable') : t('error')}</Text>
              <Button title={t('calculators')} onPress={() => router.replace('/calculators')} />
            </View>
          : <ActivityIndicator style={{ marginTop: 120 }} color={colors.brand} />}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.sand }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Hero back overlap icon={calculatorIcon(def.slug)}>
          <Text style={[hs.heroTitle, { marginTop: 10 }]} accessibilityRole="header">{q.data.name}</Text>
          {q.data.description ? <Text style={hs.heroSub}>{q.data.description}</Text> : null}
        </Hero>
        <View style={{ marginTop: -24 }}>
          <CalculatorPanel key={q.data.slug} calc={q.data} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
