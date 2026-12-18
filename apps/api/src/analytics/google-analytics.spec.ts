import { createVerify, generateKeyPairSync } from 'crypto';
import { GoogleAnalyticsService, parseServiceAccount, signAssertion, toVisitors } from './google-analytics.service';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const account = { client_email: 'reader@example.iam.gserviceaccount.com', private_key: privateKey };
const encoded = Buffer.from(JSON.stringify(account)).toString('base64');
const row = (dimension: string | null, value: string) => ({ ...(dimension ? { dimensionValues: [{ value: dimension }] } : {}), metricValues: [{ value }] });

const mockEnv: Record<string, string | undefined> = {};
jest.mock('../config/env', () => ({ env: () => mockEnv }));

const totals = { rows: [row('last30', '90'), row('today', '4'), row('last7', '25')] };
const daily = { rows: [row('20261217', '7'), row('20261218', '4')], metadata: { timeZone: 'Asia/Phnom_Penh' } };
const platforms = { rows: [row('web', '80'), row('Android', '10')] };

describe('google analytics', () => {
  it('signs an assertion Google can verify', () => {
    const [h, p, s] = signAssertion(account, 1000).split('.') as [string, string, string];
    expect(createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publicKey, s, 'base64url')).toBe(true);
    expect(JSON.parse(Buffer.from(p, 'base64url').toString())).toMatchObject({ iss: account.client_email, iat: 1000, exp: 4600 });
  });

  it('rejects a malformed key without repeating it', () => {
    expect(() => parseServiceAccount('c2VjcmV0')).toThrow(/^GA_SERVICE_ACCOUNT_KEY_BASE64 is not/);
  });

  it('reads totals by range name, fills empty days, and uses the property time zone', () => {
    // 18:00 UTC on the 17th is already the 18th in Phnom Penh.
    const v = toVisitors(totals, daily, platforms, { rows: [row(null, '3')] }, new Date('2026-12-17T18:00:00Z'));
    expect(v).toMatchObject({ activeNow: 3, today: 4, last7Days: 25, last30Days: 90 });
    expect(v.byDay).toHaveLength(30);
    expect(v.byDay[0]).toEqual({ date: '2026-11-19', count: 0 });
    expect(v.byDay.slice(-2)).toEqual([{ date: '2026-12-17', count: 7 }, { date: '2026-12-18', count: 4 }]);
    expect(v.byPlatform).toEqual([{ platform: 'web', count: 80 }, { platform: 'Android', count: 10 }]);
  });

  it('reports zero for a new property without any rows', () => {
    expect(toVisitors({}, {}, {}, {})).toMatchObject({ activeNow: 0, today: 0, last7Days: 0, last30Days: 0, byPlatform: [] });
  });

  describe('visitors()', () => {
    const redis = { cached: (_k: string, _t: number, load: () => unknown) => load() };
    const service = new GoogleAnalyticsService(redis as never);
    const fetchMock = jest.spyOn(global, 'fetch');
    beforeEach(() => {
      fetchMock.mockReset();
      jest.spyOn(service['logger'], 'error').mockImplementation(() => undefined);
      Object.assign(mockEnv, { GA_PROPERTY_ID: '123', GA_SERVICE_ACCOUNT_KEY_BASE64: encoded });
    });
    afterAll(() => fetchMock.mockRestore());

    it('does not call Google when not configured', async () => {
      mockEnv.GA_PROPERTY_ID = undefined;
      expect(await service.visitors()).toEqual({ status: 'not_configured' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('gets a token, then the reports', async () => {
      fetchMock.mockImplementation(async (u) => {
        const url = String(u);
        return Response.json(url.includes('/token') ? { access_token: 'tok' } : url.endsWith(':batchRunReports') ? { reports: [totals, daily, platforms] } : { rows: [row(null, '2')] });
      });
      expect(await service.visitors()).toMatchObject({ status: 'ok', activeNow: 2, last30Days: 90 });
      expect(fetchMock.mock.calls[1]![0]).toBe('https://analyticsdata.googleapis.com/v1beta/properties/123:batchRunReports');
      expect(fetchMock.mock.calls[1]![1]!.headers).toMatchObject({ Authorization: 'Bearer tok' });
    });

    it('returns an error status instead of failing when Google refuses', async () => {
      fetchMock.mockResolvedValue(new Response('denied', { status: 403 }));
      expect(await service.visitors()).toEqual({ status: 'error' });
    });
  });
});
