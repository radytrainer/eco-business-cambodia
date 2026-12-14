/**
 * Imports the snapshot of the old eco-business-cambodia.com site (Softr + Airtable) into the new database.
 *
 *   pnpm --filter @eco/api import:old-site --actor admin@example.org            # dry run: report only
 *   pnpm --filter @eco/api import:old-site --actor admin@example.org --commit   # write
 *
 * The snapshot is made by scripts/legacy-harvest (see docs/database/old-site-import.md). It is idempotent:
 * every record is keyed by its Airtable record id, so re-running only adds what is new.
 *
 * Kept out on purpose: contact names/emails/roles, admin notes, form comments and other internal fields.
 */
import 'dotenv/config';
import { existsSync, readFileSync } from 'fs';
import { extname, join, resolve } from 'path';
import { PrismaClient, type ArticleType, type EcoActionGroup, type PermissionStatus, type Prisma } from '@prisma/client';
import sharp from 'sharp';
import { slugify } from '../businesses/business.mapper';
import { StorageService } from '../media/storage.service';

export const SOURCE_SYSTEM = 'eco-business-cambodia.com';
const SITE = 'https://www.eco-business-cambodia.com';

// ---------------------------------------------------------------- helpers (pure, unit-tested)

type Fields = Record<string, unknown>;
interface Rec { id: string; fields: Fields; createdTime?: string }

export const norm = (s: unknown) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/&amp;/g, '&')
    .replace(/\(demo\)|\(.*?\)/g, '')
    .replace(/[^a-z0-9]/g, '');

/**
 * Key for "is this the same place?" when merging duplicates. Unlike `norm` it keeps text in brackets
 * ("PTT Gas Station (Maeda)" is not "PTT Gas Station (C7 Hanoi)") and Khmer letters (Khmer-only names
 * used to collapse to an empty key and merge with each other).
 */
export const nameKey = (s: unknown) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/&amp;/g, '&')
    .replace(/\(demo\)/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '');

