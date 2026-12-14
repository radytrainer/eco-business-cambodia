import { redirectSystemPath } from '../app/+native-intent';

describe('incoming links', () => {
  it('reduces Expo Go links to the app path, whatever the host', () => {
    expect(redirectSystemPath({ path: 'exp://10.0.2.2:8081/--/search?group=food-drink', initial: true })).toBe('/search?group=food-drink');
    expect(redirectSystemPath({ path: 'exp://192.168.1.5:8081/--/calculators?calc=hotel-bottles', initial: false })).toBe('/calculators?calc=hotel-bottles');
    expect(redirectSystemPath({ path: 'exp://u.expo.dev/abc/--/business/babel', initial: true })).toBe('/business/babel');
  });
  it('leaves app-scheme links and plain paths alone', () => {
    expect(redirectSystemPath({ path: 'ecobusiness://business/babel', initial: true })).toBe('ecobusiness://business/babel');
    expect(redirectSystemPath({ path: '/tips', initial: false })).toBe('/tips');
  });
});
