/**
 * Development / demonstration seed.
 *
 *  - Reference data (roles, permissions, provinces, districts, categories, services, materials,
 *    calculators, settings, attribution) is real configuration and is idempotent (upserts).
 *  - Businesses, articles and events are FAKE DEMO DATA, flagged isDemo=true and labelled
 *    "(Demo)". They must not be used in production — remove with `pnpm prisma:seed -- --purge-demo`.
 *    A purge is remembered (setting "demo.purged"), so later seed runs do not bring the demo content back;
 *    pass --with-demo to seed it again anyway.
 *  - Refuses to create demo users/data when NODE_ENV=production.
 *
 * Khmer strings are best-effort translations and must be reviewed by a native speaker.
 * Districts: the official list (210, from data.mef.gov.kh) is loaded by prisma/sync-districts.ts.
 */
import { Prisma, PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { CALCULATORS, defaultCoefficients } from '@eco/calculators';
import { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS, type RoleKey } from '@eco/shared-types';
import { syncDistricts } from './sync-districts';

const prisma = new PrismaClient();
const isProd = process.env.NODE_ENV === 'production';
const purgeDemo = process.argv.includes('--purge-demo');
const withDemo = process.argv.includes('--with-demo');

// Deterministic PRNG so the demo dataset is stable between runs
let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length)]!;
const pickN = <T>(a: readonly T[], n: number): T[] => [...a].sort(() => rand() - 0.5).slice(0, n);

// ------------------------------------------------------------------ reference data

const PROVINCES: [code: string, slug: string, en: string, km: string][] = [
  ['01', 'banteay-meanchey', 'Banteay Meanchey', 'បន្ទាយមានជ័យ'],
  ['02', 'battambang', 'Battambang', 'បាត់ដំបង'],
  ['03', 'kampong-cham', 'Kampong Cham', 'កំពង់ចាម'],
  ['04', 'kampong-chhnang', 'Kampong Chhnang', 'កំពង់ឆ្នាំង'],
  ['05', 'kampong-speu', 'Kampong Speu', 'កំពង់ស្ពឺ'],
  ['06', 'kampong-thom', 'Kampong Thom', 'កំពង់ធំ'],
  ['07', 'kampot', 'Kampot', 'កំពត'],
  ['08', 'kandal', 'Kandal', 'កណ្ដាល'],
  ['09', 'koh-kong', 'Koh Kong', 'កោះកុង'],
  ['10', 'kratie', 'Kratie', 'ក្រចេះ'],
  ['11', 'mondulkiri', 'Mondulkiri', 'មណ្ឌលគិរី'],
  ['12', 'phnom-penh', 'Phnom Penh', 'ភ្នំពេញ'],
  ['13', 'preah-vihear', 'Preah Vihear', 'ព្រះវិហារ'],
  ['14', 'prey-veng', 'Prey Veng', 'ព្រៃវែង'],
  ['15', 'pursat', 'Pursat', 'ពោធិ៍សាត់'],
  ['16', 'ratanakiri', 'Ratanakiri', 'រតនគិរី'],
  ['17', 'siem-reap', 'Siem Reap', 'សៀមរាប'],
  ['18', 'preah-sihanouk', 'Preah Sihanouk', 'ព្រះសីហនុ'],
  ['19', 'stung-treng', 'Stung Treng', 'ស្ទឹងត្រែង'],
  ['20', 'svay-rieng', 'Svay Rieng', 'ស្វាយរៀង'],
  ['21', 'takeo', 'Takeo', 'តាកែវ'],
  ['22', 'oddar-meanchey', 'Oddar Meanchey', 'ឧត្ដរមានជ័យ'],
  ['23', 'kep', 'Kep', 'កែប'],
  ['24', 'pailin', 'Pailin', 'ប៉ៃលិន'],
  ['25', 'tbong-khmum', 'Tbong Khmum', 'ត្បូងឃ្មុំ'],
];

// Centres of the districts used for demo listings (all districts come from prisma/sync-districts.ts).
// [provinceSlug, districtSlug, en, km, centerLat, centerLng]
const DISTRICTS: [string, string, string, string, number, number][] = [
  ['phnom-penh', 'chamkar-mon', 'Chamkar Mon', 'ចំការមន', 11.548, 104.924],
  ['phnom-penh', 'doun-penh', 'Doun Penh', 'ដូនពេញ', 11.574, 104.922],
  ['phnom-penh', 'prampir-makara', '7 Makara', '៧មករា', 11.566, 104.907],
  ['phnom-penh', 'tuol-kouk', 'Tuol Kouk', 'ទួលគោក', 11.584, 104.898],
  ['phnom-penh', 'boeng-keng-kang', 'Boeng Keng Kang', 'បឹងកេងកង', 11.552, 104.927],
  ['phnom-penh', 'sen-sok', 'Sen Sok', 'សែនសុខ', 11.6, 104.88],
  ['phnom-penh', 'chroy-changvar', 'Chroy Changvar', 'ជ្រោយចង្វារ', 11.6, 104.94],
  ['phnom-penh', 'mean-chey', 'Mean Chey', 'មានជ័យ', 11.52, 104.92],
  ['phnom-penh', 'russey-keo', 'Russey Keo', 'ឫស្សីកែវ', 11.62, 104.9],
  ['phnom-penh', 'chbar-ampov', 'Chbar Ampov', 'ច្បារអំពៅ', 11.53, 104.95],
  ['siem-reap', 'siem-reap-city', 'Siem Reap City', 'ក្រុងសៀមរាប', 13.362, 103.86],
  ['battambang', 'battambang-city', 'Battambang City', 'ក្រុងបាត់ដំបង', 13.095, 103.202],
  ['preah-sihanouk', 'sihanoukville-city', 'Sihanoukville City', 'ក្រុងព្រះសីហនុ', 10.627, 103.522],
  ['kampot', 'kampot-city', 'Kampot City', 'ក្រុងកំពត', 10.61, 104.181],
  ['kep', 'kep-city', 'Kep City', 'ក្រុងកែប', 10.483, 104.316],
  ['kandal', 'takhmao', 'Ta Khmau', 'តាខ្មៅ', 11.483, 104.947],
  ['kampong-cham', 'kampong-cham-city', 'Kampong Cham City', 'ក្រុងកំពង់ចាម', 11.993, 105.46],
  ['kratie', 'kratie-city', 'Kratie City', 'ក្រុងក្រចេះ', 12.488, 106.019],
];

