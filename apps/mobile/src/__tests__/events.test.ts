jest.mock('expo-calendar/legacy', () => ({ createEventInCalendarAsync: jest.fn() }));
import { dateLine, daysUntil, hasEnded, isMultiDay, timeLine, type EventItem } from '../lib/events';

const ev = (startsAt: string, endsAt: string | null = null): EventItem => ({
  id: '1', slug: 'x', titleEn: 'X', titleKm: null, descriptionEn: null, descriptionKm: null, startsAt, endsAt, location: null, url: null,
});

describe('event dates (Cambodia time)', () => {
  it('counts whole days in Cambodia, not in UTC', () => {
    // 21 Dec 00:30 in Phnom Penh is still 20 Dec in UTC.
    const e = ev('2026-12-20T17:30:00Z');
    expect(daysUntil(e, new Date('2026-12-13T05:00:00Z'))).toBe(8);
    expect(daysUntil(e, new Date('2026-12-20T18:00:00Z'))).toBe(0);
    expect(daysUntil(e, new Date('2026-12-21T18:00:00Z'))).toBeNull();
  });
  it('spots multi-day events and formats times in UTC+7', () => {
    expect(isMultiDay(ev('2027-01-04T02:00:00Z', '2027-01-05T10:00:00Z'))).toBe(true);
    expect(isMultiDay(ev('2026-12-21T00:00:00Z', '2026-12-21T02:00:00Z'))).toBe(false);
    expect(timeLine(ev('2026-12-21T00:00:00Z', '2026-12-21T02:00:00Z'), 'en')).toBe('07:00 – 09:00');
    expect(dateLine(ev('2026-12-21T00:00:00Z'), 'en')).toContain('21 December 2026');
  });
  it('treats an event as ended only after its end time', () => {
    const e = ev('2026-12-21T00:00:00Z', '2026-12-21T02:00:00Z');
    expect(hasEnded(e, Date.parse('2026-12-21T01:00:00Z'))).toBe(false);
    expect(hasEnded(e, Date.parse('2026-12-21T03:00:00Z'))).toBe(true);
  });
});
