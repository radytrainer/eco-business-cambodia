/**
 * Repairs listings the old-site import merged by mistake (found by verify:migration on 2026-12-14).
 *
 * The importer treated two records as the same place when their names matched after dropping text in
 * brackets and every non-Latin letter. So:
 *   - 9 PTT branches ("PTT Gas Station (Maeda)", "(Prey Kei)"…) became one "PTT Gas Station (C7 Hanoi)",
 *     and their old-map battery points one "PTT Gas Station (Chbar Ampov) – battery drop-off";
 *   - "PTT Petrol Station (Angten Toulkork)" was merged into "PTT Petrol Station";
 *   - the two Tela stations with Khmer-only names were merged with each other;
 *   - Friends n' Stuff in Siem Reap was merged into the Phnom Penh shop.
 * And 4 battery points from the old map were separate listings next to the business they belong to
 * ("Bong Bonlai – battery drop-off" beside "Bong Bonlai").
 *
 * It works from the database alone (no old-site snapshot needed), so it can run on the server.
 * Dry run unless --commit. Safe to run again: finished steps are skipped. Every change is audited.
 *
 *   pnpm --filter @eco/api repair:merged-listings [--commit]
 *   node dist/cli/repair-merged-listings.js [--commit]          (inside the api container)
 */
import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { slugify } from '../businesses/business.mapper';
import { PROVINCE_CENTRE, SOURCE_SYSTEM, nameKey, nearestDistrict } from './import-old-site';

const prisma = new PrismaClient();
const commit = process.argv.includes('--commit');
type Tx = Prisma.TransactionClient;

/** PTT branches with no listing of their own; position = their pin on the old Google map. */
const NEW_BRANCHES = [
  { rec: 'recJaDoz0SAUwc5Yx', battery: 'map-battery-ptt-gas-station-maeda', en: 'PTT Gas Station (Maeda)', lat: 11.5528944, lng: 104.8850262 },
  { rec: 'recUQ6tPwRaN97Rlu', battery: 'map-battery-ptt-gas-station-mong-reththy', en: 'PTT Gas Station (Mong Reththy)', lat: 11.5904884, lng: 104.8813549 },
  { rec: 'recI90M9Huu0gvAUn', battery: 'map-battery-ptt-gas-station-phsar-touch', en: 'PTT Gas Station (Phsar Touch)', lat: 11.591142, lng: 104.9186141 },
  { rec: 'recjmFPwcnqIQHOGr', battery: 'map-battery-ptt-gas-station-prey-kei', en: 'PTT Gas Station (Prey Kei)', lat: 11.487583, lng: 104.816505 },
  { rec: 'recSyB2br87ij0hui', battery: 'map-battery-ptt-gas-station-veng-srieng', en: 'PTT Gas Station (Veng Srieng)', lat: 11.5316387, lng: 104.861288 },
  { rec: 'rec8OAHm9VX4h6MD9', battery: 'map-battery-ptt-gas-station', en: 'PTT Gas Station (Prek Pnov)', km: 'PTT Gas Station (ព្រែកព្នៅ)', lat: 11.6796572, lng: 104.8504923 },
];
const PTT_TEMPLATE = 'recUkre9kTDHQcFdm'; // PTT Gas Station (C7 Hanoi): category, photo, description and attribution are copied

