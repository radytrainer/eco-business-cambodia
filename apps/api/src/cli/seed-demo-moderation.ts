/**
 * Adds a few FAKE moderation items so the admin Moderation screen can be tried out.
 *
 * Every item points at one demo business ("Green Basket Refill Shop (Demo)", isDemo=true, status DRAFT,
 * so it never appears on the public site). Approving or rejecting a sample therefore never touches a
 * real listing. The items are:
 *   - 1 change request (by the demo owner)
 *   - 1 ownership claim (by the demo user)
 *   - 2 visitor reports
 * Plus 3 contact-form messages from senders at the reserved demo domain @demo.example,
 * and 4 in-app notifications for the demo owner (marked data.demo = true) so the mobile inbox can be tried.
 *
 * Usage (from apps/api):
 *   npx dotenv -e ../../.env -- npx ts-node src/cli/seed-demo-moderation.ts           # add (idempotent: replaces earlier samples)
 *   npx dotenv -e ../../.env -- npx ts-node src/cli/seed-demo-moderation.ts --remove  # delete the demo business and all its samples
 *
 * Development / demonstration only. Never run against production.
 */
import { PrismaClient, type Prisma } from '@prisma/client';
import { businessUpsertSchema } from '@eco/validation';

const SLUG = 'demo-green-basket-refill';
const DEMO_MAIL = '@demo.example'; // reserved .example TLD: can never be a real sender
const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to add demo data in production');
  const existing = await prisma.business.findUnique({ where: { slug: SLUG } });
  if (existing) {
    if (!existing.isDemo) throw new Error(`${SLUG} exists but is not a demo business; aborting`);
    await prisma.business.delete({ where: { id: existing.id } }); // cascades to change requests, claims, reports
  }
  const removedMessages = await prisma.contactMessage.deleteMany({ where: { email: { endsWith: DEMO_MAIL } } });
  await prisma.notification.deleteMany({ where: { data: { path: ['demo'], equals: true } } });
  if (process.argv.includes('--remove')) {
    console.log(existing || removedMessages.count ? 'Removed demo moderation samples and contact messages.' : 'Nothing to remove.');
    return;
  }

  const [owner, user, category, province] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: 'owner@demo.eco-business.local' } }),
    prisma.user.findUniqueOrThrow({ where: { email: 'user@demo.eco-business.local' } }),
    prisma.category.findFirstOrThrow({ where: { slug: 'eco-friendly-products' } }),
    prisma.province.findFirstOrThrow({ where: { slug: 'phnom-penh' } }),
  ]);
  const district = await prisma.district.findFirst({ where: { provinceId: province.id }, orderBy: { nameEn: 'asc' } });

  const name = 'Green Basket Refill Shop (Demo)';
  const description = 'Sample listing used only to demonstrate moderation. Refill station for soap, detergent and cooking oil; bring your own bottles.';
  const b = await prisma.business.create({
    data: {
      slug: SLUG, status: 'DRAFT', isDemo: true, ownerId: owner.id, createdById: owner.id,
      primaryCategoryId: category.id, provinceId: province.id, districtId: district?.id ?? null,
      latitude: 11.5564, longitude: 104.9282, phone: '+855 12 000 111',
      attributionText: 'Demo data - not a real business',
      translations: { create: [{ locale: 'en', name, description, address: 'Street 000, Phnom Penh (demo address)' }] },
      categories: { create: [{ categoryId: category.id }] },
    },
  });

  // Owner proposes a new name, phone, website and a longer description.
  const payload = businessUpsertSchema.parse({
    translations: [
      { locale: 'en', name: 'Green Basket Refill & Zero-Waste Shop (Demo)', description: `${description} Now also selling bamboo toothbrushes and beeswax wraps.`, address: 'Street 000, Phnom Penh (demo address)' },
      { locale: 'km', name: 'ហាងបំពេញឡើងវិញ Green Basket (សាកល្បង)', description: 'ហាងសាកល្បងសម្រាប់បង្ហាញការត្រួតពិនិត្យ។', address: 'ភ្នំពេញ' },
    ],
    primaryCategoryId: category.id, categoryIds: [category.id], provinceId: province.id, districtId: district?.id ?? null,
    latitude: 11.5564, longitude: 104.9282, phone: '+855 12 000 222', website: 'https://example.com/green-basket',
    telegram: '@greenbasket_demo',
  });

  const hour = 3600_000;
  await prisma.$transaction([
    prisma.businessChangeRequest.create({ data: { businessId: b.id, submittedById: owner.id, payload: payload as unknown as Prisma.InputJsonValue, createdAt: new Date(Date.now() - 3 * hour) } }),
    prisma.businessClaim.create({
      data: {
        businessId: b.id, userId: user.id, createdAt: new Date(Date.now() - 26 * hour),
        evidence: 'I am the co-founder of this shop (DEMO). I can be reached on the shop phone number and can send our business registration certificate.\nPlease call me between 9:00 and 17:00.',
      },
    }),
    prisma.businessReport.create({ data: { businessId: b.id, reporterId: user.id, type: 'INCORRECT_INFO', message: 'DEMO: The phone number on the listing does not work any more. The shop told me their new number is +855 12 000 222.', createdAt: new Date(Date.now() - 5 * hour) } }),
    prisma.businessReport.create({ data: { businessId: b.id, reporterEmail: 'visitor@example.com', type: 'SUGGESTION', message: 'DEMO: They also accept used glass jars for refills - worth adding to the eco-actions.', createdAt: new Date(Date.now() - 50 * hour) } }),
  ]);
  await prisma.contactMessage.createMany({
    data: [
      { name: 'Sophea (Demo)', email: `sophea${DEMO_MAIL}`, message: 'Hello! I run a small refill shop in Toul Kork. How long does it take for a new listing to be approved after I submit it?', createdAt: new Date(Date.now() - 2 * hour) },
      { name: 'Daniel (Demo)', email: `daniel${DEMO_MAIL}`, message: 'I am a teacher in Siem Reap. Can we use the articles from the Environmental Info section in our school lessons? We would credit the website.', createdAt: new Date(Date.now() - 20 * hour) },
      { name: 'Recycling Partner Co. (Demo)', email: `partner${DEMO_MAIL}`, message: 'We collect plastic and cans in Battambang and would like to be listed as a recycler. Do we need a business licence to join?', handled: true, createdAt: new Date(Date.now() - 4 * 24 * hour) },
    ],
  });
  const minute = 60_000;
  await prisma.notification.createMany({
    data: [
      { userId: owner.id, type: 'business.rejected', title: 'Your business submission needs changes', body: 'DEMO: Please add your opening hours and a clearer photo of the refill station.', data: { demo: true, businessId: b.id }, createdAt: new Date(Date.now() - 25 * minute) },
      { userId: owner.id, type: 'business.change_decided', title: 'Your business update was approved', body: null, data: { demo: true, businessId: b.id, slug: SLUG }, createdAt: new Date(Date.now() - 5 * hour) },
      { userId: owner.id, type: 'report.resolved', title: 'Thanks — your report has been reviewed', body: 'DEMO: The phone number has been corrected.', data: { demo: true, businessId: b.id }, readAt: new Date(), createdAt: new Date(Date.now() - 27 * hour) },
      { userId: owner.id, type: 'business.verified', title: 'Your business has been verified', body: null, data: { demo: true, businessId: b.id }, readAt: new Date(), createdAt: new Date(Date.now() - 4 * 24 * hour) },
    ],
  });
  console.log(`Added demo moderation samples for "${name}": 1 change request, 1 ownership claim, 2 reports, 3 contact messages, 4 notifications.`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
