/**
 * Post-import validation of migrated data (Phase 7: "Validate migrated data").
 * Checks every migration_records row against the record it created and reports problems.
 * Used by the admin API (/admin/migration-records/verify) and the CLI (src/cli/verify-migration.ts).
 */
import type { PrismaClient } from '@prisma/client';
import { IMPORTABLE_PERMISSIONS, type PermissionStatusValue } from './legacy-import';

export type IssueSeverity = 'error' | 'warning';
export interface MigrationIssue {
  migrationRecordId: string;
  sourceSystem: string;
  sourceId: string;
  entityId: string | null;
  severity: IssueSeverity;
  code: string;
  message: string;
}

export interface VerifyReport {
  checked: number;
  errors: number;
  warnings: number;
  bySource: { sourceSystem: string; records: number; permission: Partial<Record<PermissionStatusValue, number>> }[];
  issues: MigrationIssue[];
}

/** Minimal shape of the joined row the checks need (kept separate so the rules are unit-testable). */
export interface MigratedRow {
  id: string;
  sourceSystem: string;
  sourceId: string;
  entityType: string;
  entityId: string | null;
  permissionStatus: PermissionStatusValue;
  license: string | null;
  originalAuthor: string | null;
  migratedById: string | null;
  /** Set by the importer; "Merged into …" marks a record that was deliberately folded into another record's listing. */
  notes?: string | null;
  business: {
    deletedAt: Date | null;
    status: string;
    latitude: number;
    longitude: number;
    sourceSystem: string | null;
    sourceId: string | null;
    attributionText: string | null;
    hasEnglishName: boolean;
    categoryActive: boolean;
  } | null;
}

export function checkRow(r: MigratedRow): Omit<MigrationIssue, 'migrationRecordId' | 'sourceSystem' | 'sourceId' | 'entityId'>[] {
  const out: { severity: IssueSeverity; code: string; message: string }[] = [];
  const err = (code: string, message: string) => out.push({ severity: 'error', code, message });
  const warn = (code: string, message: string) => out.push({ severity: 'warning', code, message });

  if (!IMPORTABLE_PERMISSIONS.includes(r.permissionStatus)) err('RIGHTS_NOT_CLEARED', `permission status is ${r.permissionStatus}`);
  if ((r.permissionStatus === 'LICENSED' || r.permissionStatus === 'TRANSFERRED') && !r.license) warn('NO_LICENCE_REFERENCE', 'no licence or agreement reference recorded');
  if (!r.migratedById) warn('NO_MIGRATED_BY', 'the admin who ran the import is not recorded');
  if (r.entityType !== 'business') return out;
  if (!r.entityId || !r.business) {
    err('ENTITY_MISSING', 'the migrated business no longer exists');
    return out;
  }
  const b = r.business;
  if (b.deletedAt) warn('ENTITY_DELETED', 'the migrated business has been deleted');
  // A record merged into the listing of the same place (listed in two old tables) points to a listing created from another record.
  const merged = /^merged into/i.test(r.notes ?? '');
  if (!merged && (b.sourceSystem !== r.sourceSystem || b.sourceId !== r.sourceId)) err('PROVENANCE_MISMATCH', 'business source fields do not match its migration record');
  if (merged && b.sourceSystem !== r.sourceSystem) err('PROVENANCE_MISMATCH', 'merged into a listing from another source system');
  if (!b.hasEnglishName) err('NO_ENGLISH_NAME', 'business has no English name');
  if (!(b.latitude >= 9.5 && b.latitude <= 14.8 && b.longitude >= 102.3 && b.longitude <= 107.7)) err('OUTSIDE_CAMBODIA', 'coordinates are outside Cambodia');
  if (!b.categoryActive) warn('CATEGORY_INACTIVE', 'primary category has been deactivated');
  if (!b.attributionText && !r.originalAuthor) warn('NO_ATTRIBUTION', 'no attribution text or original author recorded');
  if (b.status === 'REJECTED') warn('REJECTED_IN_REVIEW', 'moderators rejected this imported listing');
  return out;
}

export async function verifyMigration(prisma: PrismaClient, sourceSystem?: string): Promise<VerifyReport> {
  const records = await prisma.migrationRecord.findMany({ where: sourceSystem ? { sourceSystem } : {}, orderBy: { migratedAt: 'asc' } });
  const ids = records.filter((r) => r.entityType === 'business' && r.entityId).map((r) => r.entityId!);
  const businesses = await prisma.business.findMany({
    where: { id: { in: ids } },
    select: {
      id: true, deletedAt: true, status: true, latitude: true, longitude: true, sourceSystem: true, sourceId: true, attributionText: true,
      translations: { where: { locale: 'en' }, select: { name: true } },
      primaryCategory: { select: { isActive: true } },
    },
  });
  const byId = new Map(businesses.map((b) => [b.id, b]));

  const issues: MigrationIssue[] = [];
  const sources = new Map<string, VerifyReport['bySource'][number]>();
  for (const r of records) {
    const s = sources.get(r.sourceSystem) ?? { sourceSystem: r.sourceSystem, records: 0, permission: {} };
    s.records++;
    s.permission[r.permissionStatus] = (s.permission[r.permissionStatus] ?? 0) + 1;
    sources.set(r.sourceSystem, s);

    const b = r.entityId ? byId.get(r.entityId) : undefined;
    const row: MigratedRow = {
      ...r,
      business: b
        ? {
            deletedAt: b.deletedAt,
            status: b.status,
            latitude: Number(b.latitude),
            longitude: Number(b.longitude),
            sourceSystem: b.sourceSystem,
            sourceId: b.sourceId,
            attributionText: b.attributionText,
            hasEnglishName: b.translations.some((t) => t.name.trim().length > 0),
            categoryActive: b.primaryCategory.isActive,
          }
        : null,
    };
    for (const i of checkRow(row)) issues.push({ migrationRecordId: r.id, sourceSystem: r.sourceSystem, sourceId: r.sourceId, entityId: r.entityId, ...i });
  }
  return {
    checked: records.length,
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
    bySource: [...sources.values()],
    issues,
  };
}