export const normFacebook = (u: unknown) => {
  const m = String(u ?? '').toLowerCase().match(/facebook\.com\/(?:pg\/|pages\/)?([^/?#\s]+)/);
  return m ? m[1].replace(/[^a-z0-9.]/g, '') : '';
};

/** Decodes the HTML entities found in the old data (e.g. "PTT &amp; Café" → "PTT & Café"). */
export const decodeEntities = (s: string): string =>
  s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(quot|apos|#39|lt|gt|nbsp);/g, (m) => ({ '&quot;': '"', '&apos;': "'", '&#39;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' })[m] ?? m)
    .replace(/&amp;/g, '&');

export const text = (v: unknown): string => {
  if (v == null) return '';
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' && x && 'label' in x ? (x as { label: string }).label : String(x))).join(', ');
  if (typeof v === 'object' && 'label' in (v as object)) return (v as { label: string }).label;
  return decodeEntities(String(v)).trim();
};

export const list = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.map((x) => text(x)).filter(Boolean);
  return text(v).split(/\s*,\s*/).filter(Boolean);
};

export const isPublished = (f: Fields) => {
  const p = f['Publish?'];
  return p === true || p === 'checked';
};

export const toUrl = (v: unknown) => {
  const s = text(v).split(/\s+/)[0]?.trim();
  if (!s) return undefined;
  const u = /^https?:\/\//i.test(s) ? s : `https://${s.replace(/^\/+/, '')}`;
  try {
    return new URL(u).toString().slice(0, 500);
  } catch {
    return undefined;
  }
};

/** Old "City" values → province slug (Kampot & Kep is split by coordinates). */
export function provinceFor(city: string, lat?: number, lng?: number): string {
  const c = city.toLowerCase();
  if (c.includes('phnom penh')) return 'phnom-penh';
  if (c.includes('siem reap')) return 'siem-reap';
  if (c.includes('battambang')) return 'battambang';
  if (c.includes('kampot') && c.includes('kep')) return lat != null && lng != null && Math.hypot(lat - 10.483, lng - 104.316) < Math.hypot(lat - 10.61, lng - 104.181) ? 'kep' : 'kampot';
  if (c.includes('kampot')) return 'kampot';
  if (c.includes('kep')) return 'kep';
  if (c.includes('mondulkiri')) return 'mondulkiri';
  if (c.includes('kratie')) return 'kratie';
  if (c.includes('sihanouk')) return 'preah-sihanouk';
  if (c.includes('chnang') || c.includes('chhnang')) return 'kampong-chhnang';
  if (c.includes('koh kong')) return 'koh-kong';
  return 'phnom-penh';
}

/** Province centre, used only when nothing better is known (the listing then waits for review). */
export const PROVINCE_CENTRE: Record<string, [number, number]> = {
  'phnom-penh': [11.5564, 104.9282], 'siem-reap': [13.3633, 103.856], battambang: [13.0957, 103.2022], kampot: [10.6104, 104.1815],
  kep: [10.4829, 104.3167], mondulkiri: [12.455, 107.188], kratie: [12.4881, 106.0188], 'preah-sihanouk': [10.6253, 103.5234],
  'kampong-chhnang': [12.25, 104.6667], 'koh-kong': [11.6175, 102.9849],
};

/** Old article topics folded into a few readable categories (first match in this order wins). */
export const TOPIC_CATEGORIES: { slug: string; en: string; km: string; topics: RegExp }[] = [
  { slug: 'cambodia-southeast-asia', en: 'Cambodia & Southeast Asia', km: 'កម្ពុជា និងអាស៊ីអាគ្នេយ៍', topics: /^(cambodia|sea)$/i },
  { slug: 'plastic-pollution', en: 'Plastic pollution', km: 'ការបំពុលប្លាស្ទិក', topics: /plastic|packaging|marine|petrochemical|oxi-degradable|reusable|zero waste|bans/i },
  { slug: 'health-chemicals', en: 'Health & chemicals', km: 'សុខភាព និងសារធាតុគីមី', topics: /health|chemical|toxin|edc|pfas|bpa|phthalate|pesticide|covid|air pollution/i },
  { slug: 'climate-energy', en: 'Climate & energy', km: 'អាកាសធាតុ និងថាមពល', topics: /climate|warming|sea level|energy|fossil|carbon|greenhouse|glacier|disaster/i },
  { slug: 'recycling', en: 'Recycling', km: 'ការកែច្នៃ', topics: /recycl|landfill|waste|incinerat|compost/i },
  { slug: 'nature-water', en: 'Nature & water', km: 'ធម្មជាតិ និងទឹក', topics: /biodiversity|water|deforest|food insecurity/i },
  { slug: 'business-responsibility', en: 'Business & responsibility', km: 'អាជីវកម្ម និងការទទួលខុសត្រូវ', topics: /responsib|green washing|consumer|sustainable example|tourism|repair|justice|community/i },
];
export function topicCategory(topics: string[]): string | undefined {
  for (const c of TOPIC_CATEGORIES) if (topics.some((t) => c.topics.test(t.trim()))) return c.slug;
  return undefined;
}

/**
 * Old eco-action fields → group in the new model. Amenities (pool, spa…) are not eco-actions and are skipped.
 * `[multi-select field with English names, linked field whose "Name #2" lookup holds the Khmer names]`.
 */
export const ECO_FIELDS: { field: string; khmerOf: string; group: (en: string) => EcoActionGroup }[] = [
  { field: 'R/H/B - Recycling', khmerOf: 'R/H/B - Recycling EN', group: () => 'WASTE' },
  { field: 'R/H/B Staff', khmerOf: 'R/H/B - Staff EN', group: () => 'PLASTIC' },
  { field: 'R/H/B - Community', khmerOf: 'R/H/B - Community EN', group: () => 'COMMUNITY' },
  { field: 'R/H/B - Staff Sustainability Training', khmerOf: 'R/H/B - Staff train EN', group: () => 'COMMUNITY' },
  { field: 'Restaurants - Take Away', khmerOf: 'Res - Takeaway EN', group: () => 'TAKEAWAY' },
  { field: 'Restaurants - Straws', khmerOf: 'Res - Straw EN', group: () => 'DINING' },
  { field: 'Restaurants - Dine In', khmerOf: 'Res - DineIn EN', group: (en) => (/water/i.test(en) && !/bottle/i.test(en) ? 'WATER' : /bottle/i.test(en) ? 'PLASTIC' : 'DINING') },
  { field: 'Restaurants - BYOC Discounts', khmerOf: 'Res - BYOC Dis EN', group: () => 'TAKEAWAY' },
  { field: 'Restaurants - Menu', khmerOf: 'Res - Menu EN', group: () => 'COMMUNITY' },
  { field: 'Restaurants - Food Waste', khmerOf: 'Res - FoodWaste EN', group: () => 'WASTE' },
  { field: 'Restaurants - Energ & Water', khmerOf: 'Res - Energ & W EN', group: (en) => (/water/i.test(en) ? 'WATER' : 'ENERGY') },
  { field: 'Hotel - Energy & Water', khmerOf: 'Hotel - E&W EN', group: (en) => (/water/i.test(en) ? 'WATER' : 'ENERGY') },
  { field: 'Hotel - Rooms', khmerOf: 'Hotel - Rooms English', group: (en) => (/fan|ac\b/i.test(en) ? 'ENERGY' : /linen|sheet/i.test(en) ? 'WATER' : /bottle/i.test(en) ? 'PLASTIC' : 'ROOMS') },
  { field: 'Hotels - Tours', khmerOf: 'Hotel - Tours EN', group: (en) => (/etiquette|child/i.test(en) ? 'COMMUNITY' : /lunch|container/i.test(en) ? 'TAKEAWAY' : 'DINING') },
  { field: 'Biz - Products', khmerOf: 'Biz - Product EN', group: () => 'PRODUCTS' },
  { field: 'Biz - Production', khmerOf: 'Biz - Production EN', group: (en) => (/waste|repair/i.test(en) ? 'WASTE' : 'COMMUNITY') },
];

/** Old wording that matches an eco-action the new site already has (keeps one entry per idea). */
export const ECO_ALIASES: Record<string, string> = {
  'we recycle our glass': 'recycle-glass',
  'we recycle paper': 'recycle-paper',
  'we recycle batteries': 'recycle-batteries',
  'we discourage single use plastics in our business': 'discourage-single-use',
  'we organise clean ups around our property': 'community-clean-ups',
  'no plastic straws': 'no-plastic-straws',
  'no plastic water bottles': 'no-plastic-bottles',
  'refillable soap/shampoo': 'refillable-toiletries',
  'fans provided': 'fans-provided',
  'low energy ac': 'low-energy-ac',
  'low energy bulbs (public areas)': 'low-energy-lighting',
  'solar panels': 'solar-power',
  'partial solar energy': 'solar-power',
  'water saving showers': 'water-saving-showers',
  'water saving toilets': 'water-saving-toilets',
  'low water landscaping': 'low-water-landscaping',
  'free filtered water': 'free-water-refills',
  'free water refills in public areas': 'free-water-refills',
  'opt out of daily sheet/linen washing': 'linen-reuse',
  'we compost on site': 'food-waste-composting',
  'food waste sent to composter': 'food-waste-composting',
  'formal staff sustainability training - recurrent': 'staff-training-formal',
  'formal staff sustainability training - 1 time': 'staff-training-formal',
  'in house staff sustainability training - recurrent': 'staff-training-inhouse',
  'in house staff sustainability training - 1 time': 'staff-training-inhouse',
  'we use local inputs whenever possible': 'local-sourcing',
  // Merged on 2026-12-12 (src/cli/merge-eco-actions.ts): duplicates of one practice.
  'electric delivery vehicles': 'old-we-use-electric-vehicles',
  'we offer reusable delivery containers': 'old-we-provide-reusable-delivery-containers',
  'cans/cardboard given to edjai': 'recycle-cans-cardboard',
  'cans/cardboard sold to edjai': 'recycle-cans-cardboard',
};
/** "Free Tap Water" → "Free tap water"; keeps abbreviations (AC, LED, NGOs) and names (Edjai, Child Safe). */
const KEEP_WORDS = new Set(['Edjai', 'Child', 'Safe', 'Cambodia', 'Khmer']);
export function sentenceCase(s: string): string {
  return s
    .trim()
    .split(/(\s+)/)
    .map((w, i) => {
      if (/^\s+$/.test(w)) return ' ';
      const core = w.replace(/[^A-Za-z0-9]/g, '');
      if (core && core !== 'NO' && /^[A-Z0-9]{2,}s?$/.test(core)) return w; // AC, LED, NGOs
      if (KEEP_WORDS.has(core)) return w;
      const lower = w.toLowerCase();
      return i === 0 ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
    })
    .join('');
}
export const ecoKey = (en: string) => en.replace(/​/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

const STOP = new Set(['the', 'and', 'cafe', 'café', 'coffee', 'restaurant', 'hotel', 'resort', 'bar', 'shop', 'phnom', 'penh', 'siem', 'reap', 'kampot', 'cambodia', 'pp', 'by', 'of', 'co', 'ltd']);
export const words = (s: string) => new Set(String(s).toLowerCase().normalize('NFKD').replace(/\(.*?\)/g, ' ').split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)));

/** Fuzzy name match against map pins: exact normalised name, one name containing the other, then word overlap. */
export function findPin<T extends { name: string }>(name: string, pins: T[], used: Set<T>): T | undefined {
  const n = norm(name);
  if (n.length < 3) return undefined;
  const free = pins.filter((p) => !used.has(p));
  const exact = free.find((p) => norm(p.name) === n);
  if (exact) return exact;
  const contains = n.length >= 6 ? free.find((p) => { const m = norm(p.name); return m.length >= 6 && (m.includes(n) || n.includes(m)); }) : undefined;
  if (contains) return contains;
  const a = words(name);
  if (!a.size) return undefined;
  let best: { p: T; score: number } | undefined;
  for (const p of free) {
    const b = words(p.name);
    if (!b.size) continue;
    const shared = [...a].filter((w) => b.has(w)).length;
    const score = shared / Math.min(a.size, b.size); // overlap coefficient
    if (shared >= 1 && score >= 0.75 && (shared >= 2 || Math.min(a.size, b.size) === 1) && (!best || score > best.score)) best = { p, score };
  }
  return best?.p;
}

// ---------------------------------------------------------------- snapshot loading

interface Pin { folder: string; name: string; lat: number; lng: number; facebook: string; neighborhood?: string; phone?: string; email?: string; website?: string }

function loadPins(kml: string): Pin[] {
  const pins: Pin[] = [];
  for (const folder of kml.matchAll(/<Folder>([\s\S]*?)<\/Folder>/g)) {
    const fname = (folder[1].match(/<name>([^<]*)/) ?? [])[1]?.trim() ?? '';
    for (const p of folder[1].matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)) {
      const body = p[1];
      const get = (k: string) => (body.match(new RegExp(`<Data name="${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}">\\s*<value>([\\s\\S]*?)</value>`)) ?? [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, '').trim();
      const name = decodeEntities((body.match(/<name>([\s\S]*?)<\/name>/) ?? [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, '') ?? '').trim();
      // Most pins have <Point>; the recyclers layer only has "<address>lat lng</address>" (and swapped column labels).
      const c = body.match(/<coordinates>\s*([-\d.]+),([-\d.]+)/);
      const a = body.match(/<address>\s*([-\d.]+)[\s,]+([-\d.]+)\s*<\/address>/);
      let lat: number | undefined, lng: number | undefined;
      if (c) [lng, lat] = [+c[1], +c[2]];
      else if (a) { const x = +a[1], y = +a[2]; [lat, lng] = x < y ? [x, y] : [y, x]; }
      if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng) || !name) continue;
      pins.push({
        folder: fname, name, lng, lat,
        facebook: normFacebook(get('Facebook Page') ?? get('Facebook Link')),
        neighborhood: get('Neighborhood (pp only)') ?? get('Area of City'),
        phone: get('Contact No.'), email: get('Contact email'), website: get('Website'),
      });
    }
  }
  return pins;
}

class Snapshot {
  constructor(readonly dir: string) {}
  raw<T = Rec[]>(name: string): T {
    return JSON.parse(readFileSync(join(this.dir, 'raw', name), 'utf8')) as T;
  }
  has(name: string) {
    return existsSync(join(this.dir, 'raw', name));
  }
  /** Downloaded image files for a record field, in order. */
  media(recId: string, field: string): string[] {
    const prefix = `${recId}__${field.replace(/[^a-z0-9]/gi, '_')}__`;
    return Object.keys(this.manifest)
      .filter((k) => k.startsWith(prefix) && !this.manifest[k].error)
      .sort((a, b) => Number(a.slice(prefix.length).split('.')[0]) - Number(b.slice(prefix.length).split('.')[0]))
      .map((k) => join(this.dir, 'media', k));
  }
  private _m?: Record<string, { error?: string }>;
  get manifest() {
    return (this._m ??= this.has('media-manifest.json') ? this.raw<Record<string, { error?: string }>>('media-manifest.json') : {});
  }
}

// ---------------------------------------------------------------- import

interface Opts { actorId: string; commit: boolean; permission: PermissionStatus; license: string; images: boolean }
interface Report { businesses: { created: number; skipped: number; merged?: number; approximate: string[]; byCategory: Record<string, number> }; content: Record<string, { created: number; skipped: number }>; ecoActions: { created: number; reused: number }; images: number; warnings: string[] }

const argv = process.argv.slice(2);
const arg = (k: string) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const flag = (k: string) => argv.includes(`--${k}`);

async function main() {
  const actorEmail = arg('actor');
  if (!actorEmail) throw new Error('--actor <admin email> is required');
  const dir = resolve(arg('dir') ?? resolve(__dirname, '../../../../data/legacy-snapshot'));
  if (!existsSync(join(dir, 'raw', 'business-details.json'))) throw new Error(`No snapshot in ${dir}. Run scripts/legacy-harvest first.`);
  const only = new Set((arg('only') ?? 'businesses,resources,articles,videos,infographics,diy,organisations').split(','));
  const prisma = new PrismaClient();
  const storage = new StorageService();
  const snap = new Snapshot(dir);
  const report: Report = { businesses: { created: 0, skipped: 0, approximate: [], byCategory: {} }, content: {}, ecoActions: { created: 0, reused: 0 }, images: 0, warnings: [] };
  try {
    const actor = await prisma.user.findFirst({ where: { email: actorEmail.toLowerCase(), deletedAt: null, status: 'ACTIVE', roles: { some: { role: { key: { in: ['ADMIN', 'SUPER_ADMIN'] } } } } } });
    if (!actor) throw new Error(`${actorEmail} is not an active ADMIN or SUPER_ADMIN`);
    const o: Opts = {
      actorId: actor.id,
      commit: flag('commit'),
      permission: (arg('permission') ?? 'LICENSED') as PermissionStatus,
      license: arg('license') ?? 'Owner permission to migrate eco-business-cambodia.com content (confirmed by project lead, 2026-12-12)',
      images: !flag('no-images'),
    };
    if (!['OWNED', 'TRANSFERRED', 'LICENSED'].includes(o.permission)) throw new Error('--permission must be OWNED, TRANSFERRED or LICENSED');

    const ctx = await context(prisma, snap, o, storage, report);
    if (only.has('businesses')) await importBusinesses(ctx);
    if (only.has('resources')) await importResources(ctx);
    if (only.has('articles')) await importArticles(ctx);
    if (only.has('videos')) await importVideos(ctx);
    if (only.has('infographics')) await importInfographics(ctx);
    if (only.has('diy')) await importDiy(ctx);
    if (only.has('organisations')) await importOrganisations(ctx);

    console.log(`\nOld-site import (${o.commit ? 'commit' : 'dry run'}) from ${dir}`);
    console.log(`  businesses created   ${report.businesses.created}  (already there: ${report.businesses.skipped})`);
    for (const [k, n] of Object.entries(report.businesses.byCategory)) console.log(`      ${k.padEnd(32)} ${n}`);
    console.log(`  merged duplicates    ${report.businesses.merged ?? 0}`);
    console.log(`  location approximate ${report.businesses.approximate.length} (status SUBMITTED, set the pin in moderation)`);
    console.log(`  eco-actions          ${report.ecoActions.created} new, ${report.ecoActions.reused} matched existing`);
    for (const [k, v] of Object.entries(report.content)) console.log(`  ${k.padEnd(20)} ${v.created} created (already there: ${v.skipped})`);
    console.log(`  images stored        ${report.images}`);
    if (report.warnings.length) console.log(`\nWarnings:\n  ${report.warnings.slice(0, 40).join('\n  ')}${report.warnings.length > 40 ? `\n  … ${report.warnings.length - 40} more` : ''}`);
    const out = arg('report');
    if (out) (await import('fs')).writeFileSync(out, JSON.stringify(report, null, 2));
    if (!o.commit) console.log('\nDry run only: nothing was written. Re-run with --commit.');
  } finally {
    await prisma.$disconnect();
  }
}

type Ctx = Awaited<ReturnType<typeof context>>;

async function context(prisma: PrismaClient, snap: Snapshot, o: Opts, storage: StorageService, report: Report) {
  const provinces = new Map((await prisma.province.findMany({ include: { districts: true } })).map((p) => [p.slug, p]));
  const categories = new Map((await prisma.category.findMany()).map((c) => [c.slug, c]));
  const pins = snap.has('map.kml') ? loadPins(readFileSync(join(snap.dir, 'raw', 'map.kml'), 'utf8')) : [];
  const resolved = snap.has('resolved-links.json') ? snap.raw<Record<string, { lat?: number; lng?: number }>>('resolved-links.json') : {};
  const usedPins = new Set<Pin>();
  const existing = new Set((await prisma.migrationRecord.findMany({ where: { sourceSystem: SOURCE_SYSTEM }, select: { sourceId: true } })).map((m) => m.sourceId));

  /** Stores one downloaded image (max 1600px, WebP) with its provenance. */
  async function image(file: string | undefined, alt: string, sourcePage: string, author: string): Promise<string | undefined> {
    if (!file || !o.images || !o.commit) return undefined;
    try {
      const img = sharp(readFileSync(file), { failOn: 'none' }).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true });
      const { data, info } = await img.webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
      const key = `legacy/${file.split(/[\\/]/).pop()!.replace(extname(file), '')}.webp`;
      const url = await storage.put(key, data, 'image/webp');
      const m = await prisma.mediaFile.upsert({
        where: { storageKey: key },
        create: { storageKey: key, url, mimeType: 'image/webp', sizeBytes: data.length, width: info.width, height: info.height, altText: alt.slice(0, 300), uploadedById: o.actorId, sourceAuthor: author.slice(0, 200), sourceUrl: sourcePage.slice(0, 600), license: o.license.slice(0, 200), permissionStatus: o.permission },
        update: {},
      });
      report.images++;
      return m.id;
    } catch (e) {
      report.warnings.push(`image ${file.split(/[\\/]/).pop()}: ${(e as Error).message}`);
      return undefined;
    }
  }

  /** PDFs (some infographics) are kept as downloads instead of images. */
  async function pdf(file: string): Promise<string | undefined> {
    if (!o.commit) return undefined;
    const key = `legacy/${file.split(/[\\/]/).pop()}`;
    return storage.put(key, readFileSync(file), 'application/pdf');
  }

  async function record(tx: Prisma.TransactionClient, table: string, sourceId: string, entityType: string, entityId: string, author: string, notes?: string) {
    await tx.migrationRecord.create({ data: { sourceSystem: SOURCE_SYSTEM, sourceTable: table, sourceId, entityType, entityId, permissionStatus: o.permission, originalAuthor: author.slice(0, 200), license: o.license.slice(0, 200), notes: notes?.slice(0, 1000), migratedById: o.actorId } });
  }

  const byName = new Map<string, Twin[]>();
  for (const b of await prisma.business.findMany({ where: { sourceSystem: SOURCE_SYSTEM, deletedAt: null }, select: { id: true, province: { select: { slug: true } }, translations: { where: { locale: 'en' }, select: { name: true } } } })) {
    if (b.translations[0]) addTwin(byName, b.translations[0].name.replace(BATTERY_SUFFIX, ''), { id: b.id, province: b.province.slug });
  }
  return { pdf, prisma, snap, o, report, byName, provinces, categories, pins, resolved, usedPins, existing, image, record };
}