// [slug, en, km, icon, color, descEn]
const CATEGORIES: [string, string, string, string, string, string][] = [
  ['recyclers', 'Recyclers', 'អ្នកកែច្នៃ', 'recycle', '#2f7d4f', 'Businesses that buy, process or recycle waste materials.'],
  ['recycling-collection-points', 'Recycling Collection Points', 'ចំណុចប្រមូលវត្ថុកែច្នៃ', 'package', '#3d8f6a', 'Drop-off points for separated recyclables.'],
  ['repair-shops', 'Repair Shops', 'ហាងជួសជុល', 'wrench', '#b4632b', 'Repair instead of replace: electronics, clothes, bikes, furniture and more.'],
  ['eco-friendly-products', 'Eco-friendly Products', 'ផលិតផលមិនប៉ះពាល់បរិស្ថាន', 'leaf', '#5a8f29', 'Shops selling products with a lower environmental footprint.'],
  ['sustainable-packaging', 'Sustainable Packaging', 'ការវេចខ្ចប់ប្រកបដោយចីរភាព', 'box', '#8a6d3b', 'Suppliers of plastic-free and compostable packaging.'],
  ['reusable-products', 'Reusable Products', 'ផលិតផលប្រើឡើងវិញបាន', 'repeat', '#2b7a8c', 'Bottles, bags, containers and other reusables.'],
  ['environmental-organizations', 'Environmental Organizations', 'អង្គការបរិស្ថាន', 'users', '#4a6fa5', 'NGOs, social enterprises and community groups.'],
  ['waste-management', 'Waste Management Services', 'សេវាគ្រប់គ្រងសំណល់', 'trash', '#6b6b6b', 'Collection, sorting and composting services.'],
  ['sustainable-restaurants-cafes', 'Sustainable Restaurants and Cafes', 'ភោជនីយដ្ឋាន និងហាងកាហ្វេប្រកបដោយចីរភាព', 'coffee', '#a0522d', 'Food and drink venues reducing single-use plastic.'],
  ['green-initiatives', 'Green Initiatives', 'គំនិតផ្តួចផ្តើមបៃតង', 'sprout', '#3c9d3c', 'Projects and campaigns for a cleaner Cambodia.'],
  ['sustainable-accommodation', 'Sustainable Accommodation', 'កន្លែងស្នាក់នៅប្រកបដោយចីរភាព', 'bed', '#7a5c99', 'Hotels, hostels and guesthouses replacing single-use plastic.'],
  ['water-refill-stations', 'Water Refill Stations', 'ស្ថានីយ៍ចាក់ទឹកបំពេញ', 'droplet', '#1f7fbf', 'Places where you can refill your own water bottle.'],
];

// [slug, en, km, categorySlug|null]
const SERVICES: [string, string, string, string | null][] = [
  ['pickup-service', 'Pick-up service', 'សេវាមកយកដល់កន្លែង', 'recyclers'],
  ['buys-recyclables', 'Buys recyclables', 'ទិញវត្ថុកែច្នៃ', 'recyclers'],
  ['drop-off', 'Drop-off point', 'ចំណុចទម្លាក់', 'recycling-collection-points'],
  ['electronics-repair', 'Electronics repair', 'ជួសជុលគ្រឿងអេឡិចត្រូនិក', 'repair-shops'],
  ['phone-repair', 'Phone repair', 'ជួសជុលទូរស័ព្ទ', 'repair-shops'],
  ['tailoring', 'Clothing repair & tailoring', 'ជួសជុលសម្លៀកបំពាក់', 'repair-shops'],
  ['bicycle-repair', 'Bicycle repair', 'ជួសជុលកង់', 'repair-shops'],
  ['furniture-repair', 'Furniture repair', 'ជួសជុលគ្រឿងសង្ហារិម', 'repair-shops'],
  ['bulk-refill', 'Bulk & refill shopping', 'ទិញជាដុំ និងចាក់បំពេញ', 'eco-friendly-products'],
  ['byo-container', 'Bring your own container', 'យកប្រអប់ផ្ទាល់ខ្លួនមក', 'sustainable-restaurants-cafes'],
  ['byo-cup-discount', 'Bring-your-own-cup discount', 'បញ្ចុះតម្លៃពេលយកកែវផ្ទាល់ខ្លួន', 'sustainable-restaurants-cafes'],
  ['plastic-free-delivery', 'Plastic-free delivery', 'ដឹកជញ្ជូនគ្មានប្លាស្ទិក', 'sustainable-restaurants-cafes'],
  ['composting', 'Composting', 'ធ្វើជីកំប៉ុស', 'waste-management'],
  ['workshops', 'Workshops & training', 'សិក្ខាសាលា និងវគ្គបណ្តុះបណ្តាល', 'environmental-organizations'],
  ['free-water-refill', 'Free water refill', 'ចាក់ទឹកបំពេញដោយឥតគិតថ្លៃ', 'water-refill-stations'],
  ['paid-water-refill', 'Paid water refill', 'ចាក់ទឹកបំពេញបង់ថ្លៃ', 'water-refill-stations'],
  ['no-single-use-toiletries', 'No single-use toiletries', 'គ្មានគ្រឿងប្រើប្រាស់ក្នុងបន្ទប់ទឹកប្រើតែម្តង', 'sustainable-accommodation'],
];