/** Stations whose old-map battery point is already a listing at the right place: link the record to it and name it after the station. */
const EXISTING_STATIONS = [
  { rec: 'recQKoppUpck1rB6P', listing: 'map-battery-ptt-gas-station-chbar-ampov', en: 'PTT Gas Station (Chbar Ampov)' },
  { rec: 'rec2cVuimWwV0u9Vk', listing: 'map-battery-ptt-petrol-station-angten-toulkork', en: 'PTT Petrol Station (Angten Toulkork)' },
  { rec: 'recoNpcuOhr0fqFe0', listing: 'map-battery-business', en: 'Tela Station (Toul Kork)', km: 'ស្ថានីយ៍ប្រេង តេលាទួលគោក', slug: 'tela-station-toul-kork' },
];
/** Khmer-only name kept the generic slug "business": give it an English name and a readable slug. */
const RENAME = [{ rec: 'rec2BNdwE3YwGnTXE', en: 'Tela Station (Olympic)', km: 'ស្ថានីយតេលា អូឡាំពិក', slug: 'tela-station-olympic', onlyIfSlug: 'business' }];
/** A second branch in another province: its own listing, waiting for an exact pin. */
const OTHER_PROVINCE = [{ rec: 'recBNuctGrpfA0r2V', template: 'rec3F8PnqRfPTQ0cW', province: 'siem-reap', slug: 'friends-n-stuff-friends-international-siem-reap' }];

const BATTERY = ' – battery drop-off';
const log: string[] = [];
const say = (s: string) => { log.push(s); console.log(`${commit ? '' : '[dry run] '}${s}`); };

async function recordOf(tx: Tx, sourceId: string) {
  return tx.migrationRecord.findFirst({ where: { sourceSystem: SOURCE_SYSTEM, sourceId } });
}
async function listingOf(tx: Tx, sourceId: string) {
  const r = await recordOf(tx, sourceId);
  if (!r?.entityId) return null;
  return tx.business.findUnique({ where: { id: r.entityId }, include: { translations: true, categories: true, ecoActions: true } });
}
async function audit(tx: Tx, entityId: string, action: string, after: Prisma.InputJsonValue) {
  await tx.auditLog.create({ data: { action, entityType: 'business', entityId, after, userAgent: 'cli/repair-merged-listings' } });
}
async function relink(tx: Tx, sourceId: string, entityId: string, notes: string) {
  const r = await recordOf(tx, sourceId);
  if (!r || r.entityId === entityId) return;
  await tx.migrationRecord.update({ where: { id: r.id }, data: { entityId, notes } });
}
async function freeSlug(tx: Tx, base: string) {
  for (let i = 0; i < 50; i++) {
    const s = i ? `${base}-${i + 1}` : base;
    if (!(await tx.business.findUnique({ where: { slug: s }, select: { id: true } }))) return s;
  }
  throw new Error(`no free slug for ${base}`);
}
async function setNames(tx: Tx, businessId: string, en: string, km?: string) {
  await tx.businessTranslation.updateMany({ where: { businessId, locale: 'en' }, data: { name: en } });
  if (km) {
    const t = await tx.businessTranslation.findFirst({ where: { businessId, locale: 'km' } });
    if (t) await tx.businessTranslation.update({ where: { id: t.id }, data: { name: km } });
    else await tx.businessTranslation.create({ data: { businessId, locale: 'km', name: km } });
  }
}

/** New listing copied from `tpl` (the listing the record was wrongly merged into). */
async function createCopy(tx: Tx, tpl: NonNullable<Awaited<ReturnType<typeof listingOf>>>, o: {
  sourceId: string; en: string; km?: string; slug: string; lat: number; lng: number; provinceId: string; districtId?: string; approximate: boolean;
}) {
  const en = tpl.translations.find((t) => t.locale === 'en');
  const km = tpl.translations.find((t) => t.locale === 'km');
  const translations: Prisma.BusinessTranslationCreateWithoutBusinessInput[] = [{ locale: 'en', name: o.en, description: en?.description }];
  if (o.km || km) translations.push({ locale: 'km', name: o.km ?? o.en, description: km?.description });
  const status = o.approximate ? 'SUBMITTED' : tpl.status;
  return tx.business.create({
    data: {
      slug: o.slug, status, primaryCategoryId: tpl.primaryCategoryId, provinceId: o.provinceId, districtId: o.districtId,
      latitude: o.lat, longitude: o.lng, facebook: tpl.facebook, website: tpl.website,
      logoMediaId: tpl.logoMediaId, coverMediaId: tpl.coverMediaId, createdById: tpl.createdById,
      submittedAt: tpl.submittedAt, publishedAt: status === 'PUBLISHED' ? tpl.publishedAt : null,
      sourceSystem: SOURCE_SYSTEM, sourceId: o.sourceId, attributionText: tpl.attributionText,
      translations: { create: translations },
      categories: { create: tpl.categories.map((c) => ({ categoryId: c.categoryId })) },
      ecoActions: tpl.ecoActions.length ? { create: tpl.ecoActions.map((e) => ({ ecoActionId: e.ecoActionId })) } : undefined,
    },
  });
}

