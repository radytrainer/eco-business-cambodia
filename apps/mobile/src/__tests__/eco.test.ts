import { isOpenNow, weekRows } from '@/lib/eco';

// 2026-12-14 is a Monday. Cambodia is UTC+7, so 03:00 UTC = 10:00 in Phnom Penh.
const at = (iso: string) => Date.parse(iso);
const h = (dayOfWeek: number, opensAt: string | null, closesAt: string | null, isClosed = false) => ({ dayOfWeek, opensAt, closesAt, isClosed });

describe('opening hours', () => {
  it('is open inside today\'s hours in Cambodia time, closed outside them', () => {
    const hours = [h(1, '08:00', '17:00')];
    expect(isOpenNow(hours, at('2026-12-14T03:00:00Z'))).toBe(true); // Mon 10:00
    expect(isOpenNow(hours, at('2026-12-14T11:00:00Z'))).toBe(false); // Mon 18:00
  });

  it('handles hours that run past midnight', () => {
    const hours = [h(1, '18:00', '02:00')];
    expect(isOpenNow(hours, at('2026-12-14T14:00:00Z'))).toBe(true); // Mon 21:00
    expect(isOpenNow(hours, at('2026-12-14T18:30:00Z'))).toBe(true); // Tue 01:30, still open from Monday
  });

  it('returns null when there are no hours for today', () => {
    expect(isOpenNow([], at('2026-12-14T03:00:00Z'))).toBeNull();
    expect(isOpenNow([h(3, '08:00', '17:00')], at('2026-12-14T03:00:00Z'))).toBeNull();
  });

  it('lists the week Monday first, joining split shifts and marking 24h', () => {
    const rows = weekRows([h(1, '08:00', '12:00'), h(1, '14:00', '18:00'), h(2, '00:00', '24:00'), h(3, null, null, true)]);
    expect(rows.map((r) => r.day)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(rows[0]!.text).toBe('08:00–12:00, 14:00–18:00');
    expect(rows[1]!.text).toBe('24h');
    expect(rows[2]!.text).toBeNull();
  });
});