/**
 * Eco-actions (reference data): practical, checkable measures a business can take.
 * Generic wording so any business can tick them; Khmer labels need native-speaker review.
 */
const ECO_ACTIONS: [slug: string, en: string, km: string, group: 'ENERGY' | 'WATER' | 'PLASTIC' | 'TAKEAWAY' | 'DINING' | 'ROOMS' | 'PRODUCTS' | 'WASTE' | 'COMMUNITY'][] = [
  ['fans-provided', 'Fans provided', 'មានកង្ហារសម្រាប់ប្រើ', 'ENERGY'],
  ['low-energy-ac', 'Low-energy air conditioning', 'ម៉ាស៊ីនត្រជាក់សន្សំថាមពល', 'ENERGY'],
  ['low-energy-lighting', 'Low-energy lighting (LED)', 'អំពូលសន្សំថាមពល (LED)', 'ENERGY'],
  ['solar-power', 'Solar power', 'ប្រើថាមពលពន្លឺព្រះអាទិត្យ', 'ENERGY'],
  ['water-saving-showers', 'Water-saving showers', 'ផ្កាឈូកសន្សំទឹក', 'WATER'],
  ['water-saving-toilets', 'Water-saving toilets', 'បង្គន់សន្សំទឹក', 'WATER'],
  ['low-water-landscaping', 'Low-water landscaping', 'សួនច្បារប្រើទឹកតិច', 'WATER'],
  ['free-water-refills', 'Free drinking-water refills', 'ចាក់ទឹកផឹកបំពេញដោយឥតគិតថ្លៃ', 'WATER'],
  ['linen-reuse', 'Guests can opt out of daily linen washing', 'ភ្ញៀវអាចជ្រើសមិនបោកកម្រាលរៀងរាល់ថ្ងៃ', 'WATER'],
  ['no-plastic-bottles', 'No plastic water bottles', 'គ្មានដបទឹកប្លាស្ទិក', 'PLASTIC'],
  ['refillable-toiletries', 'Refillable soap and shampoo', 'សាប៊ូ និងសាប៊ូកក់សក់អាចចាក់បំពេញ', 'ROOMS'],
  ['no-plastic-straws', 'No plastic straws', 'គ្មានបំពង់បឺតប្លាស្ទិក', 'DINING'],
  ['byo-container-welcome', 'Bring-your-own container welcome', 'ស្វាគមន៍ការយកប្រអប់ផ្ទាល់ខ្លួនមក', 'TAKEAWAY'],
  ['discourage-single-use', 'We discourage single-use plastics', 'យើងលើកទឹកចិត្តឱ្យកាត់បន្ថយប្លាស្ទិកប្រើតែម្តង', 'PLASTIC'],
  ['recycle-cans-cardboard', 'Cans and cardboard sent for recycling', 'កំប៉ុង និងក្រដាសកាតុងបញ្ជូនទៅកែច្នៃ', 'WASTE'],
  ['recycle-glass', 'We recycle glass', 'យើងកែច្នៃកញ្ចក់', 'WASTE'],
  ['recycle-paper', 'We recycle paper', 'យើងកែច្នៃក្រដាស', 'WASTE'],
  ['recycle-batteries', 'We recycle batteries', 'យើងកែច្នៃថ្ម', 'WASTE'],
  ['food-waste-composting', 'Food waste composted', 'កាកសំណល់អាហារធ្វើជីកំប៉ុស', 'WASTE'],
  ['waste-separation', 'Waste separated at source', 'ញែកសំរាមតាមប្រភេទ', 'WASTE'],
  ['community-clean-ups', 'We organise clean-ups around our property', 'យើងរៀបចំការសម្អាតជុំវិញទីតាំងរបស់យើង', 'COMMUNITY'],
  ['staff-training-formal', 'Formal staff sustainability training', 'វគ្គបណ្តុះបណ្តាលបុគ្គលិកផ្លូវការអំពីនិរន្តរភាព', 'COMMUNITY'],
  ['staff-training-inhouse', 'In-house staff sustainability training', 'ការបណ្តុះបណ្តាលបុគ្គលិកផ្ទៃក្នុងអំពីនិរន្តរភាព', 'COMMUNITY'],
  ['local-sourcing', 'Local and seasonal sourcing', 'ប្រើប្រាស់ផលិតផលក្នុងស្រុក និងតាមរដូវ', 'COMMUNITY'],
];

/** Directory section per category (everything else is an eco-business). Set on create only, so admin changes survive reseeding. */
const CATEGORY_GROUP_OF: Record<string, 'FOOD_DRINK' | 'ACCOMMODATION'> = {
  'sustainable-restaurants-cafes': 'FOOD_DRINK',
  'sustainable-accommodation': 'ACCOMMODATION',
};

const MATERIALS: [string, string, string, string][] = [
  ['pet-plastic', 'PET plastic bottles', 'ដបប្លាស្ទិក PET', 'bottle'],
  ['hdpe-plastic', 'HDPE plastic', 'ប្លាស្ទិក HDPE', 'flask'],
  ['aluminium-cans', 'Aluminium cans', 'កំប៉ុងអាលុយមីញ៉ូម', 'can'],
  ['glass', 'Glass', 'កញ្ចក់', 'glass'],
  ['paper', 'Paper', 'ក្រដាស', 'file'],
  ['cardboard', 'Cardboard', 'ក្រដាសកាតុង', 'box'],
  ['scrap-metal', 'Scrap metal', 'សំណល់លោហៈ', 'nut'],
  ['e-waste', 'Electronic waste', 'សំណល់អេឡិចត្រូនិក', 'cpu'],
  ['batteries', 'Batteries', 'ថ្ម', 'battery'],
  ['textiles', 'Textiles', 'វាយនភណ្ឌ', 'shirt'],
  ['organic-waste', 'Organic waste', 'សំណល់សរីរាង្គ', 'apple'],
  ['cooking-oil', 'Used cooking oil', 'ប្រេងឆាចាស់', 'droplet'],
];

