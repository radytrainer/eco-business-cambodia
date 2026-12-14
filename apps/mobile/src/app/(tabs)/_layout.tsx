import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

export default function TabsLayout() {
  const { t } = useI18n();
  const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: unknown; size: number }) => <Ionicons name={name} color={String(color ?? colors.muted)} size={size} />;
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.brand, tabBarInactiveTintColor: colors.muted, headerTintColor: colors.ink }}>
      <Tabs.Screen
        name="index"
        options={{ title: t('explore'), tabBarIcon: icon('compass'), headerShown: false }}
      />
      <Tabs.Screen name="map" options={{ title: t('map'), tabBarIcon: icon('map'), headerShown: false }} />
      <Tabs.Screen name="tips" options={{ title: t('tips'), tabBarIcon: icon('leaf'), headerShown: false }} />
      <Tabs.Screen name="calculators" options={{ title: t('calculators'), tabBarIcon: icon('calculator'), headerShown: false }} />
      <Tabs.Screen name="account" options={{ title: t('account'), tabBarIcon: icon('person-circle'), headerShown: false }} />
    </Tabs>
  );
}
