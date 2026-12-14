import * as SecureStore from 'expo-secure-store';
import { createApiClient } from '@eco/api-client';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000/api/v1';

/**
 * Image URLs from a local API point at "localhost", which on a phone or emulator is the device itself.
 * Rewrite those to the API's own host (e.g. 10.0.2.2 on the Android emulator). Other URLs are unchanged.
 */
export function mediaUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
      const api = new URL(API_URL);
      u.protocol = api.protocol;
      u.hostname = api.hostname;
      u.port = api.port;
      return u.toString();
    }
  } catch {
    /* keep as is */
  }
  return url;
}
export const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? 'https://eco-business-cambodia.com';

/**
 * A file served by the website (e.g. "/attribution/logo.png") as a full URL the phone can load.
 * In local development the site is on "localhost", which on a phone/emulator is the device itself,
 * so the host is swapped for the API's host (e.g. 10.0.2.2) while keeping the website's port.
 */
export function siteAsset(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  try {
    const u = new URL(path, SITE_URL);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') u.hostname = new URL(API_URL).hostname;
    return u.toString();
  } catch {
    return undefined;
  }
}

const REFRESH_KEY = 'eco.refreshToken';
let accessToken: string | null = null;

/** Access token in memory only; the refresh token in the OS keychain / keystore. */
export const api = createApiClient({
  baseUrl: API_URL,
  platform: 'mobile',
  tokens: {
    getAccessToken: () => accessToken,
    setAccessToken: (t) => { accessToken = t; },
    getRefreshToken: () => SecureStore.getItemAsync(REFRESH_KEY),
    setRefreshToken: async (t) => {
      if (t) await SecureStore.setItemAsync(REFRESH_KEY, t);
      else await SecureStore.deleteItemAsync(REFRESH_KEY);
    },
  },
});

export const hasStoredSession = async () => !!(await SecureStore.getItemAsync(REFRESH_KEY));
