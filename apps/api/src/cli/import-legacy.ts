/**
 * Legacy business import (Phase 7).
 *
 *   pnpm --filter @eco/api import:legacy --file <export.csv> --actor <admin email> [options]
 *   node dist/cli/import-legacy.js ...   (inside the API container)
 *
 * Safe by default: without --commit it only validates and prints a report (dry run).
 *
 * Options
 *   --file <path>          CSV export (Airtable "Download CSV" works as-is)              required
 *   --actor <email>        admin/super admin running the import (recorded as migratedBy)  required
 *   --mapping <path>       JSON mapping { targetField: "Legacy column" }; defaults to DEFAULT_MAPPING
 *   --source-system <s>    name of the legacy system, e.g. "legacy-airtable"              default legacy
 *   --source-table <s>     table/sheet name in the legacy system                         default businesses
 *   --permission <status>  permission status for rows without a Permission column:
 *                          OWNED | TRANSFERRED | LICENSED (others are refused)
 *   --license <text>       licence/agreement reference for rows without one
 *   --attribution <text>   attribution text stored on each business (shown on its page)
 *   --status <s>           SUBMITTED (default: goes to the moderation queue) or PUBLISHED
 *   --report <path>        also write the full report as JSON
 *   --demo                 mark imported businesses as demo data (for the fictional sample file)
 *   --commit               actually write to the database
 *
 * Every imported record gets a migration_records row (source, permission status, original author,
 * licence) and an audit log entry. Re-running is idempotent: records already in migration_records
 * for the same source system/table/id are skipped.
 */
import 'reflect-metadata';
import { readFileSync, writeFileSync } from 'fs';
import { Prisma, PrismaClient } from '@prisma/client';
import { slugify } from '../businesses/business.mapper';
import { DEFAULT_MAPPING, IMPORTABLE_PERMISSIONS, TARGET_FIELDS, mapRow, parseCsv, toRecords, type FieldMapping, type Lookups, type MappedBusiness, type PermissionStatusValue, type RowResult } from '../migration/legacy-import';

type Args = Record<string, string | true>;