async function main() {
  await prisma.$transaction(async (tx) => {
    const provinces = await tx.province.findMany({ include: { districts: { select: { id: true, slug: true } } } });

    // 1. PTT branches that lost their listing.
    const ptt = await listingOf(tx, PTT_TEMPLATE);
    for (const b of NEW_BRANCHES) {
      const current = await listingOf(tx, b.rec);
      if (!ptt || !current) { say(`skip ${b.en}: record not found`); continue; }
      if (current.sourceId === b.rec) continue; // already repaired
      const province = provinces.find((p) => p.id === ptt.provinceId)!;
      const slug = await freeSlug(tx, slugify(b.en));
      say(`create "${b.en}" (${slug}) at ${b.lat}, ${b.lng}; link ${b.rec} and ${b.battery}`);
      if (!commit) continue;
      const biz = await createCopy(tx, ptt, { sourceId: b.rec, en: b.en, km: b.km, slug, lat: b.lat, lng: b.lng, provinceId: province.id, districtId: nearestDistrict(province, b.lat, b.lng), approximate: false });
      await relink(tx, b.rec, biz.id, 'Own listing restored on 2026-12-14 (had been merged into another branch). Location from the old Google map.');
      await relink(tx, b.battery, biz.id, 'Merged into the listing for the same station (old map battery point).');
      await audit(tx, biz.id, 'migration.repair', { created: b.en, sourceIds: [b.rec, b.battery] });
    }

    // 2. Stations already listed through their battery point.
    for (const s of EXISTING_STATIONS) {
      const target = await listingOf(tx, s.listing);
      const rec = await recordOf(tx, s.rec);
      if (!target || !rec) { say(`skip ${s.en}: record not found`); continue; }
      const enName = target.translations.find((t) => t.locale === 'en')?.name;
      if (rec.entityId === target.id && enName === s.en) continue;
      say(`rename "${enName}" to "${s.en}"${s.slug ? ` (${s.slug})` : ''}; link ${s.rec}`);
      if (!commit) continue;
      await setNames(tx, target.id, s.en, s.km);
      if (s.slug && target.slug !== s.slug) await tx.business.update({ where: { id: target.id }, data: { slug: await freeSlug(tx, s.slug) } });
      await relink(tx, s.rec, target.id, 'Merged into the listing for the same station (old map battery point).');
      await audit(tx, target.id, 'migration.repair', { renamed: s.en, linked: s.rec });
    }

    // 3. Khmer-only name with the generic slug.
    for (const r of RENAME) {
      const b = await listingOf(tx, r.rec);
      if (!b || b.slug !== r.onlyIfSlug) continue;
      say(`rename "${b.translations.find((t) => t.locale === 'en')?.name}" to "${r.en}" (${r.slug})`);
      if (!commit) continue;
      await setNames(tx, b.id, r.en, r.km);
      await tx.business.update({ where: { id: b.id }, data: { slug: await freeSlug(tx, r.slug) } });
      await audit(tx, b.id, 'migration.repair', { renamed: r.en });
    }

    // 4. Branch in another province.
    for (const o of OTHER_PROVINCE) {
      const tpl = await listingOf(tx, o.template);
      const current = await listingOf(tx, o.rec);
      if (!tpl || !current) { say(`skip ${o.rec}: record not found`); continue; }
      if (current.sourceId === o.rec) continue;
      const province = provinces.find((p) => p.slug === o.province)!;
      const [lat, lng] = PROVINCE_CENTRE[o.province];
      const en = tpl.translations.find((t) => t.locale === 'en')!.name;
      const slug = await freeSlug(tx, o.slug);
      say(`create "${en}" in ${province.nameEn} (${slug}), waiting for an exact pin; link ${o.rec}`);
      if (!commit) continue;
      const biz = await createCopy(tx, tpl, { sourceId: o.rec, en, slug, lat, lng, provinceId: province.id, approximate: true });
      await relink(tx, o.rec, biz.id, 'Own listing restored on 2026-12-14 (had been merged into the Phnom Penh shop). Location approximate (province centre): set the exact pin before publishing.');
      await audit(tx, biz.id, 'migration.repair', { created: en, province: o.province, sourceIds: [o.rec] });
    }

    // 5. Battery points listed next to the business they belong to (same name, within 100 m).
    const batteries = await tx.business.findMany({
      where: { deletedAt: null, sourceSystem: SOURCE_SYSTEM, translations: { some: { locale: 'en', name: { endsWith: BATTERY } } } },
      include: { translations: true, categories: true },
    });
    for (const bat of batteries) {
      const base = nameKey(bat.translations.find((t) => t.locale === 'en')!.name.slice(0, -BATTERY.length));
      if (!base) continue;
      const near = await tx.$queryRaw<{ id: string; name: string; metres: number }[]>`
        SELECT b.id, t.name, ST_Distance(b.geog, ST_MakePoint(${Number(bat.longitude)}, ${Number(bat.latitude)})::geography) AS metres
        FROM businesses b JOIN business_translations t ON t."businessId" = b.id AND t.locale = 'en'
        WHERE b.id <> ${bat.id}::uuid AND b."deletedAt" IS NULL
          AND ST_DWithin(b.geog, ST_MakePoint(${Number(bat.longitude)}, ${Number(bat.latitude)})::geography, 100)`;
      const keep = near.find((n) => nameKey(n.name) === base);
      if (!keep) continue;
      say(`merge "${bat.translations.find((t) => t.locale === 'en')!.name}" (${bat.slug}) into "${keep.name}" (${Math.round(keep.metres)} m apart)`);
      if (!commit) continue;
      await tx.businessCategory.createMany({ data: bat.categories.map((c) => ({ businessId: keep.id, categoryId: c.categoryId })), skipDuplicates: true });
      await tx.migrationRecord.updateMany({ where: { entityId: bat.id }, data: { entityId: keep.id, notes: 'Merged into the listing for the same place (old map battery point).' } });
      await tx.business.update({ where: { id: bat.id }, data: { status: 'ARCHIVED', deletedAt: new Date() } });
      await audit(tx, keep.id, 'migration.repair', { mergedBatteryPoint: bat.slug });
      await audit(tx, bat.id, 'migration.repair', { archived: true, mergedInto: keep.id });
    }

    // 6. Migration records of the deleted sample import (development test rows).
    const orphans = await tx.migrationRecord.findMany({ where: { sourceSystem: 'sample', entityType: 'business' } });
    for (const r of orphans) {
      if (r.entityId && (await tx.business.findUnique({ where: { id: r.entityId }, select: { id: true } }))) continue;
      say(`remove migration record sample/${r.sourceId} (its sample business was deleted)`);
      if (commit) await tx.migrationRecord.delete({ where: { id: r.id } });
    }
  }, { timeout: 120_000 });

  console.log(log.length ? `\n${log.length} change(s) ${commit ? 'applied' : 'to apply; run again with --commit'}.` : '\nNothing to repair.');
  if (commit && log.length) console.log('Clear the cache afterwards so the directory shows the change: redis-cli FLUSHALL (or wait up to 5 minutes).');
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
