/**
 * Zod schemas shared by API (request validation), web (forms) and mobile (forms).
 */
import { z } from 'zod';
import {
  ARTICLE_TYPES,
  BUSINESS_STATUSES,
  CALCULATOR_AUDIENCES,
  CATEGORY_GROUPS,
  categoryGroupFromSlug,
  CONTENT_STATUSES,
  ECO_ACTION_GROUPS,
  LOCALES,
  PARTNER_KINDS,
  PERMISSION_STATUSES,
  REPORT_STATUSES,
  REPORT_TYPES,
  ROLE_KEYS,
} from '@eco/shared-types';

export { z };

// ---------- primitives ----------
const trimmed = (max: number) => z.string().trim().max(max);

/**
 * PATCH schema for an object schema: every field optional and defaults removed, so a partial update
 * only touches the fields actually sent (plain .partial() would fill defaults and silently reset them).
 */
export function patchOf<S extends z.ZodRawShape>(schema: z.ZodObject<S>) {
  const shape: Record<string, z.ZodType> = {};
  for (const [k, f] of Object.entries(schema.shape)) {
    let t = f as z.ZodType;
    while (t instanceof z.ZodDefault) t = t.unwrap() as z.ZodType;
    shape[k] = t.optional();
  }
  return z.object(shape) as unknown as z.ZodType<Partial<z.output<z.ZodObject<S>>>>;
}
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v));
const optionalUrl = z
  .union([z.url({ protocol: /^https?$/ }).max(500), z.literal('')])
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes');
export const idSchema = z.uuid();
export const localeSchema = z.enum(LOCALES);
// ---------- Cambodian phone numbers ----------
const KHMER_DIGITS = '០១២៣៤៥៦៧៨៩';
/** Turns Khmer digits (០–៩) into 0–9, so people can type numbers on a Khmer keyboard. */
export const toLatinDigits = (s: string) => s.replace(/[០-៩]/g, (d) => String(KHMER_DIGITS.indexOf(d)));
export const PHONE_ERROR = 'Enter one Cambodian phone number, e.g. 012 345 678 or +855 12 345 678';

/**
 * Reads a Cambodian phone number written in any usual way — 012345678, 012 345 678,
 * (012) 345-678, +855 12 345 678, 855-12-345-678 or with Khmer digits — and returns
 * the national digits ("012345678"), or null when it is not a Cambodian number.
 * Cambodian numbers are 0 + an area/operator code (never 0) + 7–8 more digits.
 */
export function cambodianPhoneDigits(input: string): string | null {
  const raw = toLatinDigits(input).trim();
  if (!/^[+\d\s().-]+$/.test(raw)) return null;
  const digits = raw.replace(/[\s().-]/g, '');
  const m = /^(?:\+855|00855|855|0)([1-9]\d{7,8})$/.exec(digits);
  return m ? `0${m[1]}` : null;
}

/** "012345678" → "012 345 678"; "0123456789" → "012 345 6789". */
export function formatCambodianPhone(nationalDigits: string): string {
  const d = nationalDigits;
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
}

/** Normalised display form, or null when the input is not a Cambodian number. */
export function normalizeCambodianPhone(input: string): string | null {
  const d = cambodianPhoneDigits(input);
  return d ? formatCambodianPhone(d) : null;
}