const CALC_META: Record<string, { en: string; km: string; descEn: string; descKm: string }> = {
  'plastic-bottles': { en: 'Plastic Bottle Calculator', km: 'ម៉ាស៊ីនគណនាដបប្លាស្ទិក', descEn: 'See how much plastic and money you save by refilling your own bottle.', descKm: 'មើលថាតើអ្នកសន្សំប្លាស្ទិក និងប្រាក់បានប៉ុន្មាន ដោយចាក់ទឹកបំពេញដបផ្ទាល់ខ្លួន។' },
  'coffee-cups': { en: 'Coffee Cup Calculator', km: 'ម៉ាស៊ីនគណនាកែវកាហ្វេ', descEn: 'Estimate the waste avoided by bringing a reusable cup.', descKm: 'ប៉ាន់ស្មានសំណល់ដែលជៀសវាងបាន ដោយយកកែវប្រើឡើងវិញមក។' },
  'plastic-bags': { en: 'Plastic Bag Calculator', km: 'ម៉ាស៊ីនគណនាថង់ប្លាស្ទិក', descEn: 'How many plastic bags could you refuse in a year?', descKm: 'តើអ្នកអាចបដិសេធថង់ប្លាស្ទិកបានប៉ុន្មានក្នុងមួយឆ្នាំ?' },
  'waste-reduction': { en: 'Household Waste Reduction Calculator', km: 'ម៉ាស៊ីនគណនាការកាត់បន្ថយសំណល់គ្រួសារ', descEn: 'Estimate how much waste your household keeps out of landfill by composting and recycling.', descKm: 'ប៉ាន់ស្មានបរិមាណសំណល់ដែលគ្រួសាររបស់អ្នកមិនបញ្ជូនទៅកន្លែងចាក់សំរាម។' },
  'reusable-packaging': { en: 'Reusable Packaging Savings Calculator', km: 'ម៉ាស៊ីនគណនាការសន្សំពីការវេចខ្ចប់ប្រើឡើងវិញ', descEn: 'For restaurants and shops: compare single-use and reusable take-away packaging.', descKm: 'សម្រាប់ភោជនីយដ្ឋាន និងហាង៖ ប្រៀបធៀបការវេចខ្ចប់ប្រើតែម្តង និងប្រើឡើងវិញ។' },
};

const METHODOLOGY_EN = (slug: string) => {
  const def = CALCULATORS.find((c) => c.slug === slug)!;
  const lines = def.coefficients.map((c) => `- **${c.labelEn}**: ${c.default} ${c.unit}`).join('\n');
  return `This calculator multiplies your inputs by the coefficients below to estimate yearly figures, then projects them over five years.\n\n${lines}\n\n**Important:** these are estimates based on average assumptions, not independently verified measurements. Real impact depends on local conditions, product types and disposal routes. Default coefficients are placeholders pending review by the platform team; the version number shows which set of assumptions produced each result.`;
};

// ------------------------------------------------------------------ demo data

const NAME_PARTS: Record<string, [string[], string[]]> = {
  recyclers: [['Mekong', 'Angkor', 'Tonle', 'Lotus', 'Golden', 'Riverside'], ['Recycling Co.', 'Scrap & Recycle', 'Material Recovery', 'Plastics Recycling']],
  'recycling-collection-points': [['Community', 'Market', 'School', 'Pagoda', 'Riverside'], ['Recycling Point', 'Drop-off Hub', 'Collection Station']],
  'repair-shops': [['Fix-It', 'Second Life', 'Mend & Make', 'Bright', 'Handy', 'Old Market'], ['Repair Shop', 'Electronics Repair', 'Tailor', 'Bike Repair', 'Phone Clinic']],
  'eco-friendly-products': [['Green', 'Kampot', 'Leaf', 'Bamboo', 'Earth'], ['Eco Store', 'Zero Waste Shop', 'Refill Market', 'Natural Goods']],
  'sustainable-packaging': [['Banana Leaf', 'Palm', 'Kraft', 'Rice Husk'], ['Packaging', 'Pack Supply', 'Eco Packaging']],
  'reusable-products': [['Refill', 'Loop', 'Keep', 'Reuse'], ['Bottle Co.', 'Reusables', 'Bags & Jars']],
  'environmental-organizations': [['Clean', 'Green', 'Blue Ocean', 'Forest Friends', 'Youth for'], ['Cambodia Network', 'Collective', 'Foundation', 'Alliance']],
  'waste-management': [['Clean City', 'EcoCollect', 'Sort-It', 'Compost'], ['Waste Services', 'Collection', 'Composting Co.']],
  'sustainable-restaurants-cafes': [['Lotus Leaf', 'Banyan', 'Riverside', 'Mango Tree', 'Little Green', 'Pepper'], ['Cafe', 'Kitchen', 'Coffee House', 'Bistro', 'Juice Bar']],
  'green-initiatives': [['Plastic-Free', 'Clean Beach', 'Tree Planting', 'Zero Waste'], ['Campaign', 'Project', 'Initiative']],
  'sustainable-accommodation': [['Lotus', 'Jungle', 'Riverside', 'Palm', 'Mango'], ['Eco Lodge', 'Guesthouse', 'Boutique Hotel', 'Hostel']],
  'water-refill-stations': [['Fresh', 'Pure', 'Blue Drop', 'Clear'], ['Water Refill', 'Refill Station', 'Water Point']],
};

