import { checkRow, type MigratedRow } from './verify-migration';

const good: MigratedRow = {
  id: 'm1', sourceSystem: 'legacy', sourceId: 'r1', entityType: 'business', entityId: 'b1',
  permissionStatus: 'TRANSFERRED', license: 'Agreement 2026', originalAuthor: 'Volunteer', migratedById: 'u1',
  business: { deletedAt: null, status: 'SUBMITTED', latitude: 11.5, longitude: 104.9, sourceSystem: 'legacy', sourceId: 'r1', attributionText: null, hasEnglishName: true, categoryActive: true },
};
const codes = (r: MigratedRow) => checkRow(r).map((i) => `${i.severity}:${i.code}`);

describe('checkRow', () => {
  it('passes a clean record', () => {
    expect(codes(good)).toEqual([]);
  });

  it('flags rights, provenance and location problems as errors', () => {
    const bad: MigratedRow = {
      ...good,
      permissionStatus: 'PERMISSION_NEEDED',
      business: { ...good.business!, sourceId: 'other', latitude: 13.75, longitude: 100.5, hasEnglishName: false },
    };
    expect(codes(bad)).toEqual(expect.arrayContaining(['error:RIGHTS_NOT_CLEARED', 'error:PROVENANCE_MISMATCH', 'error:OUTSIDE_CAMBODIA', 'error:NO_ENGLISH_NAME']));
  });

  it('accepts a record merged into the listing of the same place, but not across source systems', () => {
    const merged: MigratedRow = { ...good, notes: 'Merged into the listing from another old table', business: { ...good.business!, sourceId: 'r0' } };
    expect(codes(merged)).toEqual([]);
    expect(codes({ ...merged, business: { ...merged.business!, sourceSystem: 'other' } })).toEqual(['error:PROVENANCE_MISMATCH']);
  });

  it('reports a missing entity and stops there', () => {
    expect(codes({ ...good, business: null })).toEqual(['error:ENTITY_MISSING']);
  });

  it('warns about missing licence, attribution, deleted or rejected listings', () => {
    const r: MigratedRow = { ...good, license: null, originalAuthor: null, migratedById: null, business: { ...good.business!, deletedAt: new Date(), status: 'REJECTED', categoryActive: false } };
    expect(codes(r)).toEqual(expect.arrayContaining(['warning:NO_LICENCE_REFERENCE', 'warning:NO_MIGRATED_BY', 'warning:ENTITY_DELETED', 'warning:REJECTED_IN_REVIEW', 'warning:CATEGORY_INACTIVE', 'warning:NO_ATTRIBUTION']));
    expect(checkRow(r).every((i) => i.severity === 'warning')).toBe(true);
  });
});
