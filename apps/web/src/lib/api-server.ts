import 'server-only';
import { createApiClient } from '@eco/api-client';

/** Server-side API client (SSR / ISR). Uses the internal URL; no user tokens. */
export const serverApi = createApiClient({
  baseUrl: process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1',
  platform: 'server',
  fetchImpl: (input, init) => fetch(input, { ...init, next: { revalidate: 60 } } as RequestInit),
});

/** Swallows API errors for optional page sections so one failing widget never breaks a page. */
export async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch {
    return fallback;
  }
}