const DESC: Record<string, string> = {
  recyclers: 'Buys and processes sorted recyclables from households and businesses. Materials are cleaned, baled and sent to processors.',
  'recycling-collection-points': 'A community drop-off point for clean, separated recyclables. Please rinse containers before dropping them off.',
  'repair-shops': 'Repairs everyday items so they can be used for longer instead of being thrown away.',
  'eco-friendly-products': 'Sells everyday goods with less packaging, including refills, natural cleaning products and locally made items.',
  'sustainable-packaging': 'Supplies plastic-free and compostable packaging for food businesses and shops.',
  'reusable-products': 'Offers reusable bottles, bags, containers and straws as alternatives to single-use plastic.',
  'environmental-organizations': 'Runs awareness campaigns, clean-ups and education programmes on waste and the environment.',
  'waste-management': 'Provides separated waste collection and composting for homes and businesses.',
  'sustainable-restaurants-cafes': 'Serves food and drinks without plastic straws or single-use cups. Bring your own container for take-away.',
  'green-initiatives': 'A community initiative working to reduce plastic waste and improve local green spaces.',
  'sustainable-accommodation': 'Provides refillable toiletries, filtered drinking water and plastic-free rooms for guests.',
  'water-refill-stations': 'Refill your own bottle with filtered drinking water instead of buying single-use bottles.',
};

const DESC_KM: Record<string, string> = {
  recyclers: 'ទិញ និងកែច្នៃវត្ថុដែលបានញែករួចពីគ្រួសារ និងអាជីវកម្ម។',
  'recycling-collection-points': 'ចំណុចទម្លាក់វត្ថុកែច្នៃសម្រាប់សហគមន៍។ សូមលាងសម្អាតប្រអប់មុនពេលទម្លាក់។',
  'repair-shops': 'ជួសជុលរបស់របរប្រចាំថ្ងៃ ដើម្បីអាចប្រើប្រាស់បានយូរជាងមុន។',
  'eco-friendly-products': 'លក់ទំនិញប្រចាំថ្ងៃដែលមានការវេចខ្ចប់តិច រួមទាំងការចាក់បំពេញ និងផលិតផលក្នុងស្រុក។',
  'sustainable-packaging': 'ផ្គត់ផ្គង់ការវេចខ្ចប់គ្មានប្លាស្ទិក និងអាចបំបែកបាន។',
  'reusable-products': 'ផ្តល់ដប ថង់ ប្រអប់ និងបំពង់ប្រើឡើងវិញបាន។',
  'environmental-organizations': 'រៀបចំយុទ្ធនាការ ការសម្អាត និងកម្មវិធីអប់រំអំពីសំណល់ និងបរិស្ថាន។',
  'waste-management': 'ផ្តល់សេវាប្រមូលសំណល់ដែលបានញែក និងធ្វើជីកំប៉ុស។',
  'sustainable-restaurants-cafes': 'បម្រើអាហារ និងភេសជ្ជៈដោយគ្មានបំពង់ប្លាស្ទិក ឬកែវប្រើតែម្តង។',
  'green-initiatives': 'គំនិតផ្តួចផ្តើមសហគមន៍ដើម្បីកាត់បន្ថយសំណល់ប្លាស្ទិក។',
  'sustainable-accommodation': 'ផ្តល់គ្រឿងប្រើប្រាស់អាចចាក់បំពេញ និងទឹកស្អាតសម្រាប់ភ្ញៀវ។',
  'water-refill-stations': 'ចាក់ទឹកស្អាតបំពេញដបផ្ទាល់ខ្លួនរបស់អ្នក ជំនួសឱ្យការទិញដបប្រើតែម្តង។',
};

const MATERIAL_CATS = new Set(['recyclers', 'recycling-collection-points', 'waste-management']);

