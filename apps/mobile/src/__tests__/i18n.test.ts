jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => undefined) }));
import { dictionaries } from '@/lib/i18n';

describe('mobile translations', () => {
  it('Khmer has every English key, and no string is empty', () => {
    const en = Object.keys(dictionaries.en).sort();
    expect(Object.keys(dictionaries.km).sort()).toEqual(en);
    for (const [loc, dict] of Object.entries(dictionaries)) {
      for (const [k, v] of Object.entries(dict)) expect({ loc, k, empty: !String(v).trim() }).toEqual({ loc, k, empty: false });
    }
  });

  it('keeps the original owner attribution in both languages', () => {
    expect(dictionaries.en.copyright).toMatch(/Only One Planet Cambodia/);
    expect(dictionaries.km.copyright).toMatch(/Only One Planet Cambodia/);
  });
});
