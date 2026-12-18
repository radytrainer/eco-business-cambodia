import { createSign } from 'crypto';
import { Injectable, Logger, Module } from '@nestjs/common';
import type { AdminVisitorsDto } from '@eco/shared-types';
import { env } from '../config/env';
import { RedisService } from '../redis/redis.service';

const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://analyticsdata.googleapis.com/v1beta';
const CACHE_KEY = 'ga:visitors';
const CACHE_TTL = 300; // Google limits requests per property; the overview does not need fresher numbers
const DAYS = 30;

interface ServiceAccount { client_email: string; private_key: string }
interface GaRow { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }
export interface GaReport { rows?: GaRow[]; metadata?: { timeZone?: string } }

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');

/** Signed assertion that Google exchanges for a short-lived access token (OAuth 2.0 service-account flow). */
export function signAssertion(sa: ServiceAccount, nowSeconds = Math.floor(Date.now() / 1000)) {
  const body = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: SCOPE, aud: TOKEN_URL, iat: nowSeconds, exp: nowSeconds + 3600 })}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(sa.private_key, 'base64url')}`;
}

export function parseServiceAccount(base64: string): ServiceAccount {
  try {
    const sa = JSON.parse(Buffer.from(base64, 'base64').toString('utf8')) as Partial<ServiceAccount>;
    if (sa.client_email && sa.private_key) return { client_email: sa.client_email, private_key: sa.private_key };
  } catch {
    /* reported below, without echoing the key */
  }
  throw new Error('GA_SERVICE_ACCOUNT_KEY_BASE64 is not a base64-encoded service account JSON key');
}

const metric = (r?: GaRow) => Number(r?.metricValues?.[0]?.value ?? 0);
const dimension = (r: GaRow) => r.dimensionValues?.[0]?.value ?? '';

/** Turns Google's rows into the overview figures. Google omits days without visitors, so those are filled with 0. */
export function toVisitors(totals: GaReport, daily: GaReport, platforms: GaReport, realtime: GaReport, now = new Date()): Extract<AdminVisitorsDto, { status: 'ok' }> {
  const total = (name: string) => metric(totals.rows?.find((r) => dimension(r) === name));
  const perDay = new Map((daily.rows ?? []).map((r) => [dimension(r), metric(r)]));
  // "Today" is today in the property's time zone, as in Google's own reports.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: daily.metadata?.timeZone || 'Asia/Phnom_Penh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const byDay = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - (DAYS - 1 - i));
    const date = d.toISOString().slice(0, 10);
    return { date, count: perDay.get(date.replace(/-/g, '')) ?? 0 };
  });
  return {
    status: 'ok',
    activeNow: metric(realtime.rows?.[0]),
    today: total('today'),
    last7Days: total('last7'),
    last30Days: total('last30'),
    byDay,
    byPlatform: (platforms.rows ?? []).map((r) => ({ platform: dimension(r), count: metric(r) })),
  };
}

/** Reads visitor numbers from the Google Analytics 4 Data API. The key stays on the server. */
@Injectable()
export class GoogleAnalyticsService {
  private readonly logger = new Logger(GoogleAnalyticsService.name);
  constructor(private readonly redis: RedisService) {}

  async visitors(): Promise<AdminVisitorsDto> {
    const { GA_PROPERTY_ID: property, GA_SERVICE_ACCOUNT_KEY_BASE64: key } = env();
    if (!property || !key) return { status: 'not_configured' };
    try {
      return await this.redis.cached(CACHE_KEY, CACHE_TTL, () => this.load(property, key));
    } catch (e) {
      // The overview must keep working when Google is down or the access is wrong.
      this.logger.error(`Google Analytics: ${(e as Error).message}`);
      return { status: 'error' };
    }
  }

  private async load(property: string, key: string) {
    if (!/^\d+$/.test(property)) throw new Error('GA_PROPERTY_ID must be the numeric property ID, not the G-… measurement ID');
    const { access_token } = await this.post<{ access_token: string }>(
      TOKEN_URL,
      new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signAssertion(parseServiceAccount(key)) }),
    );
    const metrics = [{ name: 'activeUsers' }];
    const month = { startDate: `${DAYS - 1}daysAgo`, endDate: 'today' };
    const url = `${API}/properties/${property}`;
    const [batch, realtime] = await Promise.all([
      this.post<{ reports: GaReport[] }>(`${url}:batchRunReports`, {
        requests: [
          { metrics, dateRanges: [{ startDate: 'today', endDate: 'today', name: 'today' }, { startDate: '6daysAgo', endDate: 'today', name: 'last7' }, { ...month, name: 'last30' }] },
          { metrics, dateRanges: [month], dimensions: [{ name: 'date' }] },
          { metrics, dateRanges: [month], dimensions: [{ name: 'platform' }], orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }] },
        ],
      }, access_token),
      this.post<GaReport>(`${url}:runRealtimeReport`, { metrics }, access_token),
    ]);
    const [totals, daily, platforms] = batch.reports;
    if (!totals || !daily || !platforms) throw new Error('unexpected response (missing reports)');
    return toVisitors(totals, daily, platforms, realtime);
  }

  private async post<T>(url: string, body: URLSearchParams | object, token?: string): Promise<T> {
    const form = body instanceof URLSearchParams;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: form ? body.toString() : JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}: ${(await res.text()).slice(0, 300)}`);
    return (await res.json()) as T;
  }
}

@Module({ providers: [GoogleAnalyticsService], exports: [GoogleAnalyticsService] })
export class GoogleAnalyticsModule {}
