/**
 * Loads the official district list (prisma/data/districts.ts, from data.mef.gov.kh) into the database,
 * so choosing a province offers all of its districts.
 *
 * Idempotent; safe on a fresh or an existing database:
 *  - Khmer names of municipalities get the ក្រុង prefix (MUNICIPALITY_CODES).
 *  - Districts created by earlier seeds keep their id, slug and English/Khmer names (listings and links
 *    that use them are untouched); only their placeholder code is replaced by the official one.
 *  - Every other official district is created (or, on later runs, its names refreshed) by code.
 *  - Nothing is deleted. A district that is not in the official list is kept and reported.
 *
 * Usage (from apps/api):  pnpm districts:sync
 * Also run by prisma/seed.ts.
 */
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { khmerDistrictName, OFFICIAL_DISTRICTS } from './data/districts';

/**
 * Districts the earlier seed created, by official code: [slug, nameEn, nameKm].
 * Their friendlier names ("Siem Reap City" rather than "Siem Reab") and slugs are kept.
 */
export const LEGACY_DISTRICTS: Record<string, [string, string, string]> = {
  '1201': ['chamkar-mon', 'Chamkar Mon', 'ចំការមន'],
  '1202': ['doun-penh', 'Doun Penh', 'ដូនពេញ'],
  '1203': ['prampir-makara', '7 Makara', '៧មករា'],
  '1204': ['tuol-kouk', 'Tuol Kouk', 'ទួលគោក'],
  '1213': ['boeng-keng-kang', 'Boeng Keng Kang', 'បឹងកេងកង'],
  '1208': ['sen-sok', 'Sen Sok', 'សែនសុខ'],
  '1211': ['chroy-changvar', 'Chroy Changvar', 'ជ្រោយចង្វារ'],
  '1206': ['mean-chey', 'Mean Chey', 'មានជ័យ'],
  '1207': ['russey-keo', 'Russey Keo', 'ឫស្សីកែវ'],
  '1210': ['chbar-ampov', 'Chbar Ampov', 'ច្បារអំពៅ'],
  '1710': ['siem-reap-city', 'Siem Reap City', 'ក្រុងសៀមរាប'],
  '0203': ['battambang-city', 'Battambang City', 'ក្រុងបាត់ដំបង'],
  '1801': ['sihanoukville-city', 'Sihanoukville City', 'ក្រុងព្រះសីហនុ'],
  '0708': ['kampot-city', 'Kampot City', 'ក្រុងកំពត'],
  '2302': ['kep-city', 'Kep City', 'ក្រុងកែប'],
  '0811': ['takhmao', 'Ta Khmau', 'ក្រុងតាខ្មៅ'],
  '0305': ['kampong-cham-city', 'Kampong Cham City', 'ក្រុងកំពង់ចាម'],
  '1002': ['kratie-city', 'Kratie City', 'ក្រុងក្រចេះ'],
};

const slugify = (s: string) => s.normalize('NFKD').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export async function syncDistricts(prisma: PrismaClient, log: (msg: string) => void = () => undefined) {
  const provinces = await prisma.province.findMany({ include: { districts: true } });
  const provinceCodes = new Set(provinces.map((p) => p.code));
  const stats = { created: 0, updated: 0, unchanged: 0 };

  await prisma.$transaction(async (tx) => {
    for (const p of provinces) {
      const official = OFFICIAL_DISTRICTS.filter(([, pc]) => pc === p.code);
      if (!official.length) continue;
      const existing = [...p.districts];
      const bySlug = new Map(existing.map((d) => [d.slug, d]));
      // Pair every official row with the row it already is: legacy rows by slug first (their placeholder codes
      // overlap other official codes, e.g. old 1205 = Boeng Keng Kang, official 1205 = Dangkao), then the rest by code.
      const claimed = new Set<string>();
      const plan = official.map(([code, , en, km]) => {
        const legacy = LEGACY_DISTRICTS[code];
        const row = legacy ? bySlug.get(legacy[0]) : undefined;
        if (row) claimed.add(row.id);
        return { code, en, km, legacy, row };
      });
      const byCode = new Map(existing.filter((d) => !claimed.has(d.id)).map((d) => [d.code, d]));
      for (const x of plan) if (!x.row && byCode.has(x.code)) { x.row = byCode.get(x.code)!; claimed.add(x.row.id); }
      const matched = new Set(plan.flatMap((x) => (x.row ? [x.row.id] : [])));
      // Codes are unique per province and the placeholders overlap the official ones: park the rows that change first.
      const moving = plan.filter((x) => x.row && x.row.code !== x.code);
      for (const x of moving) await tx.district.update({ where: { id: x.row!.id }, data: { code: `~${x.row!.code}` } });
      const usedSlugs = new Set(existing.map((d) => d.slug));
      for (const { code, en, km, legacy, row } of plan) {
        if (row) {
          // Legacy rows keep their names (municipalities still get ក្រុង); rows this script created follow the official names.
          const nameEn = legacy ? row.nameEn : en;
          const nameKm = khmerDistrictName(code, legacy ? row.nameKm : km);
          if (row.code === code && row.nameEn === nameEn && row.nameKm === nameKm) { stats.unchanged++; continue; }
          await tx.district.update({ where: { id: row.id }, data: { code, nameEn, nameKm } });
          stats.updated++;
        } else {
          let slug = legacy?.[0] ?? slugify(en);
          if (usedSlugs.has(slug)) slug = `${slug}-${code}`;
          usedSlugs.add(slug);
          await tx.district.create({ data: { provinceId: p.id, code, slug, nameEn: legacy?.[1] ?? en, nameKm: khmerDistrictName(code, legacy?.[2] ?? km) } });
          stats.created++;
        }
      }
      for (const d of existing.filter((d) => !matched.has(d.id))) log(`kept ${p.nameEn} / ${d.nameEn} (${d.code}): not in the official list`);
    }
  }, { timeout: 60_000 });

  for (const [, pc] of OFFICIAL_DISTRICTS) if (!provinceCodes.has(pc)) { log(`skipped districts of unknown province code ${pc}`); break; }
  if (stats.created || stats.updated) await clearTaxonomyCache(log);
  log(`districts: ${stats.created} created, ${stats.updated} updated, ${stats.unchanged} unchanged (official list: ${OFFICIAL_DISTRICTS.length})`);
  return stats;
}

/** The API caches provinces (with their districts) under "tax:" for an hour; clear it so the new list shows at once. */
async function clearTaxonomyCache(log: (msg: string) => void) {
  if (!process.env.REDIS_URL) return;
  const redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, lazyConnect: true });
  try {
    await redis.connect();
    let cursor = '0';
    do {
      const [next, keys] = await redis.scan(cursor, 'MATCH', 'tax:*', 'COUNT', 200);
      cursor = next;
      if (keys.length) await redis.del(...keys);
    } while (cursor !== '0');
    log('cleared the API taxonomy cache');
  } catch {
    log('could not clear the API taxonomy cache (Redis unavailable); the new districts show within an hour');
  } finally {
    redis.disconnect();
  }
}

if (require.main === module) {
  const prisma = new PrismaClient();
  syncDistricts(prisma, console.log)
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
}
