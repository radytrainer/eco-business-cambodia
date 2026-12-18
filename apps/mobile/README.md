# Eco Business Cambodia — mobile app (Expo SDK 58)

Tabs: **Explore** (search, category filters, near me, and **+** to add a business), **Map**, **Tips** (environmental articles with source attribution), **Calculators**, **Account** (login/register, saved businesses, add a business, language, push notifications, delete account). Business detail supports call, directions, website, save, share and reporting wrong information.

**Add a business** (`/business/new`) fills in GPS coordinates with `expo-location` (or takes them typed in), lets you pick a category, province and district, and attaches up to 5 photos from the camera or library (`expo-image-picker`). Photos are uploaded to `/media`, where the API re-encodes them and strips EXIF/GPS. The business is then created and submitted to the moderation queue, after the same Zod schema as the API has validated it on the device.

```bash
cp .env.example .env            # set EXPO_PUBLIC_API_URL to an address your phone/emulator can reach
pnpm --filter @eco/mobile start # then press a (Android) or i (iOS)
```

- **Maps use `expo-maps`, which needs a development build:** run `npx expo run:android` or `npx expo run:ios`, or `eas build --profile development`. Expo Go can run every screen except the map. Android also needs `GOOGLE_MAPS_ANDROID_API_KEY` set at build time; restrict that key to the app's package name and SHA-1.
- **Push notifications** need a development or EAS build and a physical device (the project ID is in `app.config.ts`).
- **Visitor statistics** (Android) use Google Analytics through Firebase and need `google-services.json`; without it, and in Expo Go and development builds, nothing is sent. Only the type of screen is reported, never which business or article. Setup: [Google Analytics](../../docs/deployment/google-analytics.md#4-mobile-app-android).
- **Tokens:** the refresh token is kept in the OS keychain/keystore (`expo-secure-store`). The access token only lives in memory.
- **Shared code:** the same packages as the web app: `@eco/api-client`, `@eco/shared-types` and `@eco/calculators`. Calculator results match the website exactly.
- Checks: `pnpm --filter @eco/mobile typecheck` and `npx expo-doctor`.

## Building the app with EAS

The project belongs to the Expo account **radypltv** (`owner` in `app.config.ts`). Build profiles are in `eas.json`:

| Profile | What you get | API it talks to |
|---|---|---|
| `preview` | An Android `.apk` to install directly on test phones (internal distribution, for UAT) | quizkh.store |
| `production` | Store builds (Android `.aab`, iOS); the build number goes up automatically | quizkh.store, change to the real domain at launch |

The project ID (`4ca120bf-…`) is already in `app.config.ts`. One-time setup on a new computer, from `apps/mobile`:

```bash
npx eas-cli@latest login                 # account radypltv
npx eas-cli@latest env:create --name GOOGLE_MAPS_ANDROID_API_KEY --value <key> --environment preview --environment production --visibility sensitive
```

Build an APK for testers (about 15 minutes in the Expo cloud; the link opens on Android phones):

```bash
npx eas-cli@latest build --platform android --profile preview
```

Push notifications also need Firebase (FCM) credentials for Android, uploaded with `npx eas-cli@latest credentials`. iOS builds need an Apple developer account.