async function main() {
  if (purgeDemo) {
    const [b, a, e] = await prisma.$transaction([
      prisma.business.deleteMany({ where: { isDemo: true } }),
      prisma.article.deleteMany({ where: { isDemo: true } }),
      prisma.event.deleteMany({ where: { isDemo: true } }),
    ]);
    // Article categories that only the demo articles used.
    const emptyCats = await prisma.articleCategory.deleteMany({ where: { articles: { none: {} }, slug: { in: ['recycling', 'waste-reduction', 'sustainable-living'] } } });
    await prisma.setting.upsert({ where: { key: 'demo.purged' }, create: { key: 'demo.purged', value: { at: new Date().toISOString() } }, update: { value: { at: new Date().toISOString() } } });
    console.log(`Purged demo data: ${b.count} businesses, ${a.count} articles, ${e.count} events, ${emptyCats.count} empty article categories`);
    return;
  }

  // ---- permissions & roles
  for (const key of Object.values(PERMISSIONS)) {
    await prisma.permission.upsert({ where: { key }, create: { key }, update: {} });
  }
  const roleNames: Record<RoleKey, string> = { USER: 'Registered User', BUSINESS_OWNER: 'Business Owner', MODERATOR: 'Moderator', ADMIN: 'Administrator', SUPER_ADMIN: 'Super Administrator' };
  for (const [key, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS) as [RoleKey, string[]][]) {
    const role = await prisma.role.upsert({ where: { key }, create: { key, name: roleNames[key] }, update: { name: roleNames[key] } });
    const existing = await prisma.rolePermission.count({ where: { roleId: role.id } });
    if (existing === 0 || key === 'SUPER_ADMIN') {
      const p = await prisma.permission.findMany({ where: { key: { in: perms } } });
      await prisma.rolePermission.createMany({ data: p.map((x) => ({ roleId: role.id, permissionId: x.id })), skipDuplicates: true });
    }
  }

  // ---- geography & taxonomy
  for (const [code, slug, en, km] of PROVINCES) {
    await prisma.province.upsert({ where: { slug }, create: { code, slug, nameEn: en, nameKm: km }, update: { nameEn: en, nameKm: km } });
  }
  await syncDistricts(prisma, console.log);
  for (const [i, [slug, en, km, icon, color, descEn]] of CATEGORIES.entries()) {
    const group = CATEGORY_GROUP_OF[slug] ?? 'ECO_BUSINESS';
    await prisma.category.upsert({ where: { slug }, create: { slug, nameEn: en, nameKm: km, icon, color, group, descriptionEn: descEn, sortOrder: i }, update: { nameEn: en, nameKm: km, icon, color, descriptionEn: descEn, sortOrder: i } });
  }
  const categories = new Map((await prisma.category.findMany()).map((c) => [c.slug, c]));
  for (const [slug, en, km, cat] of SERVICES) {
    await prisma.service.upsert({ where: { slug }, create: { slug, nameEn: en, nameKm: km, categoryId: cat ? categories.get(cat)!.id : null }, update: { nameEn: en, nameKm: km } });
  }
  for (const [slug, en, km, icon] of MATERIALS) {
    await prisma.recyclableMaterial.upsert({ where: { slug }, create: { slug, nameEn: en, nameKm: km, icon }, update: { nameEn: en, nameKm: km, icon } });
  }
  for (const [i, [slug, en, km, group]] of ECO_ACTIONS.entries()) {
    await prisma.ecoAction.upsert({ where: { slug }, create: { slug, nameEn: en, nameKm: km, group, sortOrder: i }, update: { nameEn: en, nameKm: km, group, sortOrder: i } });
  }

  // ---- calculators (coefficient v1 = illustrative defaults)
  for (const [i, def] of CALCULATORS.entries()) {
    const m = CALC_META[def.slug]!;
    const calc = await prisma.calculator.upsert({
      where: { slug: def.slug },
      create: { slug: def.slug, audience: def.audience, nameEn: m.en, nameKm: m.km, descriptionEn: m.descEn, descriptionKm: m.descKm, methodologyEn: METHODOLOGY_EN(def.slug), sortOrder: i },
      update: { nameEn: m.en, nameKm: m.km, descriptionEn: m.descEn, descriptionKm: m.descKm },
    });
    const hasSet = await prisma.calculatorCoefficientSet.count({ where: { calculatorId: calc.id } });
    if (!hasSet) {
      await prisma.calculatorCoefficientSet.create({
        data: {
          calculatorId: calc.id,
          version: 1,
          isActive: true,
          values: defaultCoefficients(def),
          sources: def.coefficients.map((c) => ({ key: c.key, label: `${c.labelEn} — illustrative default, replace with a sourced value` })),
        },
      });
    }
  }

  // ---- settings & attribution (Decision D3: original owner's attribution is preserved and locked)
  const settings: Record<string, Prisma.InputJsonValue> = {
    siteName: 'Eco Business Cambodia',
    copyrightText: '© 2025 Eco-business. All rights reserved.',
    attributionNote: 'Eco Business Cambodia was originally created by Only One Planet Cambodia.',
    contactEmail: 'hello@eco-business-cambodia.com',
    social: { facebook: 'https://www.facebook.com/onlyoneplanetkh/', instagram: 'https://www.instagram.com/onlyoneplanetcambodia/', youtube: 'https://www.youtube.com/channel/UCPLl5G4C1mbIfHBVFe1yYTg' },
  };
  for (const [key, value] of Object.entries(settings)) {
    await prisma.setting.upsert({ where: { key }, create: { key, value }, update: {} }); // never overwrite admin edits
  }
  const owner = await prisma.partner.findFirst({ where: { kind: 'OWNER_ATTRIBUTION' } });
  if (!owner) {
    await prisma.partner.create({
      data: {
        name: 'Eco-Business Cambodia — original platform by Only One Planet',
        kind: 'OWNER_ATTRIBUTION',
        logoUrl: '/attribution/original-owner-logo.svg', // placeholder: replace with the owner-supplied logo file
        url: 'https://www.eco-business-cambodia.com/',
        sortOrder: 0,
        locked: true,
        permissionStatus: 'TRANSFERRED',
        notes: 'Required attribution. Placeholder logo until the original logo file is supplied by the owner.',
      },
    });
  }

  if (isProd) {
    console.log('NODE_ENV=production: reference data seeded; demo users and demo content skipped.');
    return;
  }

  // ---- demo users (development only)
  const password = process.env.SEED_PASSWORD ?? 'EcoDemo-2026';
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  const roles = new Map((await prisma.role.findMany()).map((r) => [r.key, r.id]));
  const demoUsers: [string, string, RoleKey[]][] = [
    ['superadmin@demo.eco-business.local', 'Demo Super Admin', ['SUPER_ADMIN', 'USER']],
    ['admin@demo.eco-business.local', 'Demo Admin', ['ADMIN', 'USER']],
    ['moderator@demo.eco-business.local', 'Demo Moderator', ['MODERATOR', 'USER']],
    ['owner@demo.eco-business.local', 'Demo Business Owner', ['BUSINESS_OWNER', 'USER']],
    ['user@demo.eco-business.local', 'Demo User', ['USER']],
  ];
  const userIds: Record<string, string> = {};
  for (const [email, name, rs] of demoUsers) {
    const u = await prisma.user.upsert({ where: { email }, create: { email, name, passwordHash: hash, emailVerifiedAt: new Date() }, update: {} });
    userIds[email] = u.id;
    await prisma.userRole.createMany({ data: rs.map((r) => ({ userId: u.id, roleId: roles.get(r)! })), skipDuplicates: true });
  }

  // ---- demo businesses (skipped for good once the demo data has been purged)
  const demoPurged = !withDemo && !!(await prisma.setting.findUnique({ where: { key: 'demo.purged' } }));
  if (demoPurged) console.log('Demo content was purged earlier: not recreating it (use --with-demo to force).');
  const existingDemo = await prisma.business.count({ where: { isDemo: true } });
  if (existingDemo === 0 && !demoPurged) {
    const services = await prisma.service.findMany({ include: { category: true } });
    const materials = await prisma.recyclableMaterial.findMany();
    const districtCenters = new Map(DISTRICTS.map((d) => [d[1], [d[4], d[5]] as [number, number]]));
    const districts = (await prisma.district.findMany({ include: { province: true } })).filter((d) => districtCenters.has(d.slug));
    const weighted = districts.flatMap((d) => (d.province.slug === 'phnom-penh' ? [d, d, d] : [d]));
    const ownerId = userIds['owner@demo.eco-business.local']!;
    const usedSlugs = new Set<string>();
    let n = 0;
    for (const [catSlug] of CATEGORIES) {
      const count = catSlug === 'sustainable-restaurants-cafes' || catSlug === 'recyclers' ? 9 : 6;
      const [prefixes, suffixes] = NAME_PARTS[catSlug]!;
      for (let i = 0; i < count; i++) {
        n++;
        const d = pick(weighted);
        const [clat, clng] = districtCenters.get(d.slug)!;
        let name = `${pick(prefixes)} ${pick(suffixes)}`;
        let slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${d.slug}`.replace(/-+$/, '');
        while (usedSlugs.has(slug)) slug = `${slug}-${n}`;
        usedSlugs.add(slug);
        name = `${name} (Demo)`;
        const status = n % 17 === 0 ? 'SUBMITTED' : n % 23 === 0 ? 'DRAFT' : 'PUBLISHED';
        const cat = categories.get(catSlug)!;
        const catServices = services.filter((s) => s.category?.slug === catSlug);
        const extraCat = rand() < 0.25 ? pick(CATEGORIES.filter((c) => c[0] !== catSlug))[0] : null;
        const hours = [0, 1, 2, 3, 4, 5, 6].map((day) => (day === 0 && rand() < 0.5 ? { dayOfWeek: day, isClosed: true } : { dayOfWeek: day, opensAt: pick(['07:00', '08:00', '09:00']), closesAt: pick(['17:00', '18:00', '20:00', '21:00']), isClosed: false }));
        await prisma.business.create({
          data: {
            slug,
            status,
            isDemo: true,
            isVerified: status === 'PUBLISHED' && rand() < 0.45,
            verifiedAt: null,
            isFeatured: status === 'PUBLISHED' && rand() < 0.12,
            ownerId: n % 11 === 0 || status !== 'PUBLISHED' ? ownerId : null,
            primaryCategoryId: cat.id,
            provinceId: d.provinceId,
            districtId: d.id,
            latitude: new Prisma.Decimal((clat + (rand() - 0.5) * 0.03).toFixed(6)),
            longitude: new Prisma.Decimal((clng + (rand() - 0.5) * 0.03).toFixed(6)),
            phone: `+855 ${pick(['12', '15', '17', '77', '89', '96'])} ${Math.floor(100 + rand() * 899)} ${Math.floor(100 + rand() * 899)}`,
            email: `hello@${slug.slice(0, 30)}.example`,
            website: rand() < 0.5 ? `https://${slug.slice(0, 30)}.example` : null,
            facebook: rand() < 0.7 ? `https://www.facebook.com/${slug.slice(0, 30)}.example` : null,
            telegram: rand() < 0.5 ? `@${slug.replace(/-/g, '_').slice(0, 25)}` : null,
            submittedAt: status !== 'DRAFT' ? new Date() : null,
            publishedAt: status === 'PUBLISHED' ? new Date(Date.now() - Math.floor(rand() * 200) * 86400_000) : null,
            viewCount: status === 'PUBLISHED' ? Math.floor(rand() * 800) : 0,
            translations: {
              create: [
                { locale: 'en', name, description: DESC[catSlug], address: `Street ${Math.floor(1 + rand() * 500)}, ${d.nameEn}, ${d.province.nameEn}` },
                ...(rand() < 0.7 ? [{ locale: 'km' as const, name: `${name.replace(' (Demo)', '')} (សាកល្បង)`, description: DESC_KM[catSlug], address: `ផ្លូវលេខ ${Math.floor(1 + rand() * 500)} ${d.nameKm} ${d.province.nameKm}` }] : []),
              ],
            },
            categories: { create: [{ categoryId: cat.id }, ...(extraCat ? [{ categoryId: categories.get(extraCat)!.id }] : [])] },
            services: { create: pickN(catServices, Math.min(catServices.length, 1 + Math.floor(rand() * 2))).map((s) => ({ serviceId: s.id })) },
            materials: MATERIAL_CATS.has(catSlug) ? { create: pickN(materials, 3 + Math.floor(rand() * 4)).map((m) => ({ materialId: m.id })) } : undefined,
            openingHours: { create: hours },
          },
        });
      }
    }
    console.log(`Created ${n} demo businesses`);
  }

  // ---- demo eco-actions: give demo businesses without any a random, plausible set (dev only)
  const demoWithout = await prisma.business.findMany({ where: { isDemo: true, ecoActions: { none: {} } }, select: { id: true } });
  if (demoWithout.length) {
    const actions = await prisma.ecoAction.findMany({ where: { isActive: true } });
    for (const b of demoWithout) {
      const picked = pickN(actions, 3 + Math.floor(rand() * 10));
      await prisma.businessEcoAction.createMany({ data: picked.map((a) => ({ businessId: b.id, ecoActionId: a.id })), skipDuplicates: true });
    }
    console.log(`Added eco-actions to ${demoWithout.length} demo businesses`);
  }

  // ---- demo content
  if (!demoPurged && (await prisma.article.count({ where: { isDemo: true } })) === 0) {
    const cats = await Promise.all(
      [
        ['recycling', 'Recycling', 'ការកែច្នៃ'],
        ['waste-reduction', 'Waste Reduction', 'ការកាត់បន្ថយសំណល់'],
        ['sustainable-living', 'Sustainable Living', 'ការរស់នៅប្រកបដោយចីរភាព'],
      ].map(([slug, en, km]) => prisma.articleCategory.upsert({ where: { slug: slug! }, create: { slug: slug!, nameEn: en!, nameKm: km! }, update: {} })),
    );
    const articles: { slug: string; type: 'GUIDE' | 'ARTICLE' | 'NEWS' | 'STORY'; cat: number; en: [string, string, string]; km?: [string, string, string] }[] = [
      {
        slug: 'how-to-sort-recyclables-at-home',
        type: 'GUIDE',
        cat: 0,
        en: ['How to sort recyclables at home (Demo)', 'A simple three-bin system that makes recycling easy.', '<p>Start with three containers: <strong>recyclables</strong>, <strong>organic waste</strong> and <strong>everything else</strong>.</p><h2>Recyclables</h2><p>Rinse bottles and cans, flatten cardboard and keep paper dry. Many collectors in Cambodia buy clean PET, aluminium and cardboard.</p><h2>Organic waste</h2><p>Food scraps can be composted at home or collected by composting services.</p><p><em>This is demonstration content.</em></p>'],
        km: ['របៀបញែកវត្ថុកែច្នៃនៅផ្ទះ (សាកល្បង)', 'ប្រព័ន្ធធុងបីដែលធ្វើឱ្យការកែច្នៃងាយស្រួល។', '<p>ចាប់ផ្តើមជាមួយធុងបី៖ <strong>វត្ថុកែច្នៃ</strong> <strong>សំណល់សរីរាង្គ</strong> និង<strong>សំណល់ផ្សេងទៀត</strong>។</p><p><em>នេះជាខ្លឹមសារសាកល្បង។</em></p>'],
      },
      {
        slug: 'five-ways-to-refuse-single-use-plastic',
        type: 'ARTICLE',
        cat: 1,
        en: ['Five ways to refuse single-use plastic (Demo)', 'Small daily habits that add up over a year.', '<ol><li>Carry a reusable bottle and use refill stations.</li><li>Keep a foldable bag in your motorbike seat.</li><li>Say "no straw, please" — <em>ot yok bampong</em>.</li><li>Bring your own cup for iced coffee.</li><li>Choose cafes listed in the directory.</li></ol><p><em>This is demonstration content.</em></p>'],
        km: ['វិធីប្រាំយ៉ាងដើម្បីបដិសេធប្លាស្ទិកប្រើតែម្តង (សាកល្បង)', 'ទម្លាប់តូចៗប្រចាំថ្ងៃ ដែលបង្កើតភាពខុសគ្នាក្នុងមួយឆ្នាំ។', '<p>យកដបប្រើឡើងវិញ ថង់បត់ និងកែវផ្ទាល់ខ្លួនជាប់ខ្លួន។</p><p><em>នេះជាខ្លឹមសារសាកល្បង។</em></p>'],
      },
      {
        slug: 'repair-before-you-replace',
        type: 'ARTICLE',
        cat: 2,
        en: ['Repair before you replace (Demo)', 'Why repair shops are one of the most effective ways to cut waste.', '<p>Extending the life of a phone, fan or pair of shoes avoids the waste and the resources needed to make a new one.</p><p>Use the directory to find a repair shop near you.</p><p><em>This is demonstration content.</em></p>'],
      },
      {
        slug: 'composting-in-a-small-space',
        type: 'GUIDE',
        cat: 1,
        en: ['Composting in a small space (Demo)', 'Turn kitchen scraps into soil — even in an apartment.', '<p>A ventilated bucket with a lid, a layer of dry leaves or cardboard and regular mixing is all you need to start.</p><p><em>This is demonstration content.</em></p>'],
      },
      {
        slug: 'new-refill-stations-demo-news',
        type: 'NEWS',
        cat: 2,
        en: ['More refill stations join the directory (Demo)', 'Find a place to refill your bottle on the map.', '<p>Several new water refill stations have been added to the map this month.</p><p><em>This is demonstration content.</em></p>'],
      },
      {
        slug: 'story-a-cafe-without-straws',
        type: 'STORY',
        cat: 2,
        en: ['Business story: a cafe without straws (Demo)', 'How one cafe replaced plastic straws and cups.', '<p>A fictional cafe owner shares how customers responded to a bring-your-own-cup discount.</p><p><em>This is demonstration content.</em></p>'],
      },
    ];
    const adminId = userIds['admin@demo.eco-business.local'];
    for (const [i, a] of articles.entries()) {
      await prisma.article.create({
        data: {
          slug: a.slug,
          type: a.type,
          status: 'PUBLISHED',
          isDemo: true,
          categoryId: cats[a.cat]!.id,
          authorId: adminId,
          publishedAt: new Date(Date.now() - i * 5 * 86400_000),
          permissionStatus: 'OWNED',
          translations: {
            create: [
              { locale: 'en', title: a.en[0], excerpt: a.en[1], body: a.en[2] },
              ...(a.km ? [{ locale: 'km' as const, title: a.km[0], excerpt: a.km[1], body: a.km[2] }] : []),
            ],
          },
        },
      });
    }
    const day = 86400_000;
    await prisma.event.createMany({
      data: [
        { slug: 'riverside-clean-up-demo', titleEn: 'Riverside clean-up (Demo)', titleKm: 'ការសម្អាតមាត់ទន្លេ (សាកល្បង)', descriptionEn: 'Join volunteers for a morning clean-up. Gloves and bags provided.', startsAt: new Date(Date.now() + 10 * day), location: 'Sisowath Quay, Phnom Penh', status: 'PUBLISHED', isDemo: true },
        { slug: 'repair-cafe-demo', titleEn: 'Repair cafe (Demo)', titleKm: 'កាហ្វេជួសជុល (សាកល្បង)', descriptionEn: 'Bring broken items and learn to fix them with volunteer repairers.', startsAt: new Date(Date.now() + 24 * day), location: 'Siem Reap', status: 'PUBLISHED', isDemo: true },
        { slug: 'zero-waste-market-demo', titleEn: 'Zero-waste market (Demo)', descriptionEn: 'Local producers selling package-free goods.', startsAt: new Date(Date.now() - 20 * day), location: 'Battambang', status: 'PUBLISHED', isDemo: true },
      ],
    });
  }

  console.log('Seed complete.');
  console.log(`Demo accounts (development only) use password: ${password}`);
  demoUsers.forEach(([email, , rs]) => console.log(`  ${email.padEnd(40)} ${rs.join(', ')}`));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