/** A listing already created in this run or an earlier one, that a later record of the same place merges into. */
export interface Twin { id?: string; province: string }
export const BATTERY_SUFFIX = / – battery drop-off$/;
function addTwin(map: Map<string, Twin[]>, name: string, t: Twin) {
  const k = nameKey(name);
  if (k) map.set(k, [...(map.get(k) ?? []), t]);
}
/** Same name (brackets and Khmer included) and the same province; a record without a city matches any province. */
export function findTwin(map: Map<string, Twin[]>, name: string, city: string): Twin | undefined {
  const all = map.get(nameKey(name)) ?? [];
  return city.trim() ? all.find((t) => t.province === provinceFor(city)) : all[0];
}

async function uniqueSlug(exists: (slug: string) => Promise<boolean>, base: string) {
  const b = (base || 'item').slice(0, 140);
  for (let i = 0; i < 50; i++) {
    const s = i === 0 ? b : `${b}-${i + 1}`;
    if (!(await exists(s))) return s;
  }
  return `${b}-${Date.now().toString(36)}`;
}

/** District centres (same values as prisma/seed.ts), used to pick the nearest district for a pin. */
export const DISTRICT_CENTRE: Record<string, [number, number]> = {
  'chamkar-mon': [11.548, 104.924],
  'doun-penh': [11.574, 104.922],
  'prampir-makara': [11.566, 104.907],
  'tuol-kouk': [11.584, 104.898],
  'boeng-keng-kang': [11.552, 104.927],
  'sen-sok': [11.6, 104.88],
  'chroy-changvar': [11.6, 104.94],
  'mean-chey': [11.52, 104.92],
  'russey-keo': [11.62, 104.9],
  'chbar-ampov': [11.53, 104.95],
  'siem-reap-city': [13.362, 103.86],
  'battambang-city': [13.095, 103.202],
  'sihanoukville-city': [10.627, 103.522],
  'kampot-city': [10.61, 104.181],
  'kep-city': [10.483, 104.316],
  'takhmao': [11.483, 104.947],
  'kampong-cham-city': [11.993, 105.46],
  'kratie-city': [12.488, 106.019],
};

