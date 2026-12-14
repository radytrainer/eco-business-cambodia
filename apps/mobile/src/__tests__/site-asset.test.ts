jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => undefined), deleteItemAsync: jest.fn(async () => undefined) }));

describe('siteAsset', () => {
  const load = (site: string, apiUrl: string) => {
    jest.resetModules();
    process.env.EXPO_PUBLIC_SITE_URL = site;
    process.env.EXPO_PUBLIC_API_URL = apiUrl;
    return require('@/lib/api') as typeof import('@/lib/api');
  };

  it('turns a website path into a full URL', () => {
    const { siteAsset } = load('https://eco-business-cambodia.com', 'https://api.eco-business-cambodia.com/api/v1');
    expect(siteAsset('/attribution/logo.png')).toBe('https://eco-business-cambodia.com/attribution/logo.png');
    expect(siteAsset(null)).toBeUndefined();
  });

  it('swaps a local "localhost" site for the host the phone can reach, keeping the site port', () => {
    const { siteAsset } = load('http://localhost:3000', 'http://10.0.2.2:4000/api/v1');
    expect(siteAsset('/attribution/logo.png')).toBe('http://10.0.2.2:3000/attribution/logo.png');
  });
});