function parseArgs(argv: string[]): Args {
  const out: Args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

function fail(msg: string): never {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

const str = (a: Args, k: string) => (typeof a[k] === 'string' ? (a[k] as string) : undefined);

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const file = str(args, 'file') ?? fail('--file is required');
  const actorEmail = str(args, 'actor') ?? fail('--actor <admin email> is required');
  const commit = args.commit === true;
  const sourceSystem = str(args, 'source-system') ?? 'legacy';
  const sourceTable = str(args, 'source-table') ?? 'businesses';
  const status = (str(args, 'status') ?? 'SUBMITTED').toUpperCase();
  if (status !== 'SUBMITTED' && status !== 'PUBLISHED') fail('--status must be SUBMITTED or PUBLISHED');
  const permission = str(args, 'permission')?.toUpperCase() as PermissionStatusValue | undefined;
  if (permission && !IMPORTABLE_PERMISSIONS.includes(permission)) fail(`--permission must be one of ${IMPORTABLE_PERMISSIONS.join(', ')}`);
  const attribution = str(args, 'attribution');
  if (attribution && attribution.length > 300) fail('--attribution must be at most 300 characters');

  let mapping: FieldMapping = DEFAULT_MAPPING;
  const mappingPath = str(args, 'mapping');
  if (mappingPath) {
    mapping = JSON.parse(readFileSync(mappingPath, 'utf8')) as FieldMapping;
    const unknown = Object.keys(mapping).filter((k) => !(TARGET_FIELDS as readonly string[]).includes(k));
    if (unknown.length) fail(`mapping has unknown target fields: ${unknown.join(', ')} (allowed: ${TARGET_FIELDS.join(', ')})`);
  }

  const prisma = new PrismaClient();
  try {
    const actor = await prisma.user.findFirst({
      where: { email: actorEmail.toLowerCase(), deletedAt: null, status: 'ACTIVE', roles: { some: { role: { key: { in: ['ADMIN', 'SUPER_ADMIN'] } } } } },
    });
    if (!actor) fail(`${actorEmail} is not an active ADMIN or SUPER_ADMIN`);

    const { records, missingColumns } = toRecords(parseCsv(readFileSync(file, 'utf8')), mapping);
    if (missingColumns.length) fail(`the CSV is missing mapped columns:\n  ${missingColumns.join('\n  ')}\nPass --mapping to map your column names.`);

    // Lookups for category / province / district names (slug, English or Khmer name).
    const [cats, provs, dists] = await Promise.all([prisma.category.findMany(), prisma.province.findMany(), prisma.district.findMany()]);
    const lookups: Lookups = { categories: new Map(), provinces: new Map(), districts: new Map() };
    for (const c of cats) for (const k of [c.slug, c.nameEn, c.nameKm]) lookups.categories.set(k.toLowerCase(), c.id);
    for (const p of provs) for (const k of [p.slug, p.nameEn, p.nameKm, p.code]) lookups.provinces.set(k.toLowerCase(), p.id);
    for (const d of dists) for (const k of [d.slug, d.nameEn, d.nameKm]) lookups.districts.set(`${d.provinceId}|${k.toLowerCase()}`, d.id);

    const results: RowResult[] = records.map(({ line, record }) => mapRow(record, mapping, lookups, line, { permissionStatus: permission, license: str(args, 'license') }));

    // Duplicate source ids inside the file
    const seen = new Map<string, number>();
    for (const r of results) {
      if (!r.ok) continue;
      const prev = seen.get(r.value.sourceId);
      if (prev) Object.assign(r, { ok: false, sourceId: r.value.sourceId, errors: [`duplicate source id (also on row ${prev})`] });
      else seen.set(r.value.sourceId, r.line);
    }

    const valid = results.filter((r): r is Extract<RowResult, { ok: true }> => r.ok);
    const already = new Set(
      (await prisma.migrationRecord.findMany({ where: { sourceSystem, sourceTable, sourceId: { in: valid.map((r) => r.value.sourceId) } }, select: { sourceId: true } })).map((m) => m.sourceId),
    );

    const report = {
      mode: commit ? 'commit' : 'dry-run',
      file,
      sourceSystem,
      sourceTable,
      status,
      rows: results.length,
      valid: valid.length,
      invalid: results.length - valid.length,
      skippedExisting: valid.filter((r) => already.has(r.value.sourceId)).length,
      imported: 0,
      errors: results.filter((r) => !r.ok).map((r) => ({ row: r.line, sourceId: r.ok ? undefined : r.sourceId, errors: r.ok ? [] : r.errors })),
      warnings: valid.filter((r) => r.warnings.length).map((r) => ({ row: r.line, sourceId: r.value.sourceId, warnings: r.warnings })),
      created: [] as { sourceId: string; businessId: string; slug: string }[],
    };

    if (commit) {
      for (const r of valid) {
        if (already.has(r.value.sourceId)) continue;
        const created = await importOne(prisma, r.value, { actorId: actor.id, sourceSystem, sourceTable, status, attribution, demo: args.demo === true });
        report.created.push({ sourceId: r.value.sourceId, ...created });
        report.imported++;
      }
    }

    printReport(report);
    const reportPath = str(args, 'report');
    if (reportPath) writeFileSync(reportPath, JSON.stringify(report, null, 2));
    if (!commit) console.log('\nDry run only: nothing was written. Re-run with --commit to import the valid rows.');
  } finally {
    await prisma.$disconnect();
  }
}

async function uniqueSlug(tx: Prisma.TransactionClient, base: string) {
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if (!(await tx.business.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

async function importOne(
  prisma: PrismaClient,
  b: MappedBusiness,
  o: { actorId: string; sourceSystem: string; sourceTable: string; status: 'SUBMITTED' | 'PUBLISHED'; attribution?: string; demo: boolean },
) {
  return prisma.$transaction(async (tx) => {
    const slug = await uniqueSlug(tx, slugify(b.nameEn));
    const now = new Date();
    const translations: Prisma.BusinessTranslationCreateWithoutBusinessInput[] = [{ locale: 'en', name: b.nameEn, description: b.descriptionEn, address: b.addressEn }];
    if (b.nameKm) translations.push({ locale: 'km', name: b.nameKm, description: b.descriptionKm, address: b.addressKm });
    const business = await tx.business.create({
      data: {
        slug,
        status: o.status,
        primaryCategoryId: b.primaryCategoryId,
        provinceId: b.provinceId,
        districtId: b.districtId,
        latitude: b.latitude,
        longitude: b.longitude,
        phone: b.phone,
        email: b.email,
        website: b.website,
        facebook: b.facebook,
        telegram: b.telegram,
        createdById: o.actorId,
        submittedAt: now,
        publishedAt: o.status === 'PUBLISHED' ? now : null,
        sourceSystem: o.sourceSystem,
        sourceId: b.sourceId,
        attributionText: o.attribution ?? (b.originalAuthor ? `Originally listed by ${b.originalAuthor}` : null),
        isDemo: o.demo,
        translations: { create: translations },
        categories: { create: b.categoryIds.map((categoryId) => ({ categoryId })) },
        openingHours: { create: b.openingHours },
      },
    });
    await tx.migrationRecord.create({
      data: {
        sourceSystem: o.sourceSystem,
        sourceTable: o.sourceTable,
        sourceId: b.sourceId,
        entityType: 'business',
        entityId: business.id,
        permissionStatus: b.permissionStatus,
        originalAuthor: b.originalAuthor,
        license: b.license,
        migratedById: o.actorId,
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: o.actorId,
        action: 'migration.import',
        entityType: 'business',
        entityId: business.id,
        after: { sourceSystem: o.sourceSystem, sourceTable: o.sourceTable, sourceId: b.sourceId, status: o.status, permissionStatus: b.permissionStatus },
        userAgent: 'cli/import-legacy',
      },
    });
    return { businessId: business.id, slug };
  });
}

function printReport(r: { mode: string; rows: number; valid: number; invalid: number; skippedExisting: number; imported: number; errors: { row: number; sourceId?: string; errors: string[] }[]; warnings: { row: number; sourceId: string; warnings: string[] }[] }) {
  console.log(`\nLegacy import (${r.mode})`);
  console.log(`  rows read           ${r.rows}`);
  console.log(`  valid               ${r.valid}`);
  console.log(`  invalid             ${r.invalid}`);
  console.log(`  already imported    ${r.skippedExisting}`);
  if (r.mode === 'commit') console.log(`  imported now        ${r.imported}`);
  if (r.errors.length) {
    console.log('\nRejected rows:');
    for (const e of r.errors) console.log(`  row ${e.row}${e.sourceId ? ` (${e.sourceId})` : ''}: ${e.errors.join('; ')}`);
  }
  if (r.warnings.length) {
    console.log('\nWarnings:');
    for (const w of r.warnings) console.log(`  row ${w.row} (${w.sourceId}): ${w.warnings.join('; ')}`);
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
