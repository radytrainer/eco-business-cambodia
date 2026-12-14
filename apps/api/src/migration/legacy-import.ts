/**
 * Pure helpers for importing legacy business records (CSV / Airtable CSV export).
 * No database access here, so the mapping and validation rules are unit-testable.
 * The CLI that writes to the database is src/cli/import-legacy.ts.
 */
import { z } from 'zod';

/** RFC 4180 CSV parser: quoted fields, escaped quotes (""), CRLF/LF, newlines inside quotes, UTF-8 BOM. */
export function parseCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (quoted) throw new Error('CSV ends inside a quoted field');
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

/** Target fields the importer understands. A mapping file maps these to legacy column names. */
export const TARGET_FIELDS = [
  'sourceId',
  'nameEn',
  'nameKm',
  'descriptionEn',
  'descriptionKm',
  'addressEn',
  'addressKm',
  'category',
  'extraCategories',
  'province',
  'district',
  'latitude',
  'longitude',
  'phone',
  'email',
  'website',
  'facebook',
  'telegram',
  'hours',
  'originalAuthor',
  'license',
  'permissionStatus',
] as const;
export type TargetField = (typeof TARGET_FIELDS)[number];
export type FieldMapping = Partial<Record<TargetField, string>>;

/** Default mapping: legacy column headers as they appear in the sample export. */
export const DEFAULT_MAPPING: FieldMapping = {
  sourceId: 'Record ID',
  nameEn: 'Business Name',
  nameKm: 'Business Name (Khmer)',
  descriptionEn: 'Description',
  descriptionKm: 'Description (Khmer)',
  addressEn: 'Address',
  category: 'Category',
  extraCategories: 'Other Categories',
  province: 'Province',
  district: 'District',
  latitude: 'Latitude',
  longitude: 'Longitude',
  phone: 'Phone',
  email: 'Email',
  website: 'Website',
  facebook: 'Facebook',
  telegram: 'Telegram',
  hours: 'Opening Hours',
  originalAuthor: 'Submitted By',
  license: 'Licence',
  permissionStatus: 'Permission',
};

export const PERMISSION_STATUSES = ['OWNED', 'TRANSFERRED', 'LICENSED', 'PERMISSION_NEEDED', 'UNKNOWN'] as const;
export type PermissionStatusValue = (typeof PERMISSION_STATUSES)[number];
/** Only records whose rights are cleared may be imported. */
export const IMPORTABLE_PERMISSIONS: readonly PermissionStatusValue[] = ['OWNED', 'TRANSFERRED', 'LICENSED'];

export interface Lookups {
  /** keys are lowercased slug, English name and Khmer name */
  categories: Map<string, string>;
  provinces: Map<string, string>;
  /** key `${provinceId}|${lowercased slug or name}` */
  districts: Map<string, string>;
}

export interface OpeningHour {
  dayOfWeek: number;
  opensAt: string | null;
  closesAt: string | null;
  isClosed: boolean;
}

export interface MappedBusiness {
  sourceId: string;
  nameEn: string;
  nameKm?: string;
  descriptionEn?: string;
  descriptionKm?: string;
  addressEn?: string;
  addressKm?: string;
  primaryCategoryId: string;
  categoryIds: string[];
  provinceId: string;
  districtId?: string;
  latitude: number;
  longitude: number;
  phone?: string;
  email?: string;
  website?: string;
  facebook?: string;
  telegram?: string;
  openingHours: OpeningHour[];
  originalAuthor?: string;
  license?: string;
  permissionStatus: PermissionStatusValue;
}

export type RowResult = { ok: true; line: number; value: MappedBusiness; warnings: string[] } | { ok: false; line: number; sourceId?: string; errors: string[] };

const DAYS: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const TIME = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/;
const pad = (t: string) => {
  const m = TIME.exec(t.trim())!;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
};

/**
 * Parses free-text hours such as "Mon-Fri 08:00-17:00; Sat 08:00-12:00; Sun closed".
 * Returns null when the text can't be understood (the record is still imported, without hours).
 */
export function parseHours(text: string): OpeningHour[] | null {
  const out = new Map<number, OpeningHour>();
  for (const part of text.split(/[;\n]/).map((p) => p.trim()).filter(Boolean)) {
    const m = /^([a-z]{3})[a-z]*(?:\s*-\s*([a-z]{3})[a-z]*)?\s+(closed|(\S+)\s*-\s*(\S+))$/i.exec(part);
    if (!m) return null;
    const from = DAYS[m[1].toLowerCase()];
    const to = m[2] ? DAYS[m[2].toLowerCase()] : from;
    if (from === undefined || to === undefined) return null;
    const closed = m[3].toLowerCase() === 'closed';
    if (!closed && (!TIME.test(m[4]) || !TIME.test(m[5]))) return null;
    for (let d = from; ; d = (d + 1) % 7) {
      out.set(d, { dayOfWeek: d, opensAt: closed ? null : pad(m[4]), closesAt: closed ? null : pad(m[5]), isClosed: closed });
      if (d === to) break;
    }
  }
  return out.size ? [...out.values()].sort((a, b) => a.dayOfWeek - b.dayOfWeek) : null;
}

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

