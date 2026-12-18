// jest.mock calls below are hoisted above these imports by Jest.
import { renderHook } from '@testing-library/react-native';
import { Platform, TurboModuleRegistry } from 'react-native';
import { connect, screenName, useScreenTracking } from '@/lib/analytics';

const mockRoute = { pathname: '/', segments: ['(tabs)'] as string[] };
jest.mock('expo-router', () => ({ usePathname: () => mockRoute.pathname, useSegments: () => mockRoute.segments }));
const mockApps = jest.fn(() => [{}]);
jest.mock('@react-native-firebase/app', () => ({ getApps: () => mockApps() }));
const mockLog = jest.fn(async (_a: unknown, _p: unknown) => undefined);
const mockEnable = jest.fn(async (_a: unknown, _on: boolean) => undefined);
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: () => 'ga',
  logScreenView: (a: unknown, p: unknown) => mockLog(a, p),
  setAnalyticsCollectionEnabled: (a: unknown, on: boolean) => mockEnable(a, on),
}));

const g = globalThis as unknown as { __DEV__: boolean };
let hasNative = true;

beforeEach(() => {
  jest.clearAllMocks();
  mockApps.mockReturnValue([{}]);
  hasNative = true;
  g.__DEV__ = false;
  jest.replaceProperty(Platform, 'OS', 'android');
  const real = TurboModuleRegistry.get.bind(TurboModuleRegistry);
  jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(((name: string) => (name === 'NativeRNFBTurboApp' ? (hasNative ? {} : null) : real(name))) as never);
});
afterEach(() => {
  jest.restoreAllMocks();
  g.__DEV__ = true;
});

it('names screens by type, without the item that was opened', () => {
  expect(screenName(['(tabs)'])).toBe('/');
  expect(screenName(['(tabs)', 'map'])).toBe('/map');
  expect(screenName(['business', '[slug]'])).toBe('/business/[slug]');
});

describe('connect', () => {
  it('stays off in Expo Go, on iOS, and in a build without Firebase settings', () => {
    hasNative = false;
    expect(connect()).toBeNull();
    hasNative = true;
    mockApps.mockReturnValue([]);
    expect(connect()).toBeNull();
    mockApps.mockReturnValue([{}]);
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect(connect()).toBeNull();
    expect(mockEnable).not.toHaveBeenCalled();
  });

  it('switches collection off in development builds', () => {
    g.__DEV__ = true;
    expect(connect()).toBeNull();
    expect(mockEnable).toHaveBeenCalledWith('ga', false);
  });
});

it('logs one view per visited page, also for a second business, and never the business itself', async () => {
  Object.assign(mockRoute, { pathname: '/', segments: ['(tabs)'] });
  const { rerender } = await renderHook(() => useScreenTracking());
  await rerender(undefined); // same page again: no new view
  Object.assign(mockRoute, { pathname: '/business/green-cafe', segments: ['business', '[slug]'] });
  await rerender(undefined);
  mockRoute.pathname = '/business/repair-shop';
  await rerender(undefined);
  expect(mockEnable).toHaveBeenCalledWith('ga', true);
  expect(mockLog.mock.calls.map(([, p]) => (p as { screen_name: string }).screen_name)).toEqual(['/', '/business/[slug]', '/business/[slug]']);
  expect(JSON.stringify(mockLog.mock.calls)).not.toContain('green-cafe');
});
