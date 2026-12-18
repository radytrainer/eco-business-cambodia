import { useSegments, usePathname } from 'expo-router';
import * as React from 'react';
import { Platform, TurboModuleRegistry } from 'react-native';

/** Route template without groups, e.g. "/business/[slug]": says which kind of screen, never which item. */
export function screenName(segments: readonly string[]) {
  return `/${segments.filter((s) => !/^\(.*\)$/.test(s)).join('/')}`;
}

type Analytics = { log: (screen: string) => void } | null;
let analytics: Analytics | undefined;

export function connect(): Analytics {
  // Android only for now (see react-native.config.js). Expo Go has no Firebase code, and importing the
  // package there would crash, so look for the native module first.
  if (Platform.OS !== 'android' || !TurboModuleRegistry.get('NativeRNFBTurboApp')) return null;
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { getApps } = require('@react-native-firebase/app') as typeof import('@react-native-firebase/app');
    if (!getApps().length) return null; // built without google-services.json
    const fb = require('@react-native-firebase/analytics') as typeof import('@react-native-firebase/analytics');
    /* eslint-enable @typescript-eslint/no-require-imports */
    const instance = fb.getAnalytics();
    // Development builds must not count as visitors. The choice is stored on the device, so set it both ways.
    fb.setAnalyticsCollectionEnabled(instance, !__DEV__).catch(() => undefined);
    if (__DEV__) return null;
    return { log: (screen) => void fb.logScreenView(instance, { screen_name: screen, screen_class: screen }).catch(() => undefined) };
  } catch {
    return null; // statistics must never break the app
  }
}

/** Counts screen views in Google Analytics (through Firebase). Use once, in the root layout. */
export function useScreenTracking() {
  const pathname = usePathname();
  const name = screenName(useSegments());
  React.useEffect(() => {
    if (analytics === undefined) analytics = connect();
    analytics?.log(name);
  }, [pathname, name]); // pathname too: opening a second business is a new view of the same screen
}