export function nearestDistrict(province: { districts: { id: string; slug: string }[] }, lat: number, lng: number) {
  let best: { id: string; d: number } | undefined;
  for (const d of province.districts) {
    const c = DISTRICT_CENTRE[d.slug];
    if (!c) continue;
    const [la, lo] = c;
    const dist = Math.hypot(la - lat, lo - lng);
    if (!best || dist < best.d) best = { id: d.id, d: dist };
  }
  return best && best.d < 0.03 ? best.id : undefined; // ~3 km
}

// ---------------------------------------------------------------- eco-actions

async function ecoActionIndex(ctx: Ctx, details: Rec[]) {
  const { prisma, o, report } = ctx;
  // English → Khmer, by majority vote over records where both lists line up.
  const khmer = new Map<string, Map<string, number>>();
  const groupOf = new Map<string, EcoActionGroup>();
  const order = new Map<string, number>();
  ECO_FIELDS.forEach((ef, fi) => {
    for (const r of details) {
      const en = list(r.fields[ef.field]);
      const km = (r.fields[`Name #2 (from ${ef.khmerOf})`] as string[] | undefined) ?? [];
      en.forEach((e, i) => {
        const k = ecoKey(e);
        groupOf.set(k, ef.group(e));
        if (!order.has(k)) order.set(k, fi * 100 + i);
        if (en.length === km.length && km[i]) {
          const m = khmer.get(k) ?? new Map<string, number>();
          m.set(km[i].trim(), (m.get(km[i].trim()) ?? 0) + 1);
          khmer.set(k, m);
        }
      });
    }
  });
  const display = new Map<string, string>();
  for (const r of details) for (const ef of ECO_FIELDS) for (const e of list(r.fields[ef.field])) if (!display.has(ecoKey(e))) display.set(ecoKey(e), e.replace(/​/g, '').replace(/\s+/g, ' ').trim());

  const bySlug = new Map((await prisma.ecoAction.findMany()).map((a) => [a.slug, a]));
  const idOf = new Map<string, string>();
  for (const [k, group] of groupOf) {
    const slug = ECO_ALIASES[k] ?? `old-${slugify(k)}`.slice(0, 80);
    let a = bySlug.get(slug);
    if (a) report.ecoActions.reused++;
    else {
      const km = [...(khmer.get(k) ?? new Map()).entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? display.get(k)!;
      report.ecoActions.created++;
      if (o.commit) {
        a = await prisma.ecoAction.create({ data: { slug, nameEn: sentenceCase(display.get(k)!).slice(0, 160), nameKm: km.slice(0, 160), group, sortOrder: 100 + (order.get(k) ?? 0), isActive: true } });
        bySlug.set(slug, a);
      }
    }
    if (a) idOf.set(k, a.id);
  }
  return (r: Rec) => [...new Set(ECO_FIELDS.flatMap((ef) => list(r.fields[ef.field]).map((e) => idOf.get(ecoKey(e))).filter((x): x is string => !!x)))];
}

// ---------------------------------------------------------------- businesses

interface BizInput {
  sourceTable: string; rec: Rec; nameEn: string; descEn?: string; descKm?: string; categorySlugs: string[]; city: string;
  facebook?: string; website?: string; phone?: string; mapLink?: string; pinFolders: RegExp; ecoActionIds?: string[];
  logo?: string; covers?: string[]; createdAt?: string; fixedPin?: Pin;
  /** Name used to find a listing of the same place (defaults to nameEn). */
  mergeName?: string;
}

async function createBusiness(ctx: Ctx, b: BizInput) {
  const { prisma, o, report, provinces, categories, pins, resolved, usedPins, existing } = ctx;
  if (existing.has(b.rec.id)) return void report.businesses.skipped++;
  // The same place listed in two old tables (e.g. an eco-business that is also a recycler) becomes one listing.
  // Battery points from the old map are matched on the place's own name (without " – battery drop-off").
  const twin = findTwin(ctx.byName, (b.mergeName ?? b.nameEn).replace(BATTERY_SUFFIX, ''), b.city);
  if (twin) {
    report.businesses.merged = (report.businesses.merged ?? 0) + 1;
    if (!o.commit || !twin.id) return;
    const extra = b.categorySlugs.map((x) => categories.get(x)).filter((c): c is NonNullable<typeof c> => !!c);
    await prisma.$transaction(async (tx) => {
      await tx.businessCategory.createMany({ data: extra.map((c) => ({ businessId: twin.id!, categoryId: c.id })), skipDuplicates: true });
      if (b.descEn) {
        const t = await tx.businessTranslation.findFirst({ where: { businessId: twin.id!, locale: 'en' } });
        if (t && !(t.description ?? '').includes(b.descEn)) await tx.businessTranslation.update({ where: { id: t.id }, data: { description: [t.description, b.descEn].filter(Boolean).join('\n\n') } });
      }
      await ctx.record(tx, b.sourceTable, b.rec.id, 'business', twin.id!, b.nameEn, 'Merged into the listing from another old table');
    });
    return;
  }
  // Location: map pin (by Facebook page, then name) → resolved Google Maps link → province centre.
  const candidates = pins.filter((p) => b.pinFolders.test(p.folder));
  const fb = normFacebook(b.facebook);
  const exactName = norm(b.nameEn);
  let pin = b.fixedPin ?? pins.find((p) => norm(p.name) === exactName && b.pinFolders.test(p.folder)) ?? (fb ? candidates.find((p) => p.facebook === fb && !usedPins.has(p)) : undefined);
  pin ??= findPin(b.nameEn, candidates, usedPins);
  if (!pin && fb) pin = pins.find((p) => p.facebook === fb && !usedPins.has(p));
  pin ??= findPin(b.nameEn, pins.filter((p) => !/battery/i.test(p.folder)), usedPins);
  let lat = pin?.lat, lng = pin?.lng;
  if (lat == null && b.mapLink) { const r = resolved[b.mapLink.trim()]; if (r?.lat) { lat = r.lat; lng = r.lng; } }
  if (pin) usedPins.add(pin);
  const inCambodia = lat != null && lng != null && lat > 9.5 && lat < 14.8 && lng > 102.2 && lng < 107.8;
  const provinceSlug = provinceFor(b.city, inCambodia ? lat : undefined, inCambodia ? lng : undefined);
  const province = provinces.get(provinceSlug)!;
  const approximate = !inCambodia;
  if (approximate) { [lat, lng] = PROVINCE_CENTRE[provinceSlug] ?? PROVINCE_CENTRE['phnom-penh']; report.businesses.approximate.push(`${b.nameEn} (${b.sourceTable})`); }
  const cats = b.categorySlugs.map((s) => categories.get(s)).filter((c): c is NonNullable<typeof c> => !!c);
  if (!cats.length) return void report.warnings.push(`${b.nameEn}: no category`);
  report.businesses.byCategory[cats[0].slug] = (report.businesses.byCategory[cats[0].slug] ?? 0) + 1;
  report.businesses.created++;
  const entry: Twin = { province: provinceSlug };
  addTwin(ctx.byName, b.nameEn.replace(BATTERY_SUFFIX, ''), entry);
  if (!o.commit) return;

  const sourcePage = `${SITE}/item-detail-businesses?recordId=${b.rec.id}`;
  const logoId = await ctx.image(b.logo, `${b.nameEn} logo`, sourcePage, b.nameEn);
  const coverIds: string[] = [];
  for (const f of (b.covers ?? []).slice(0, 6)) { const id = await ctx.image(f, b.nameEn, sourcePage, b.nameEn); if (id) coverIds.push(id); }
  const status = approximate ? 'SUBMITTED' : 'PUBLISHED';
  const created = b.createdAt ? new Date(b.createdAt) : new Date();
  await prisma.$transaction(async (tx) => {
    const slug = await uniqueSlug(async (s) => !!(await tx.business.findUnique({ where: { slug: s }, select: { id: true } })), slugify(b.nameEn));
    const translations: Prisma.BusinessTranslationCreateWithoutBusinessInput[] = [{ locale: 'en', name: b.nameEn.slice(0, 160), description: b.descEn }];
    if (b.descKm) translations.push({ locale: 'km', name: b.nameEn.slice(0, 160), description: b.descKm });
    const biz = await tx.business.create({
      data: {
        slug, status, primaryCategoryId: cats[0].id, provinceId: province.id, districtId: approximate ? undefined : nearestDistrict(province, lat!, lng!),
        latitude: lat!, longitude: lng!, phone: (b.phone ?? pin?.phone)?.slice(0, 30) || undefined, website: b.website ?? toUrl(pin?.website), facebook: toUrl(b.facebook),
        logoMediaId: logoId, coverMediaId: coverIds[0], createdById: o.actorId, submittedAt: created, publishedAt: status === 'PUBLISHED' ? created : null,
        sourceSystem: SOURCE_SYSTEM, sourceId: b.rec.id, attributionText: 'Originally listed on Eco-Business Cambodia (eco-business-cambodia.com)',
        translations: { create: translations },
        categories: { create: cats.map((c) => ({ categoryId: c.id })) },
        ecoActions: b.ecoActionIds?.length ? { create: b.ecoActionIds.map((ecoActionId) => ({ ecoActionId })) } : undefined,
        images: coverIds.length > 1 ? { create: coverIds.slice(1).map((mediaId, i) => ({ mediaId, sortOrder: i })) } : undefined,
      },
    });
    entry.id = biz.id;
    await ctx.record(tx, b.sourceTable, b.rec.id, 'business', biz.id, b.nameEn, approximate ? 'Location approximate (province centre): set the exact pin before publishing.' : pin ? `Location from the old Google map (${pin.folder})` : 'Location from the listing’s Google Maps link');
    await tx.auditLog.create({ data: { actorId: o.actorId, action: 'migration.import', entityType: 'business', entityId: biz.id, after: { sourceSystem: SOURCE_SYSTEM, sourceTable: b.sourceTable, sourceId: b.rec.id, status }, userAgent: 'cli/import-old-site' } });
  });
}

const FB_LIST = 'eco-businesses-f-b.json', ACCOM_LIST = 'eco-businesses-accom.json', ECO_LIST = 'eco-businesses.json';

function ecoBizCategory(f: Fields): string[] {
  const sub = text(f['Sub Type']).toLowerCase();
  const all = `${text(f['Biz Pitch'])} ${text(f['From the business'])} ${text(f.Name)}`.toLowerCase();
  if (/ngo|non profit/.test(sub)) return ['environmental-organizations'];
  if (/packag|container|bag/.test(all)) return ['sustainable-packaging'];
  if (/recycl|upcycl/.test(all)) return ['recyclers'];
  if (/refill/.test(all)) return ['reusable-products'];
  if (/waste|compost/.test(all)) return ['waste-management'];
  return ['eco-friendly-products'];
}

async function importBusinesses(ctx: Ctx) {
  const { snap } = ctx;
  const details = snap.raw<Record<string, Rec>>('business-details.json');
  const lists: [string, string][] = [[FB_LIST, 'sustainable-restaurants-cafes'], [ACCOM_LIST, 'sustainable-accommodation'], [ECO_LIST, '']];
  const membership = new Map<string, string[]>();
  for (const [file, cat] of lists) for (const r of snap.raw(file)) membership.set(r.id, [...(membership.get(r.id) ?? []), cat || file]);
  const ecoIds = await ecoActionIndex(ctx, Object.values(details));
  for (const [id, mem] of membership) {
    const r = details[id];
    if (!r?.fields?.Name) { ctx.report.warnings.push(`business ${id}: no detail record`); continue; }
    const f = r.fields;
    const cats = mem.flatMap((m) => (m === ECO_LIST ? ecoBizCategory(f) : [m]));
    if (/water refill station/i.test(text(f['eco actions']))) cats.push('water-refill-stations');
    const pitch = text(f['Biz Pitch']);
    const fromBiz = text(f['From the business']);
    const editor = text(f['From the editor']);
    const sub = text(f['Sub Type']);
    const descEn = [pitch && pitch !== fromBiz ? pitch : '', fromBiz, editor, sub && !fromBiz && !pitch ? `${sub} in ${list(f.Cities).join(', ')}.` : ''].filter(Boolean).join('\n\n') || undefined;
    const descKm = [text(f['Biz Pitch KH'])].filter(Boolean).join('\n\n') || undefined;
    const covers = ctx.snap.media(id, 'Cover photo');
    await createBusiness(ctx, {
      sourceTable: mem.includes('sustainable-accommodation') ? 'Survey/accommodation' : mem.includes('sustainable-restaurants-cafes') ? 'Survey/food-drink' : 'Survey/eco-businesses',
      rec: r, nameEn: text(f.Name), descEn, descKm, categorySlugs: [...new Set(cats)], city: list(f.Cities)[0] ?? '',
      facebook: text(f['Facebook link']) || undefined, website: toUrl(f.Website), mapLink: text(f['new GM link']) || undefined,
      pinFolders: /eat|drink|accommodation|eco-businesses/i, ecoActionIds: ecoIds(r),
      logo: ctx.snap.media(id, 'Logo')[0], covers, createdAt: text(f.Created) || r.createdTime,
    });
  }
}

/** Recyclers and repair shops become directory listings too. */
async function importResources(ctx: Ctx) {
  const { snap } = ctx;
  for (const r of snap.raw('recyclers.json')) {
    const f = r.fields;
    if (!isPublished(f) || !text(f.Name)) continue;
    const what = text(f['Type of Recyclable']);
    const notes = text(f.Notes);
    const batteryOnly = /^(personal )?batter(y|ies)( recycling)?$/i.test(what);
    await createBusiness(ctx, {
      sourceTable: 'Recyclers', rec: r, nameEn: text(f.Name),
      descEn: [what ? `Accepts: ${what}` : '', notes].filter(Boolean).join('\n\n') || undefined,
      categorySlugs: batteryOnly ? ['recycling-collection-points'] : ['recyclers', ...(/batter/i.test(what) ? ['recycling-collection-points'] : [])],
      city: text(f.City).split(',')[0], facebook: text(f['FB Page']) || undefined, pinFolders: /recycl|battery/i,
      covers: snap.media(r.id, 'Attachments'), createdAt: r.createdTime,
    });
  }
  // Battery drop-off points exist only on the old Google map (malls, banks, schools…).
  for (const p of ctx.pins.filter((x) => /battery/i.test(x.folder))) {
    if (ctx.usedPins.has(p)) continue;
    await createBusiness(ctx, {
      sourceTable: 'Google map: battery points', rec: { id: `map-battery-${slugify(p.name)}`.slice(0, 120), fields: {} }, nameEn: `${p.name} – battery drop-off`,
      descEn: 'Battery collection point from the old Eco-Business Cambodia map. Drop used household batteries here for safe recycling.',
      categorySlugs: ['recycling-collection-points'], city: 'Phnom Penh', pinFolders: /^$/, fixedPin: p,
    });
  }
  for (const r of snap.raw('repair-shops.json')) {
    const f = r.fields;
    if (!isPublished(f) || !text(f['Biz Name'])) continue;
    const repairs = text(f['Repairs....']);
    const langs = text(f.Language);
    await createBusiness(ctx, {
      sourceTable: 'Repair shops', rec: r, nameEn: text(f['Biz Name']),
      descEn: [repairs ? `Repairs: ${repairs}.` : '', langs ? `Languages spoken: ${langs}.` : ''].filter(Boolean).join(' ') || undefined,
      categorySlugs: ['repair-shops'], city: text(f.City), facebook: text(f['FB Page']) || undefined, phone: text(f['Phone#']) || undefined,
      mapLink: text(f['Maps Link']) || undefined, pinFolders: /^$/, createdAt: r.createdTime,
    });
  }
}

// ---------------------------------------------------------------- content

interface ContentInput { table: string; rec: Rec; type: ArticleType; title: string; excerpt?: string; bodyHtml: string; categorySlug?: string; sourceName?: string; sourceUrl?: string; mediaUrl?: string; language?: string; publishedAt?: string; cover?: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const paras = (s: string) => s.split(/\n{2,}|\r\n\r\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const host = (u?: string) => { try { return u ? new URL(u).hostname.replace(/^www\./, '') : undefined; } catch { return undefined; } };

const EXTRA_ARTICLE_CATEGORIES = [
  { slug: 'diy-home', en: 'DIY & home', km: 'ធ្វើដោយខ្លួនឯង និងផ្ទះ' },
  { slug: 'eco-organisations', en: 'Eco-organisations', km: 'អង្គការបរិស្ថាន' },
];

async function articleCategoryId(ctx: Ctx, slug?: string) {
  if (!slug || !ctx.o.commit) return undefined;
  const def = [...TOPIC_CATEGORIES, ...EXTRA_ARTICLE_CATEGORIES].find((c) => c.slug === slug)!;
  return (await ctx.prisma.articleCategory.upsert({ where: { slug }, create: { slug, nameEn: def.en, nameKm: def.km }, update: {} })).id;
}

async function createContent(ctx: Ctx, c: ContentInput) {
  const { prisma, o, report, existing } = ctx;
  const bucket = (report.content[c.type] ??= { created: 0, skipped: 0 });
  if (existing.has(c.rec.id)) return void bucket.skipped++;
  if (!c.title) return void report.warnings.push(`${c.table} ${c.rec.id}: no title`);
  bucket.created++;
  if (!o.commit) return;
  if (c.cover && /\.pdf$/i.test(c.cover)) {
    const url = await ctx.pdf(c.cover);
    if (url) c.bodyHtml = `<p><a href="${esc(url)}" target="_blank" rel="noopener">Download the PDF</a></p>${c.bodyHtml}`;
    c.cover = undefined;
  }
  const coverId = await ctx.image(c.cover, c.title, c.sourceUrl ?? SITE, c.sourceName ?? 'Eco-Business Cambodia');
  const categoryId = await articleCategoryId(ctx, c.categorySlug);
  const published = c.publishedAt && !Number.isNaN(Date.parse(c.publishedAt)) ? new Date(c.publishedAt) : c.rec.createdTime ? new Date(c.rec.createdTime) : new Date();
  await prisma.$transaction(async (tx) => {
    const slug = await uniqueSlug(async (s) => !!(await tx.article.findUnique({ where: { slug: s }, select: { id: true } })), slugify(c.title).slice(0, 120));
    const a = await tx.article.create({
      data: {
        slug, type: c.type, status: 'PUBLISHED', categoryId, coverMediaId: coverId, publishedAt: published, // no author: the creator is the source, not the admin who migrated it
        sourceName: c.sourceName?.slice(0, 200), sourceUrl: c.sourceUrl?.slice(0, 600), license: o.license.slice(0, 200), permissionStatus: o.permission,
        mediaUrl: c.mediaUrl?.slice(0, 600), language: c.language?.slice(0, 80),
        translations: { create: [{ locale: 'en', title: c.title.slice(0, 200), excerpt: c.excerpt?.slice(0, 500), body: c.bodyHtml, seoDescription: c.excerpt?.slice(0, 170) }] },
      },
    });
    await ctx.record(tx, c.table, c.rec.id, 'article', a.id, c.sourceName ?? 'Eco-Business Cambodia');
  });
}

async function importArticles(ctx: Ctx) {
  for (const r of ctx.snap.raw('articles.json')) {
    const f = r.fields;
    if (!isPublished(f)) continue;
    const link = toUrl(f['Link to Article']);
    const synopsis = text(f.Synopsis);
    const topics = list(f.Topics);
    const src = host(link);
    await createContent(ctx, {
      table: 'Articles', rec: r, type: 'ARTICLE', title: text(f['Title 1']), excerpt: synopsis || undefined,
      bodyHtml: `${paras(synopsis)}${link ? `<p><a href="${esc(link)}" rel="noopener noreferrer" target="_blank">Read the full article${src ? ` on ${esc(src)}` : ''}</a></p>` : ''}${topics.length ? `<p><em>Topics: ${esc(topics.join(', '))}</em></p>` : ''}`,
      categorySlug: topicCategory(topics), sourceName: src, sourceUrl: link, publishedAt: text(f['Pub Date']), cover: ctx.snap.media(r.id, 'Cover Photo')[0],
    });
  }
}

async function importVideos(ctx: Ctx) {
  for (const r of ctx.snap.raw('videos.json')) {
    const f = r.fields;
    if (!isPublished(f)) continue;
    const link = toUrl(f['Link to Article']);
    if (!link) { ctx.report.warnings.push(`video "${text(f['Title 1'])}": no link`); continue; }
    const synopsis = text(f.Synopsis);
    const publisher = text(f.Publisher) || text(f.Source) || host(link);
    const run = text(f['Run Time']);
    const lang = text(f.Language);
    const topics = list(f.Topics);
    await createContent(ctx, {
      table: 'Video Library', rec: r, type: 'VIDEO', title: text(f['Title 1']),
      excerpt: [run && `${run}`, lang, publisher].filter(Boolean).join(' · ') || undefined,
      bodyHtml: `${paras(synopsis)}<p>Please credit ${esc(publisher ?? 'the creator')} when using this video for anything other than private viewing.</p>${topics.length ? `<p><em>Topics: ${esc(topics.join(', '))}</em></p>` : ''}`,
      categorySlug: topicCategory(topics), sourceName: publisher, sourceUrl: link, mediaUrl: link, language: lang || undefined, publishedAt: text(f['Pub Date']),
    });
  }
}

async function importInfographics(ctx: Ctx) {
  for (const r of ctx.snap.raw('infographics.json')) {
    const f = r.fields;
    const file = ctx.snap.media(r.id, 'Graphic')[0];
    if (!file) { ctx.report.warnings.push(`infographic "${text(f.Title)}": image missing`); continue; }
    const tags = list(f.Tags);
    const lang = text(f.Language);
    await createContent(ctx, {
      table: 'Infographics', rec: r, type: 'INFOGRAPHIC', title: text(f.Title), excerpt: [tags.join(', '), lang].filter(Boolean).join(' · ') || undefined,
      bodyHtml: `<p>Please credit the publisher or creator when using this infographic for anything other than private use.</p>${tags.length ? `<p><em>Tags: ${esc(tags.join(', '))}</em></p>` : ''}`,
      categorySlug: topicCategory(tags), sourceName: 'Eco-Business Cambodia', language: lang || undefined, cover: file,
    });
  }
}

async function importDiy(ctx: Ctx) {
  for (const r of ctx.snap.raw('diy.json')) {
    const f = r.fields;
    if (!isPublished(f)) continue;
    const notes = text(f.Notes);
    const kind = text(f['Type of Product']);
    const files = ctx.snap.media(r.id, 'Attachments');
    await createContent(ctx, {
      table: 'DIY', rec: r, type: 'GUIDE', title: text(f.Name), excerpt: notes.slice(0, 300) || undefined,
      bodyHtml: `${paras(notes)}${kind ? `<p><em>${esc(kind)}</em></p>` : ''}`, categorySlug: 'diy-home', sourceName: 'Eco-Business Cambodia', cover: files[0],
    });
  }
}

async function importOrganisations(ctx: Ctx) {
  for (const r of ctx.snap.raw('eco-organisations.json')) {
    const f = r.fields;
    if (!isPublished(f)) continue;
    const site = toUrl(f.Website);
    const desc = text(f.Description);
    const type = text(f['Listing Type']);
    const country = text(f['Source Country']);
    await createContent(ctx, {
      table: 'Eco-organisations', rec: r, type: 'RESOURCE', title: text(f['Org Name']), excerpt: [type, country].filter(Boolean).join(' · ') || desc.slice(0, 200) || undefined,
      bodyHtml: `${paras(desc)}${site ? `<p><a href="${esc(site)}" rel="noopener noreferrer" target="_blank">Visit ${esc(host(site) ?? 'the website')}</a></p>` : ''}`,
      categorySlug: 'eco-organisations', sourceName: text(f['Org Name']), sourceUrl: site, cover: ctx.snap.media(r.id, 'Graphic')[0],
    });
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
