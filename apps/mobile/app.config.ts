import type { ExpoConfig } from 'expo/config';

// Only public values belong here: everything in the app config ships inside the app binary.
const config: ExpoConfig = {
  name: 'Eco Business Cambodia',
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
    adaptiveIcon: {
      backgroundColor: '#f1f8f3',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'CAMERA'],
    blockedPermissions: ['android.permission.RECORD_AUDIO'],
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
    eas: { projectId: process.env.EAS_PROJECT_ID },
  },
};

export default config;
