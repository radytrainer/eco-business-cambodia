/**
 * Puts the three organisations behind the platform in the footer / About page (2026-12-13):
 *   - Eco-Business Cambodia — the original owner. The existing locked attribution row keeps its name;
 *     only the placeholder logo is replaced by the real logo supplied by the project lead.
 *   - Impact Hub Phnom Penh — owner & operator (acquired the platform idea).
 *   - Passerelles Numériques Cambodia (PNC) — development partner (renamed from "Passerelles Numériques", 2026-12-14).
 * And, under "Proudly supported by" (kind SPONSOR, 2026-12-14): Only One Planet Cambodia,
 * Ministry of Economy and Finance, Khmer Enterprise.
 * Logos live in apps/web/public/attribution. Every change is written to the audit log.
 * Idempotent: running it again updates the same rows.
 *
 * Usage (from apps/api): npx dotenv -e ../../.env -- npx ts-node src/cli/set-partner-logos.ts
 */
import { PrismaClient, type Prisma } from '@prisma/client';

const prisma = new PrismaClient();
const NOTE = 'Logo supplied by the project lead on 2026-12-13 for partner attribution; file the written confirmation with checklist A7.';

const PARTNERS = [
  { name: 'Impact Hub Phnom Penh', logoUrl: '/attribution/impact-hub-phnom-penh.png', url: 'https://phnompenh.impacthub.net/', roleEn: 'Owner & operator', roleKm: 'ម្ចាស់ និងអ្នកដំណើរការ', sortOrder: 10 },
  { name: 'Passerelles Numériques Cambodia (PNC)', formerName: 'Passerelles Numériques', logoUrl: '/attribution/passerelles-numeriques.png', url: 'https://www.passerellesnumeriques.org/', roleEn: 'Development partner', roleKm: 'ដៃគូអភិវឌ្ឍន៍', sortOrder: 20 },
];

// "Proudly supported by" (logos supplied by the project lead on 2026-12-14). Links can be added in Admin → Attribution.
const SUPPORTERS = [
  { name: 'Only One Planet Cambodia', logoUrl: '/attribution/only-one-planet.png', sortOrder: 100 },
  { name: 'Ministry of Economy and Finance', logoUrl: '/attribution/ministry-of-economy-and-finance.png', sortOrder: 110 },
  { name: 'Khmer Enterprise', logoUrl: '/attribution/khmer-enterprise.png', sortOrder: 120 },
];
const SUPPORTER_NOTE = 'Logo supplied by the project lead on 2026-12-14 for "Proudly supported by"; file the written permission to use it (government emblems usually need one).';

async function audit(tx: Prisma.TransactionClient, action: string, entityId: string, before: unknown, after: unknown) {
  await tx.auditLog.create({ data: { action, entityType: 'partner', entityId, before: before as Prisma.InputJsonValue, after: after as Prisma.InputJsonValue, userAgent: 'cli/set-partner-logos' } });
}

async function main() {
  await prisma.$transaction(async (tx) => {
    // Original owner: replace the placeholder logo, add a caption. Name, link and lock stay as they are.
    const owner = await tx.partner.findFirst({ where: { kind: 'OWNER_ATTRIBUTION', locked: true }, orderBy: { sortOrder: 'asc' } });
    if (!owner) throw new Error('Original owner attribution row not found');
    const ownerData = { logoUrl: '/attribution/eco-business-cambodia.png', logoMediaId: null, roleEn: 'Original platform', roleKm: 'វេទិកាដើម', sortOrder: 0, isActive: true };
    await tx.partner.update({ where: { id: owner.id }, data: ownerData });
    await audit(tx, 'partner.update', owner.id, { logoUrl: owner.logoUrl, roleEn: owner.roleEn }, ownerData);

    for (const { formerName, ...p } of PARTNERS as ((typeof PARTNERS)[number] & { formerName?: string })[]) {
      const existing = await tx.partner.findFirst({ where: { name: { in: [p.name, ...(formerName ? [formerName] : [])] } } });
      const data = { ...p, kind: 'PARTNER' as const, isActive: true, permissionStatus: 'LICENSED' as const, notes: NOTE };
      if (existing) {
        await tx.partner.update({ where: { id: existing.id }, data });
        await audit(tx, 'partner.update', existing.id, { logoUrl: existing.logoUrl, roleEn: existing.roleEn }, data);
      } else {
        const created = await tx.partner.create({ data });
        await audit(tx, 'partner.create', created.id, null, data);
      }
    }
    for (const p of SUPPORTERS) {
      const existing = await tx.partner.findFirst({ where: { name: p.name, kind: 'SPONSOR' } });
      const data = { ...p, kind: 'SPONSOR' as const, isActive: true, permissionStatus: 'PERMISSION_NEEDED' as const, notes: SUPPORTER_NOTE };
      if (existing) {
        await tx.partner.update({ where: { id: existing.id }, data: { logoUrl: p.logoUrl, sortOrder: p.sortOrder, isActive: true } });
        await audit(tx, 'partner.update', existing.id, { logoUrl: existing.logoUrl }, { logoUrl: p.logoUrl });
      } else {
        const created = await tx.partner.create({ data });
        await audit(tx, 'partner.create', created.id, null, data);
      }
    }
  });
  console.log('Footer partners set: Eco-Business Cambodia (original platform), Impact Hub Phnom Penh, Passerelles Numériques Cambodia (PNC); supported by Only One Planet Cambodia, Ministry of Economy and Finance, Khmer Enterprise.');
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