// ---------- contact details (format checks shared by the web and mobile forms) ----------
export const CONTACT_FIELDS = ['phone', 'email', 'website', 'facebook', 'telegram'] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** "example.com" → "https://example.com" (people rarely type the scheme). */
export const withHttps = (s: string) => { const v = s.trim(); return v && !/^https?:\/\//i.test(v) ? `https://${v}` : v; };
const webHost = (s: string): string | null => {
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.hostname.toLowerCase() : null; } catch { return null; }
};
/** @username, a t.me link, or a Cambodian phone number used on Telegram. */
export const isTelegramContact = (s: string) => {
  const v = toLatinDigits(s.trim());
  return /^@?[A-Za-z][A-Za-z0-9_]{4,31}$/.test(v) || /^(https?:\/\/)?(t\.me|telegram\.me)\/[A-Za-z0-9_+]{3,}\/?$/i.test(v) || !!cambodianPhoneDigits(v);
};
/** Contact fields that are filled in but not in a usable format (empty fields are fine). */
export function contactFieldIssues(c: Partial<Record<ContactField, string | null>>): ContactField[] {
  const v = (k: ContactField) => (c[k] ?? '').trim();
  const bad: ContactField[] = [];
  if (v('phone') && !cambodianPhoneDigits(v('phone'))) bad.push('phone');
  if (v('email') && !EMAIL_RE.test(v('email'))) bad.push('email');
  if (v('website') && !webHost(withHttps(v('website')))) bad.push('website');
  if (v('facebook') && !/(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(webHost(withHttps(v('facebook'))) ?? '')) bad.push('facebook');
  if (v('telegram') && !isTelegramContact(v('telegram'))) bad.push('telegram');
  return bad;
}

/** One Cambodian phone number; stored as "012 345 678". */
export const phoneSchema = z
  .string()
  .trim()
  .max(30, PHONE_ERROR)
  .refine((v) => cambodianPhoneDigits(v) !== null, PHONE_ERROR)
  .transform((v) => normalizeCambodianPhone(v)!);
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

// ---------- pagination ----------
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

const csv = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) =>
    v === undefined ? undefined : (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean),
  );
const boolish = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === true || v === 'true' || v === '1'));

// ---------- auth ----------
export const passwordSchema = z
  .string()
  .min(8, 'At least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Must contain a letter')
  .regex(/[0-9]/, 'Must contain a number');

export const registerSchema = z.object({
  name: trimmed(120).min(2),
  email: z.email().max(254).transform((e) => e.toLowerCase()),
  password: passwordSchema,
  locale: localeSchema.default('en'),
});
export type RegisterInput = z.input<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.input<typeof loginSchema>;

export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200).optional() });

export const updateProfileSchema = z.object({
  name: trimmed(120).min(2).optional(),
  locale: localeSchema.optional(),
  avatarMediaId: idSchema.nullable().optional(),
});
export type UpdateProfileInput = z.input<typeof updateProfileSchema>;

export const forgotPasswordSchema = z.object({
  email: z.email().max(254).transform((e) => e.toLowerCase()),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/, 'Invalid reset link'),
  password: passwordSchema,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});

// ---------- business ----------
export const openingHourSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    opensAt: timeSchema.nullable(),
    closesAt: timeSchema.nullable(),
    isClosed: z.boolean().default(false),
  })
  .refine((h) => h.isClosed || (h.opensAt && h.closesAt), {
    message: 'Opening and closing times are required unless closed',
  });

export const businessTranslationSchema = z.object({
  locale: localeSchema,
  name: trimmed(160).min(2),
  description: optionalText(5000),
  address: optionalText(300),
});

export const businessUpsertSchema = z.object({
  translations: z
    .array(businessTranslationSchema)
    .min(1)
    .max(2)
    .refine((t) => t.some((x) => x.locale === 'en'), 'An English name is required')
    .refine((t) => new Set(t.map((x) => x.locale)).size === t.length, 'Duplicate locale'),
  primaryCategoryId: idSchema,
  categoryIds: z.array(idSchema).max(5).default([]),
  serviceIds: z.array(idSchema).max(30).default([]),
  materialIds: z.array(idSchema).max(30).default([]),
  ecoActionIds: z.array(idSchema).max(60).default([]),
  provinceId: idSchema,
  districtId: idSchema.nullable().optional(),
  latitude: z.number().min(9.5).max(14.8), // Cambodia bounds (approx.)
  longitude: z.number().min(102.3).max(107.7),
  phone: phoneSchema.nullable().optional().or(z.literal('').transform(() => null)),
  email: z.email().nullable().optional().or(z.literal('').transform(() => null)),
  website: optionalUrl,
  facebook: optionalUrl,
  telegram: optionalText(100),
  logoMediaId: idSchema.nullable().optional(),
  coverMediaId: idSchema.nullable().optional(),
  imageMediaIds: z.array(idSchema).max(20).default([]),
  openingHours: z.array(openingHourSchema).max(21).default([]),
});
export type BusinessUpsertInput = z.input<typeof businessUpsertSchema>;
export type BusinessUpsert = z.output<typeof businessUpsertSchema>;

