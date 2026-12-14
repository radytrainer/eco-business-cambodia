/**
 * Merges duplicate eco-actions (from the old-site import) and fixes wording.
 *
 *   pnpm --filter @eco/api exec dotenv -e ../../.env -- ts-node --transpile-only src/cli/merge-eco-actions.ts [--commit]
 *
 * Reversible: merged items are hidden (isActive=false), not deleted; every business link moved and
 * every rename is written to the audit log with before/after values. Dry run unless --commit.
 */
import { PrismaClient } from '@prisma/client';

export const MERGES: { from: string[]; into: string; reason: string }[] = [
  { from: ['old-electric-delivery-vehicles'], into: 'old-we-use-electric-vehicles', reason: 'Same practice; the restaurant and hotel forms used different wording.' },
  { from: ['old-we-offer-reusable-delivery-containers'], into: 'old-we-provide-reusable-delivery-containers', reason: 'Identical meaning, listed twice on the old site.' },
  { from: ['old-cans-cardboard-given-to-edjai', 'old-cans-cardboard-sold-to-edjai'], into: 'recycle-cans-cardboard', reason: 'Given or sold, the cans and cardboard go to recycling; one clear item for customers.' },
];

export const RENAMES: { slug: string; nameEn: string }[] = [
  { slug: 'old-we-do-not-allow-single-use-plastics-in-our-business', nameEn: 'We do not allow single-use plastics in our business' },
  { slug: 'old-our-product-is-a-direct-replacement-for-single-use-plastic', nameEn: 'Our product directly replaces single-use plastic' },
  { slug: 'old-plastic-free-room-service', nameEn: 'Plastic-free room service' },
  { slug: 'old-no-take-away-cutlery-given', nameEn: 'No take-away cutlery given' },
  { slug: 'old-we-promote-and-help-customer-to-repair-our-products', nameEn: 'We help customers repair our products' },
];

/** Split of the old "Plastic reduction" group (2026-12-12). Anything not listed stays in PLASTIC (general policy). */
export const REGROUP: Record<'TAKEAWAY' | 'DINING' | 'ROOMS' | 'PRODUCTS', string[]> = {
  TAKEAWAY: [
    'byo-container-welcome', 'old-sugarcane-bagasse-containers', 'old-kraft-paper-containers-contains-plastic', 'old-paper-delivery-bags',
    'old-cloth-reusable-delivery-bags', 'old-no-delivery-bags', 'old-uncoated-paper-wraps', 'old-wooden-cutlery', 'old-no-take-away-cutlery-given',
    'old-we-provide-reusable-delivery-containers', 'old-discount-for-own-coffee-cup', 'old-discount-for-own-food-container', 'old-reusable-containers-for-packed-lunches',
  ],
  DINING: [
    'no-plastic-straws', 'old-no-straws', 'old-paper-straws', 'old-bamboo-straws', 'old-metal-straws', 'old-grass-straws', 'old-pasta-noodle-straws',
    'old-no-plastic-plates-or-glasses', 'old-no-plastic-utensils', 'old-no-single-sugar-salt-sachets', 'old-refillable-water-bottles-water-provided',
  ],
  ROOMS: [
    'refillable-toiletries', 'old-no-coffee-sugar-creamer-sachets', 'old-no-plastic-bin-liners', 'old-plastic-free-room-service',
    'old-amenities-provided-only-on-request', 'old-natural-fiber-laundry-bags-no-non-woven',
  ],
  PRODUCTS: [
    'old-our-product-is-a-direct-replacement-for-single-use-plastic', 'old-we-reduce-unnecessary-packaging-in-our-products',
    'old-we-incorporate-recycled-materials-into-our-product-when-possible', 'old-we-provide-certifications-for-items-marketed-as-eco',
  ],
};

async function main() {
  const commit = process.argv.includes('--commit');
  const p = new PrismaClient();
  try {
    const actor = await p.user.findFirst({ where: { deletedAt: null, status: 'ACTIVE', roles: { some: { role: { key: 'SUPER_ADMIN' } } } }, select: { id: true } });
    for (const m of MERGES) {
      const target = await p.ecoAction.findUniqueOrThrow({ where: { slug: m.into } });
      for (const slug of m.from) {
        const src = await p.ecoAction.findUnique({ where: { slug }, include: { businesses: { select: { businessId: true } } } });
        if (!src) { console.log(`skip ${slug}: not found`); continue; }
        const ids = src.businesses.map((b) => b.businessId);
        if (!src.isActive && ids.length === 0) continue; // already merged
        console.log(`${commit ? 'merge' : 'would merge'} "${src.nameEn}" (${ids.length} businesses) → "${target.nameEn}"`);
        if (!commit) continue;
        await p.$transaction(async (tx) => {
          await tx.businessEcoAction.createMany({ data: ids.map((businessId) => ({ businessId, ecoActionId: target.id })), skipDuplicates: true });
          await tx.businessEcoAction.deleteMany({ where: { ecoActionId: src.id } });
          await tx.ecoAction.update({ where: { id: src.id }, data: { isActive: false } });
          await tx.auditLog.create({ data: { actorId: actor?.id, action: 'eco_action.merge', entityType: 'eco_action', entityId: src.id, before: { slug: src.slug, nameEn: src.nameEn, businessIds: ids }, after: { mergedInto: target.slug, isActive: false }, userAgent: 'cli/merge-eco-actions' } });
        });
      }
    }
    for (const r of RENAMES) {
      const a = await p.ecoAction.findUnique({ where: { slug: r.slug } });
      if (!a || a.nameEn === r.nameEn) continue;
      console.log(`${commit ? 'rename' : 'would rename'} "${a.nameEn}" → "${r.nameEn}"`);
      if (!commit) continue;
      await p.$transaction([
        p.ecoAction.update({ where: { id: a.id }, data: { nameEn: r.nameEn } }),
        p.auditLog.create({ data: { actorId: actor?.id, action: 'eco_action.rename', entityType: 'eco_action', entityId: a.id, before: { nameEn: a.nameEn }, after: { nameEn: r.nameEn }, userAgent: 'cli/merge-eco-actions' } }),
      ]);
    }
    for (const [group, slugs] of Object.entries(REGROUP) as [keyof typeof REGROUP, string[]][]) {
      for (const slug of slugs) {
        const a = await p.ecoAction.findUnique({ where: { slug } });
        if (!a) { console.log(`skip ${slug}: not found`); continue; }
        if (a.group === group) continue;
        console.log(`${commit ? 'move' : 'would move'} "${a.nameEn}" ${a.group} → ${group}`);
        if (!commit) continue;
        await p.$transaction([
          p.ecoAction.update({ where: { id: a.id }, data: { group } }),
          p.auditLog.create({ data: { actorId: actor?.id, action: 'eco_action.regroup', entityType: 'eco_action', entityId: a.id, before: { group: a.group }, after: { group }, userAgent: 'cli/merge-eco-actions' } }),
        ]);
      }
    }
    if (!commit) console.log('\nDry run only. Re-run with --commit.');
  } finally {
    await p.$disconnect();
  }
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
