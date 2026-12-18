import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useScreenTracking } from '@/lib/analytics';
import { AuthProvider } from '@/lib/auth';
import { I18nProvider } from '@/lib/i18n';
import { colors } from '@/lib/theme';

export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  useScreenTracking();
  const [client] = React.useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } }));
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={client}>
        <I18nProvider>
          <AuthProvider>
            <StatusBar style="dark" />
            <Stack screenOptions={{ headerTintColor: colors.brandDark, headerBackTitle: '', contentStyle: { backgroundColor: colors.sand } }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="business/[slug]" options={{ title: '' }} />
              <Stack.Screen name="calculator/[slug]" options={{ title: '' }} />
              <Stack.Screen name="business/new" options={{ title: '' }} />
              <Stack.Screen name="tip/[slug]" options={{ title: '' }} />
              <Stack.Screen name="notifications" options={{ title: '' }} />
              <Stack.Screen name="search" options={{ title: '' }} />
              <Stack.Screen name="categories" options={{ headerShown: false }} />
              <Stack.Screen name="category/[slug]" options={{ headerShown: false }} />
              <Stack.Screen name="events" options={{ headerShown: false }} />
              <Stack.Screen name="contact" options={{ headerShown: false }} />
              <Stack.Screen name="event/[slug]" options={{ headerShown: false }} />
            </Stack>
          </AuthProvider>
        </I18nProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