export const BUSINESS_SORTS = ['relevance', 'distance', 'newest', 'updated', 'name'] as const;

export const businessSearchQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  category: csv, // category slugs
  group: z.string().trim().max(40).optional().transform((v) => categoryGroupFromSlug(v)), // food-drink | accommodation | eco-businesses
  province: z.string().trim().max(80).optional(), // province slug
  district: z.string().trim().max(80).optional(),
  services: csv,
  materials: csv,
  ecoActions: csv, // eco-action slugs (business must have all of them)
  verified: boolish,
  featured: boolish,
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0.1).max(300).optional(),
  sort: z.enum(BUSINESS_SORTS).default('relevance'),
  locale: localeSchema.default('en'),
});
export type BusinessSearchQuery = z.output<typeof businessSearchQuerySchema>;

export const mapQuerySchema = z.object({
  bbox: z
    .string()
    .regex(/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/, 'bbox=minLng,minLat,maxLng,maxLat')
    .transform((s) => s.split(',').map(Number) as [number, number, number, number]),
  category: csv,
  verified: boolish,
  q: z.string().trim().max(100).optional(),
  locale: localeSchema.default('en'),
});
export type MapQuery = z.output<typeof mapQuerySchema>;

export const adminBusinessQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  status: z.enum(BUSINESS_STATUSES).optional(),
  verified: boolish,
  category: z.string().optional(),
  province: z.string().optional(),
  sort: z.string().regex(/^-?(createdAt|updatedAt|slug)$/).default('-createdAt'),
});

/** Admin: set the exact map pin of a listing (e.g. an imported one placed at its province centre). */
export const businessLocationSchema = z.object({
  latitude: z.number().min(9.5).max(14.8), // Cambodia bounds (approx.), same as the listing form
  longitude: z.number().min(102.3).max(107.7),
  /** Also publish it (only for listings waiting for review). */
  publish: z.boolean().default(false),
});
export type BusinessLocationInput = z.input<typeof businessLocationSchema>;

export const reviewDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  note: optionalText(1000),
});
export type ReviewDecisionInput = z.input<typeof reviewDecisionSchema>;

export const verifySchema = z.object({
  verified: z.boolean(),
  method: z.enum(['SITE_VISIT', 'PHONE', 'DOCUMENT', 'ONLINE', 'OTHER']).default('OTHER'),
  note: optionalText(1000),
});

export const claimSchema = z.object({ evidence: trimmed(2000).min(10) });

// ---------- reports ----------
export const reportCreateSchema = z.object({
  type: z.enum(REPORT_TYPES),
  message: trimmed(2000).min(5),
  email: z.email().optional().or(z.literal('').transform(() => undefined)),
  website: z.string().max(0).optional(), // honeypot: must stay empty
});
export type ReportCreateInput = z.input<typeof reportCreateSchema>;

export const reportUpdateSchema = z.object({
  status: z.enum(REPORT_STATUSES),
  resolutionNote: optionalText(1000),
});

export const reportQuerySchema = paginationQuerySchema.extend({
  status: z.enum(REPORT_STATUSES).optional(),
});

/** What a contact message is about; used to sort the admin inbox. */
export const CONTACT_TOPICS = ['general', 'listing', 'correction', 'event', 'partnership', 'press'] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export const contactSchema = z.object({
  topic: z.enum(CONTACT_TOPICS).default('general'),
  name: trimmed(120).min(2),
  email: z.email(),
  message: trimmed(3000).min(10),
  website: z.string().max(0).optional(), // honeypot
});
export type ContactInput = z.input<typeof contactSchema>;

