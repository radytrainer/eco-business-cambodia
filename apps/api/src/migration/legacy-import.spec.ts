import { DEFAULT_MAPPING, mapRow, parseCsv, parseHours, toRecords, type Lookups } from './legacy-import';

const lookups: Lookups = {
  categories: new Map([
    ['recyclers', 'cat-rec'],
    ['repair shops', 'cat-rep'],
    ['repair-shops', 'cat-rep'],
  ]),
  provinces: new Map([['phnom penh', 'prov-pp']]),
  districts: new Map([['prov-pp|doun penh', 'dist-dp']]),
};

const base = {
  'Record ID': 'r1',
  'Business Name': 'Test Recycler',
  Category: 'Recyclers',
  Province: 'Phnom Penh',
  Latitude: '11.57',
  Longitude: '104.92',
  Permission: 'OWNED',
};

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, embedded commas/newlines, CRLF and BOM', () => {
    const rows = parseCsv('﻿a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n\r\n1,,3');
    expect(rows).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'say "hi"', 'line1\nline2'],
      ['1', '', '3'],
    ]);
  });

  it('rejects an unterminated quote', () => {
    expect(() => parseCsv('a,"b')).toThrow(/quoted/);
  });
});

describe('parseHours', () => {
  it('parses day ranges, single days and closed days', () => {
    const h = parseHours('Mon-Fri 8:00-17:30; Sat 08:00-12:00; Sun closed')!;
    expect(h).toHaveLength(7);
    expect(h[0]).toEqual({ dayOfWeek: 0, opensAt: null, closesAt: null, isClosed: true });
    expect(h[1]).toEqual({ dayOfWeek: 1, opensAt: '08:00', closesAt: '17:30', isClosed: false });
    expect(h[6].closesAt).toBe('12:00');
  });

  it('wraps ranges across Sunday and returns null for free text', () => {
    expect(parseHours('Fri-Mon 10:00-14:00')!.map((d) => d.dayOfWeek)).toEqual([0, 1, 5, 6]);
    expect(parseHours('weekdays, mornings')).toBeNull();
  });
});

describe('mapRow', () => {
  it('maps a valid row and resolves names case-insensitively', () => {
    const r = mapRow({ ...base, District: 'DOUN PENH', Website: 'example.com', Email: 'A@Example.COM' }, DEFAULT_MAPPING, lookups, 2);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toMatchObject({ primaryCategoryId: 'cat-rec', provinceId: 'prov-pp', districtId: 'dist-dp', website: 'https://example.com', email: 'a@example.com', latitude: 11.57 });
  });

  it('refuses records whose rights are not cleared', () => {
    const r = mapRow({ ...base, Permission: 'PERMISSION_NEEDED' }, DEFAULT_MAPPING, lookups, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join()).toMatch(/OWNED, TRANSFERRED or LICENSED/);
    // a missing column falls back to UNKNOWN, which is also refused
    expect(mapRow({ ...base, Permission: '' }, DEFAULT_MAPPING, lookups, 3).ok).toBe(false);
    // ...unless the operator vouches for the whole file with --permission
    expect(mapRow({ ...base, Permission: '' }, DEFAULT_MAPPING, lookups, 3, { permissionStatus: 'LICENSED' }).ok).toBe(true);
  });

  it('reports every problem on an invalid row', () => {
    const r = mapRow({ ...base, Category: 'Nope', Latitude: '13.75', Longitude: '100.50', Email: 'bad' }, DEFAULT_MAPPING, lookups, 4);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toEqual(expect.arrayContaining(['unknown category "Nope"', 'longitude outside Cambodia', 'invalid email']));
  });

  it('downgrades unknown district, extra category and unparseable hours to warnings', () => {
    const r = mapRow({ ...base, District: 'Nowhere', 'Other Categories': 'repair-shops, Unknown', 'Opening Hours': 'sometimes' }, DEFAULT_MAPPING, lookups, 5);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.categoryIds).toEqual(['cat-rec', 'cat-rep']);
    expect(r.value.districtId).toBeUndefined();
    expect(r.warnings).toHaveLength(3);
  });
});

describe('toRecords', () => {
  it('reports mapped columns missing from the header', () => {
    const { missingColumns, records } = toRecords([['Record ID', 'Business Name'], ['r1', 'X']], DEFAULT_MAPPING);
    expect(missingColumns.length).toBe(4);
    expect(records[0]).toEqual({ line: 2, record: { 'Record ID': 'r1', 'Business Name': 'X' } });
  });
});
