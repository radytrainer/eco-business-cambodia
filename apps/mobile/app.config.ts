import type { ExpoConfig } from 'expo/config';

// Only public values belong here: everything in the app config ships inside the app binary.
// The project on expo.dev (EAS builds, push notifications). Both values are public.
const EXPO_OWNER = 'radypltv';
const EAS_PROJECT_ID = '4ca120bf-e64e-47ba-93aa-8a511ca30ad8';

// Path to the Firebase settings file for Android (visitor statistics). EAS provides it as a file variable.
// Without it the app builds and works, but sends no statistics.
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;

const config: ExpoConfig = {
  name: 'Eco Business Cambodia',
  owner: EXPO_OWNER,
  slug: 'eco-business-cambodia',
  scheme: 'ecobusiness',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.ecobusinesscambodia.app',
    infoPlist: { NSLocationWhenInUseUsageDescription: 'Your location is used to show eco-friendly businesses near you.' },
  },
  android: {
    package: 'com.ecobusinesscambodia.app',
    ...(googleServicesFile ? { googleServicesFile } : {}),
    adaptiveIcon: {
      backgroundColor: '#f1f8f3',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'CAMERA'],
    // No advertising ID: Google Analytics would otherwise add this permission.
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'com.google.android.gms.permission.AD_ID'],
    // Restrict this key to the Android app's package + SHA-1 in Google Cloud Console.
    config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY } },
  },
  web: { favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-maps',
    'expo-image',
    ['expo-location', { locationWhenInUsePermission: 'Your location is used to show eco-friendly businesses near you.' }],
    'expo-notifications',
    [
      'expo-image-picker',
      {
        cameraPermission: 'The camera is used to take photos of a business you are adding.',
        photosPermission: 'Your photos are used to add pictures of a business you are adding.',
        microphonePermission: false,
      },
    ],
  ],
  experiments: { typedRoutes: false },
  extra: {
    eas: { projectId: process.env.EAS_PROJECT_ID ?? EAS_PROJECT_ID },
  },
};

export default config;