const rowSchema = z.object({
  sourceId: z.string().trim().min(1, 'missing source id').max(120),
  nameEn: z.string().trim().min(2, 'missing English name').max(160),
  nameKm: opt(160),
  descriptionEn: opt(5000),
  descriptionKm: opt(5000),
  addressEn: opt(300),
  addressKm: opt(300),
  latitude: z.coerce.number({ error: 'latitude is not a number' }).min(9.5, 'latitude outside Cambodia').max(14.8, 'latitude outside Cambodia'),
  longitude: z.coerce.number({ error: 'longitude is not a number' }).min(102.3, 'longitude outside Cambodia').max(107.7, 'longitude outside Cambodia'),
  phone: opt(30),
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toLowerCase() : undefined))
    .pipe(z.email('invalid email').max(254).optional()),
  website: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : undefined))
    .pipe(z.url({ protocol: /^https?$/, error: 'invalid website URL' }).max(500).optional()),
  facebook: opt(500),
  telegram: opt(100),
  originalAuthor: opt(200),
  license: opt(200),
});

const norm = (s: string) => s.trim().toLowerCase();

/** Maps one CSV row (header → value) to a validated business, resolving category/province/district names. */
export function mapRow(
  record: Record<string, string>,
  mapping: FieldMapping,
  lookups: Lookups,
  line: number,
  defaults: { permissionStatus?: PermissionStatusValue; license?: string; originalAuthor?: string } = {},
): RowResult {
  const get = (f: TargetField) => {
    const col = mapping[f];
    return col ? (record[col] ?? '').trim() : '';
  };
  const errors: string[] = [];
  const warnings: string[] = [];

  const parsed = rowSchema.safeParse({
    sourceId: get('sourceId'),
    nameEn: get('nameEn'),
    nameKm: get('nameKm'),
    descriptionEn: get('descriptionEn'),
    descriptionKm: get('descriptionKm'),
    addressEn: get('addressEn'),
    addressKm: get('addressKm'),
    latitude: get('latitude') || undefined,
    longitude: get('longitude') || undefined,
    phone: get('phone'),
    email: get('email'),
    website: get('website'),
    facebook: get('facebook'),
    telegram: get('telegram'),
    originalAuthor: get('originalAuthor') || defaults.originalAuthor,
    license: get('license') || defaults.license,
  });
  if (!parsed.success) errors.push(...parsed.error.issues.map((i) => (i.code === 'invalid_type' && i.input === undefined ? `missing ${String(i.path[0])}` : i.message)));

  const permRaw = (get('permissionStatus') || defaults.permissionStatus || 'UNKNOWN').toUpperCase().replace(/\s+/g, '_');
  const permissionStatus = (PERMISSION_STATUSES as readonly string[]).includes(permRaw) ? (permRaw as PermissionStatusValue) : 'UNKNOWN';
  if (!IMPORTABLE_PERMISSIONS.includes(permissionStatus))
    errors.push(`permission status ${permissionStatus}: rights must be OWNED, TRANSFERRED or LICENSED before import`);

  const category = get('category');
  const primaryCategoryId = category ? lookups.categories.get(norm(category)) : undefined;
  if (!category) errors.push('missing category');
  else if (!primaryCategoryId) errors.push(`unknown category "${category}"`);
  const categoryIds = primaryCategoryId ? [primaryCategoryId] : [];
  for (const extra of get('extraCategories').split(/[,;|]/).map((s) => s.trim()).filter(Boolean)) {
    const id = lookups.categories.get(norm(extra));
    if (!id) warnings.push(`ignored unknown extra category "${extra}"`);
    else if (!categoryIds.includes(id)) categoryIds.push(id);
  }

  const province = get('province');
  const provinceId = province ? lookups.provinces.get(norm(province)) : undefined;
  if (!province) errors.push('missing province');
  else if (!provinceId) errors.push(`unknown province "${province}"`);

  let districtId: string | undefined;
  const district = get('district');
  if (district && provinceId) {
    districtId = lookups.districts.get(`${provinceId}|${norm(district)}`);
    if (!districtId) warnings.push(`district "${district}" not found in ${province}; imported without district`);
  }

  let openingHours: OpeningHour[] = [];
  const hours = get('hours');
  if (hours) {
    const h = parseHours(hours);
    if (h) openingHours = h;
    else warnings.push(`could not parse opening hours "${hours}"; imported without hours`);
  }

  if (errors.length || !parsed.success) return { ok: false, line, sourceId: get('sourceId') || undefined, errors };
  return {
    ok: true,
    line,
    warnings,
    value: { ...parsed.data, primaryCategoryId: primaryCategoryId!, categoryIds, provinceId: provinceId!, districtId, openingHours, permissionStatus },
  };
}

/** Turns CSV rows into header-keyed records and checks the mapping refers to real columns. */
export function toRecords(rows: string[][], mapping: FieldMapping): { records: { line: number; record: Record<string, string> }[]; missingColumns: string[] } {
  const [header, ...body] = rows;
  if (!header) return { records: [], missingColumns: [] };
  const cols = header.map((h) => h.trim());
  const required: TargetField[] = ['sourceId', 'nameEn', 'category', 'province', 'latitude', 'longitude'];
  const missingColumns = required.filter((f) => !mapping[f] || !cols.includes(mapping[f]!)).map((f) => `${f} → "${mapping[f] ?? '(unmapped)'}"`);
  return {
    missingColumns,
    // line numbers are 1-based and count the header, matching what a spreadsheet shows
    records: body.map((r, i) => ({ line: i + 2, record: Object.fromEntries(cols.map((c, j) => [c, r[j] ?? ''])) })),
  };
}
