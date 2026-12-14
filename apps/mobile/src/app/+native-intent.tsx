/**
 * Turns an incoming link into an app path before Expo Router reads it.
 *
 * In Expo Go (development) links look like exp://192.168.1.5:8081/--/calculators?calc=hotel-bottles. On a
 * cold start the router could not match that address against its own prefix (the host differs, e.g.
 * 10.0.2.2 on the Android emulator) and opened the home screen instead. Everything after "/--" is the
 * app path, so use that. Links with the app's scheme (ecobusiness://business/abc) are left unchanged:
 * the router already handles them.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  const i = path.indexOf('/--/');
  return i >= 0 ? path.slice(i + 3) : path;
}
