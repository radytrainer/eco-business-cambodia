import * as Location from 'expo-location';
import * as React from 'react';
import { Alert } from 'react-native';
import { useI18n } from './i18n';

/** "Near me" toggle: asks for permission, gets one position fix, or clears it again. */
export function useNearMe() {
  const { t } = useI18n();
  const [coords, setCoords] = React.useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = React.useState(false);
  const toggle = React.useCallback(async () => {
    if (coords) return setCoords(null);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return Alert.alert(t('locationDenied'));
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ lat: loc.coords.latitude, lng: loc.coords.longitude });
    } catch {
      Alert.alert(t('locationUnavailable')); // location off, or no fix yet (emulators, indoors)
    } finally {
      setLocating(false);
    }
  }, [coords, t]);
  return { coords, locating, toggle };
}
