# Google Analytics (visitor numbers)

The website reports public page views to Google Analytics 4 (GA4), and **Admin → Overview → Visitors** shows the totals. Without the settings below nothing is sent to Google, and the Overview says that Analytics is not connected.

Admin, dashboard, account and password-reset pages are never measured, and search text is removed from page addresses.

## 1. Create the GA4 property

1. Open <https://analytics.google.com> → **Admin** → **Create** → **Property**. Set the time zone to Cambodia.
2. Add a **Web** data stream for the site's address. Copy the **Measurement ID** (`G-XXXXXXXXXX`).
3. In the stream, open **Enhanced measurement** (gear icon) → *Page views* → *Show advanced settings*, and turn off **Page changes based on browser history events**. The site reports these itself; leaving it on counts page views twice (visitor numbers are not affected).
4. In **Admin → Property details**, copy the numeric **Property ID**.

## 2. Let the API read the numbers

1. In <https://console.cloud.google.com>, choose or create a project and enable the **Google Analytics Data API**.
2. **IAM & Admin → Service accounts** → create one (no project roles needed) → **Keys** → **Add key** → JSON. A file downloads. It is a secret: never commit or email it.
3. In Google Analytics, **Admin → Property access management** → add the service account's email as **Viewer**.
4. Turn the file into one line:
   - Linux: `base64 -w0 key.json`
   - PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\key.json"))`

## 3. Settings (`.env`)

| Variable | Value | Used by |
|---|---|---|
| `NEXT_PUBLIC_GA_ID` | `G-XXXXXXXXXX` | website, **at build time** |
| `GA_PROPERTY_ID` | the numeric property ID | API |
| `GA_SERVICE_ACCOUNT_KEY_BASE64` | the line from step 2.4 (**secret**) | API |

On the server, run `dc up -d --build` afterwards. With GitHub Actions, set the repository variable `GA_ID`, and give the API task the two `GA_…` settings (the key through Secrets Manager).

In local development, `pnpm dev` reads only the two API settings from the root `.env`. You can see the numbers locally while your own visits are not counted.

## 4. Mobile app (Android)

1. In <https://console.firebase.google.com>, add Firebase to the Google Cloud project from step 2 (or create a project).
2. **Project settings → Integrations → Google Analytics**: link the **existing** GA4 property from step 1. With a separate property, app visitors would not appear in the Overview.
3. **Project settings → General → Add app → Android**, package name `com.ecobusinesscambodia.app`. Download `google-services.json` into `apps/mobile` (Git ignores it).
4. Give the file to the Expo build service, from `apps/mobile`, then make a new build:

   ```bash
   npx eas-cli@latest env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment preview --environment production --visibility secret
   npx eas-cli@latest build --platform android --profile preview
   ```

Only people who install the new build are counted. Test builds (`preview`) count too; development builds and Expo Go do not. When publishing on Google Play, declare analytics in the *Data safety* form; the app does not use the advertising ID.

**iPhone:** Firebase is left out of iOS builds (`react-native.config.js`). Adding it needs an Apple developer account, a `GoogleService-Info.plist`, dynamic frameworks, a small change in `src/lib/analytics.ts` and a test build.

## Good to know

- *Active now* appears within minutes; the daily numbers can take 24–48 hours to settle.
- "Visitors" are GA4 *active users*. Browsers that block Analytics are not counted.
- Analytics sets cookies. Mention it in the site's privacy information, and ask for consent where the law requires it (for example for visitors from the EU).
- **Mobile app:** once Android visitors arrive, the Overview shows website and app separately. The iPhone app is not measured yet (see step 4).
- *Could not be loaded*: look for `Google Analytics:` in the API log. A 403 usually means step 2.1 or 2.3 is missing.
