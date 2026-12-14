import type { MaterialCommunityIcons } from '@expo/vector-icons';
import type { EcoActionGroup, OpeningHourDto } from '@eco/shared-types';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

/** Icon and colour for each eco-action area, so an area is recognisable at a glance. */
export const ECO_GROUP_META: Record<EcoActionGroup, { icon: IconName; color: string }> = {
  ENERGY: { icon: 'lightning-bolt', color: '#c27803' },
  WATER: { icon: 'water', color: '#1f7fbf' },
  PLASTIC: { icon: 'bottle-soda-classic-outline', color: '#0f766e' },
  TAKEAWAY: { icon: 'food-takeout-box-outline', color: '#c2410c' },
  DINING: { icon: 'silverware-fork-knife', color: '#a0522d' },
  ROOMS: { icon: 'bed', color: '#7a5c99' },
  PRODUCTS: { icon: 'package-variant', color: '#8a6d3b' },
  WASTE: { icon: 'recycle', color: '#2f7d4f' },
  COMMUNITY: { icon: 'account-group', color: '#4a6fa5' },
};

const DAY_MS = 86_400_000;
const toMin = (hhmm: string | null) => {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** Day of week (0 = Sunday) and minutes since midnight in Cambodia (UTC+7, no daylight saving). */
export function cambodiaNow(now = Date.now()) {
  const d = new Date(now + 7 * 3_600_000);
  return { day: d.getUTCDay(), minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), yesterday: new Date(now + 7 * 3_600_000 - DAY_MS).getUTCDay() };
}

/**
 * true / false when the hours say so, null when the business has no hours for today.
 * Handles closing after midnight (e.g. 18:00–02:00) and "24:00".
 */
export function isOpenNow(hours: OpeningHourDto[], now = Date.now()): boolean | null {
  if (!hours.length) return null;
  const { day, minutes, yesterday } = cambodiaNow(now);
  const today = hours.filter((h) => h.dayOfWeek === day);
  for (const h of hours.filter((x) => x.dayOfWeek === yesterday && !x.isClosed)) {
    const o = toMin(h.opensAt), c = toMin(h.closesAt);
    if (o != null && c != null && c < o && minutes < c) return true; // still open from last night
  }
  if (!today.length) return null;
  return today.some((h) => {
    if (h.isClosed) return false;
    const o = toMin(h.opensAt), c = toMin(h.closesAt);
    if (o == null || c == null) return false;
    return c <= o ? minutes >= o : minutes >= o && minutes < c;
  });
}

/** Days in Monday-first order, each with its time ranges as text ("08:00–17:00, 18:00–22:00"), or null when closed. */
export function weekRows(hours: OpeningHourDto[]) {
  return [1, 2, 3, 4, 5, 6, 0].map((day) => {
    const list = hours.filter((h) => h.dayOfWeek === day && !h.isClosed && h.opensAt && h.closesAt);
    return { day, text: list.length ? list.map((h) => (h.opensAt === '00:00' && (h.closesAt === '24:00' || h.closesAt === '23:59') ? '24h' : `${h.opensAt}–${h.closesAt}`)).join(', ') : null };
  });
}