// ---------- taxonomy ----------
export const localizedNameSchema = z.object({
  nameEn: trimmed(120).min(2),
  nameKm: trimmed(120).min(1),
});
export const categoryUpsertSchema = localizedNameSchema.extend({
  slug: slugSchema,
  descriptionEn: optionalText(500),
  descriptionKm: optionalText(500),
  icon: trimmed(40).default('leaf'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#2f7d4f'),
  group: z.enum(CATEGORY_GROUPS).default('ECO_BUSINESS'),
  sortOrder: z.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
});
export const taxonomyItemUpsertSchema = localizedNameSchema.extend({
  slug: slugSchema,
  icon: optionalText(40),
});
export const ecoActionUpsertSchema = localizedNameSchema.extend({
  slug: slugSchema,
  group: z.enum(ECO_ACTION_GROUPS),
  sortOrder: z.coerce.number().int().min(0).max(10000).default(0),
  isActive: z.boolean().default(true),
});
export type EcoActionUpsertInput = z.input<typeof ecoActionUpsertSchema>;
export const provinceUpsertSchema = localizedNameSchema.extend({ slug: slugSchema, code: trimmed(10).min(1) });
export const districtUpsertSchema = localizedNameSchema.extend({
  slug: slugSchema,
  code: trimmed(10).min(1),
  provinceId: idSchema,
});

// ---------- content ----------
export const articleTranslationSchema = z.object({
  locale: localeSchema,
  title: trimmed(200).min(3),
  excerpt: optionalText(500),
  body: z.string().max(100_000).default(''),
  seoTitle: optionalText(70),
  seoDescription: optionalText(170),
});
export const articleUpsertSchema = z.object({
  slug: slugSchema,
  type: z.enum(ARTICLE_TYPES),
  status: z.enum(CONTENT_STATUSES).default('DRAFT'),
  categoryId: idSchema.nullable().optional(),
  coverMediaId: idSchema.nullable().optional(),
  publishedAt: z.coerce.date().nullable().optional(),
  translations: z.array(articleTranslationSchema).min(1).max(2),
  sourceName: optionalText(200),
  sourceUrl: optionalUrl,
  sourceAuthor: optionalText(200),
  license: optionalText(200),
  permissionStatus: z.enum(PERMISSION_STATUSES).default('OWNED'),
  mediaUrl: optionalUrl,
  language: optionalText(80),
});
export type ArticleUpsertInput = z.input<typeof articleUpsertSchema>;

export const articleQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  type: z.enum(ARTICLE_TYPES).optional(),
  category: z.string().optional(),
  locale: localeSchema.default('en'),
});

export const eventUpsertSchema = z.object({
  slug: slugSchema,
  titleEn: trimmed(200).min(3),
  titleKm: optionalText(200),
  descriptionEn: optionalText(5000),
  descriptionKm: optionalText(5000),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullable().optional(),
  location: optionalText(300),
  url: optionalUrl,
  coverMediaId: idSchema.nullable().optional(),
  status: z.enum(CONTENT_STATUSES).default('DRAFT'),
});

// ---------- partners / attribution / settings ----------
export const partnerUpsertSchema = z.object({
  name: trimmed(160).min(2),
  kind: z.enum(PARTNER_KINDS),
  logoMediaId: idSchema.nullable().optional(),
  logoUrl: optionalText(500),
  url: optionalUrl,
  roleEn: optionalText(120),
  roleKm: optionalText(120),
  sortOrder: z.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
  permissionStatus: z.enum(PERMISSION_STATUSES).default('UNKNOWN'),
  notes: optionalText(1000),
});

export const settingsUpdateSchema = z.object({
  siteName: trimmed(120).min(2).optional(),
  copyrightText: trimmed(300).min(2).optional(),
  attributionNote: optionalText(500),
});

/** A link to our page on one platform. "facebook.com/page" gets https:// added; empty means "not shown". */
const socialLink = (name: string, example: string, hosts: RegExp) =>
  z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => (v ? withHttps(v) : null))
    .refine((v) => v === null || (hosts.test(webHost(v) ?? '') && new URL(v).pathname.length > 1), `Enter the link to your ${name} page, e.g. ${example}`);

/** Public email and social media links (Admin → Contact & social media). */
export const siteContactSchema = z.object({
  contactEmail: z.string().trim().max(200).nullish().transform((v) => v || null).refine((v) => v === null || EMAIL_RE.test(v), 'Enter a valid email address, e.g. hello@example.com'),
  social: z.object({
    facebook: socialLink('Facebook', 'facebook.com/yourpage', /(^|\.)(facebook\.com|fb\.com|fb\.me)$/),
    instagram: socialLink('Instagram', 'instagram.com/yourpage', /(^|\.)instagram\.com$/),
    youtube: socialLink('YouTube', 'youtube.com/@yourchannel', /(^|\.)(youtube\.com|youtu\.be)$/),
    telegram: socialLink('Telegram', 't.me/yourchannel', /(^|\.)(t\.me|telegram\.me)$/),
  }),
});

// ---------- users (admin) ----------
export const adminUserQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  role: z.enum(ROLE_KEYS).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});
export const adminUserUpdateSchema = z.object({
  roles: z.array(z.enum(ROLE_KEYS)).min(1).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});

// ---------- calculators ----------
export const calculatorComputeSchema = z.object({
  inputs: z.record(z.string(), z.number().min(0).max(1_000_000)),
  save: z.boolean().default(false),
});
export const calculatorCoefficientsSchema = z.object({
  coefficients: z.record(z.string(), z.number().min(0)),
  sources: z
    .array(
      z.object({
        key: z.string().max(60),
        label: z.string().max(300),
        // Browsers accept "https://not a link" as a URL, so also require a real host name without spaces.
        url: z.url({ protocol: /^https?$/ }).max(500).refine((v) => !/\s/.test(v) && !!webHost(v), 'Enter a valid web address').optional(),
        year: z.number().int().min(1990).max(2100).optional(),
      }),
    )
    .default([]),
});
export const calculatorMetaUpdateSchema = z.object({
  nameEn: trimmed(120).optional(),
  nameKm: trimmed(120).optional(),
  descriptionEn: optionalText(1000),
  descriptionKm: optionalText(1000),
  methodologyEn: optionalText(10000),
  methodologyKm: optionalText(10000),
  audience: z.enum(CALCULATOR_AUDIENCES).optional(),
  isActive: z.boolean().optional(),
});

export const pushTokenSchema = z.object({
  token: z.string().min(10).max(300),
  platform: z.enum(['ios', 'android', 'web']),
});

// ---------------------------------------------------------------------------
// Submission readiness: a draft can be saved with only the basics, but a listing
// goes to review only when visitors would find it useful. Shared by the form and the API.

export const DESCRIPTION_MIN_LENGTH = 40;
export const SUBMISSION_REQUIREMENTS = ['description', 'address', 'phone', 'email', 'ecoActions'] as const;
export type SubmissionRequirement = (typeof SUBMISSION_REQUIREMENTS)[number];

export interface SubmissionCheckInput {
  descriptionEn?: string | null;
  addressEn?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  facebook?: string | null;
  telegram?: string | null;
  ecoActionCount: number;
}

/** Returns what is still missing before a listing can be submitted for review (empty = ready). */
export function submissionIssues(b: SubmissionCheckInput): SubmissionRequirement[] {
  const filled = (s?: string | null) => !!s && s.trim().length > 0;
  const issues: SubmissionRequirement[] = [];
  if ((b.descriptionEn ?? '').trim().length < DESCRIPTION_MIN_LENGTH) issues.push('description');
  if (!filled(b.addressEn)) issues.push('address');
  // Phone and email are both required so visitors (and moderators) can always reach the business.
  if (!filled(b.phone)) issues.push('phone');
  if (!filled(b.email)) issues.push('email');
  if (b.ecoActionCount < 1) issues.push('ecoActions');
  return issues;
}
