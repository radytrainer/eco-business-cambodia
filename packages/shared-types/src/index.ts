/**
 * Shared enums, permission keys and API envelope types.
 * Enum values mirror the Prisma enums in apps/api/prisma/schema.prisma.
 */

export const LOCALES = ['en', 'km'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export const ROLE_KEYS = [
  'USER',
  'BUSINESS_OWNER',
  'MODERATOR',
  'ADMIN',
  'SUPER_ADMIN',
] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export const BUSINESS_STATUSES = ['DRAFT', 'SUBMITTED', 'PUBLISHED', 'REJECTED', 'ARCHIVED'] as const;
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number];

export const REVIEW_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REPORT_TYPES = ['INCORRECT_INFO', 'PERMANENTLY_CLOSED', 'SUGGESTION', 'INAPPROPRIATE', 'OTHER'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const ARTICLE_TYPES = ['ARTICLE', 'GUIDE', 'NEWS', 'STORY', 'CAMPAIGN', 'RESOURCE', 'VIDEO', 'INFOGRAPHIC'] as const;
export type ArticleType = (typeof ARTICLE_TYPES)[number];

export const CONTENT_STATUSES = ['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const PERMISSION_STATUSES = ['OWNED', 'TRANSFERRED', 'LICENSED', 'PERMISSION_NEEDED', 'UNKNOWN'] as const;
export type PermissionStatus = (typeof PERMISSION_STATUSES)[number];

export const PARTNER_KINDS = ['OWNER_ATTRIBUTION', 'PARTNER', 'SPONSOR'] as const;
export type PartnerKind = (typeof PARTNER_KINDS)[number];

export const CALCULATOR_AUDIENCES = ['INDIVIDUAL', 'BUSINESS'] as const;
export type CalculatorAudience = (typeof CALCULATOR_AUDIENCES)[number];

/** Fine-grained permission keys. Roles are bundles of these (seeded in the DB). */
export const PERMISSIONS = {
  BUSINESS_CREATE: 'business.create',
  BUSINESS_UPDATE_OWN: 'business.update.own',
  BUSINESS_UPDATE_ANY: 'business.update.any',
  BUSINESS_DELETE_ANY: 'business.delete.any',
  BUSINESS_REVIEW: 'business.review',
  BUSINESS_VERIFY: 'business.verify',
  BUSINESS_FEATURE: 'business.feature',
  FAVORITE_MANAGE: 'favorite.manage',
  REPORT_MODERATE: 'report.moderate',
  TAXONOMY_MANAGE: 'taxonomy.manage',
  CONTENT_MANAGE: 'content.manage',
  MEDIA_UPLOAD: 'media.upload',
  MEDIA_MANAGE: 'media.manage',
  CALCULATOR_MANAGE: 'calculator.manage',
  USER_READ: 'user.read',
  USER_MANAGE: 'user.manage',
  ROLE_MANAGE: 'role.manage',
  PARTNER_MANAGE: 'partner.manage',
  ATTRIBUTION_MANAGE: 'attribution.manage',
  SETTINGS_MANAGE: 'settings.manage',
  ANALYTICS_READ: 'analytics.read',
  EXPORT_DATA: 'export.data',
} as const;
export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const P = PERMISSIONS;
const USER_PERMS: PermissionKey[] = [P.FAVORITE_MANAGE, P.BUSINESS_CREATE, P.MEDIA_UPLOAD];
const OWNER_PERMS: PermissionKey[] = [...USER_PERMS, P.BUSINESS_UPDATE_OWN];
const MOD_PERMS: PermissionKey[] = [
  ...OWNER_PERMS,
  P.BUSINESS_REVIEW,
  P.BUSINESS_VERIFY,
  P.REPORT_MODERATE,
  P.USER_READ,
];
const ADMIN_PERMS: PermissionKey[] = [
  ...MOD_PERMS,
  P.BUSINESS_UPDATE_ANY,
  P.BUSINESS_DELETE_ANY,
  P.BUSINESS_FEATURE,
  P.TAXONOMY_MANAGE,
  P.CONTENT_MANAGE,
  P.MEDIA_MANAGE,
  P.CALCULATOR_MANAGE,
  P.USER_MANAGE,
  P.PARTNER_MANAGE,
  P.ANALYTICS_READ,
  P.EXPORT_DATA,
];

/** Default role → permission mapping, used by the seed. Editable later in the DB. */
export const DEFAULT_ROLE_PERMISSIONS: Record<RoleKey, PermissionKey[]> = {
  USER: USER_PERMS,
  BUSINESS_OWNER: OWNER_PERMS,
  MODERATOR: MOD_PERMS,
  ADMIN: ADMIN_PERMS,
  SUPER_ADMIN: Object.values(PERMISSIONS),
};

// ---------- API envelopes ----------
export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: PageMeta;
}
export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string; details?: unknown };
}
export type ApiResponse<T> = ApiSuccess<T> | ApiErrorBody;

// ---------- Common DTO shapes returned by the API ----------
export interface LocalizedName {
  nameEn: string;
  nameKm: string;
}
/** Top-level directory sections (main menu "Eco-Biz Directory"), in display order. */
export const CATEGORY_GROUPS = ['FOOD_DRINK', 'ACCOMMODATION', 'ECO_BUSINESS'] as const;
export type CategoryGroup = (typeof CATEGORY_GROUPS)[number];
/** URL slugs for category groups (?group=food-drink). */
export const CATEGORY_GROUP_SLUGS: Record<CategoryGroup, string> = { FOOD_DRINK: 'food-drink', ACCOMMODATION: 'accommodation', ECO_BUSINESS: 'eco-businesses' };
/**
 * True for licences readers may see (Creative Commons, public domain, a copyright line).
 * Internal permission notes stored in the same field (e.g. "Owner permission to migrate…") are not.
 */
export const isPublicLicence = (l: string | null | undefined) => !!l && /^(cc[\s-]|creative commons|public domain|©|\(c\)|copyright)/i.test(l.trim());

export function categoryGroupFromSlug(slug: string | null | undefined): CategoryGroup | undefined {
  return CATEGORY_GROUPS.find((g) => CATEGORY_GROUP_SLUGS[g] === slug);
}
export interface CategoryDto extends LocalizedName {
  id: string;
  slug: string;
  icon: string;
  color: string;
  group: CategoryGroup;
  descriptionEn?: string | null;
  descriptionKm?: string | null;
  businessCount?: number;
}
export interface ProvinceDto extends LocalizedName {
  id: string;
  slug: string;
  code: string;
  districts?: DistrictDto[];
}
export interface DistrictDto extends LocalizedName {
  id: string;
  slug: string;
  provinceId: string;
}
export interface TaxonomyItemDto extends LocalizedName {
  id: string;
  slug: string;
  icon?: string | null;
}
/** Groups for eco-actions (practical sustainability measures), in display order. */
/** Display order. PLASTIC = general plastic-free policy; TAKEAWAY, DINING, ROOMS and PRODUCTS are the specific plastic areas. */
export const ECO_ACTION_GROUPS = ['ENERGY', 'WATER', 'PLASTIC', 'TAKEAWAY', 'DINING', 'ROOMS', 'PRODUCTS', 'WASTE', 'COMMUNITY'] as const;
export type EcoActionGroup = (typeof ECO_ACTION_GROUPS)[number];
export interface EcoActionDto extends TaxonomyItemDto {
  group: EcoActionGroup;
  sortOrder: number;
  isActive: boolean;
}
export interface OpeningHourDto {
  dayOfWeek: number;
  opensAt: string | null;
  closesAt: string | null;
  isClosed: boolean;
}
export interface MediaDto {
  id: string;
  url: string;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
}
export interface BusinessCardDto {
  id: string;
  slug: string;
  name: string;
  nameEn: string;
  nameKm: string | null;
  shortDescription: string | null;
  status: BusinessStatus;
  isVerified: boolean;
  isFeatured: boolean;
  primaryCategory: CategoryDto;
  province: ProvinceDto | null;
  district: DistrictDto | null;
  latitude: number;
  longitude: number;
  logoUrl: string | null;
  coverUrl: string | null;
  distanceMeters?: number | null;
  updatedAt: string;
}
export interface BusinessDetailDto extends BusinessCardDto {
  description: string | null;
  address: string | null;
  translations: { locale: Locale; name: string; description: string | null; address: string | null }[];
  categories: CategoryDto[];
  services: TaxonomyItemDto[];
  materials: TaxonomyItemDto[];
  ecoActions: EcoActionDto[];
  openingHours: OpeningHourDto[];
  images: (MediaDto & { caption?: string | null })[];
  phone: string | null;
  email: string | null;
  website: string | null;
  facebook: string | null;
  telegram: string | null;
  verifiedAt: string | null;
  attributionText: string | null;
  ownerId: string | null;
  createdAt: string;
}
export interface MapMarkerDto {
  id: string;
  slug: string;
  name: string;
  latitude: number;
  longitude: number;
  categorySlug: string;
  color: string;
  icon: string;
  isVerified: boolean;
}
export interface UserDto {
  id: string;
  email: string;
  name: string;
  locale: Locale;
  roles: RoleKey[];
  permissions: PermissionKey[];
  avatarUrl: string | null;
  createdAt: string;
}
export interface AuthTokensDto {
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken?: string;
  user: UserDto;
}
export interface PartnerDto {
  id: string;
  name: string;
  kind: PartnerKind;
  logoUrl: string;
  url: string | null;
  /** Public caption under the logo, e.g. "Development partner". */
  roleEn: string | null;
  roleKm: string | null;
  sortOrder: number;
  locked: boolean;
}
export interface PublicSettingsDto {
  siteName: string;
  copyrightText: string;
  attributionNote: string | null;
  contactEmail: string | null;
  social: { facebook?: string; instagram?: string; youtube?: string; telegram?: string };
  attributionLogos: PartnerDto[];
  /** PARTNER rows: shown under "Behind this platform". */
  partners: PartnerDto[];
  /** SPONSOR rows: shown under "Proudly supported by". */
  supporters: PartnerDto[];
}
export interface ArticleCardDto {
  id: string;
  slug: string;
  type: ArticleType;
  title: string;
  excerpt: string | null;
  coverUrl: string | null;
  categoryName: string | null;
  categorySlug: string | null;
  publishedAt: string | null;
  availableLocales: Locale[];
  /** External source (publisher) shown on cards for linked content. */
  sourceName: string | null;
  /** VIDEO: link to the video that the page embeds. */
  mediaUrl: string | null;
  language: string | null;
}
export interface ArticleDetailDto extends ArticleCardDto {
  body: string;
  seoTitle: string | null;
  seoDescription: string | null;
  authorName: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  sourceAuthor: string | null;
  license: string | null;
}
export interface CalculatorDto {
  id: string;
  slug: string;
  audience: CalculatorAudience;
  name: string;
  description: string;
  methodology: string;
  coefficientVersion: number;
  coefficients: Record<string, number>;
  sources: { key: string; label: string; url?: string; year?: number }[];
}
/** Visitor numbers from Google Analytics ("active users"). */
export type AdminVisitorsDto =
  | { status: 'not_configured' | 'error' }
  | {
      status: 'ok';
      /** Last 30 minutes */
      activeNow: number;
      today: number;
      last7Days: number;
      last30Days: number;
      byDay: { date: string; count: number }[];
      /** `web`, `Android` or `iOS`, last 30 days */
      byPlatform: { platform: string; count: number }[];
    };

export interface AdminOverviewDto {
  totals: {
    businesses: number;
    published: number;
    verified: number;
    pending: number;
    rejected: number;
    users: number;
    openReports: number;
    pendingChanges: number;
    pendingClaims: number;
  };
  byCategory: { slug: string; name: string; count: number }[];
  byProvince: { slug: string; name: string; count: number }[];
  signupsByDay: { date: string; count: number }[];
  recentBusinesses: { id: string; slug: string; name: string; status: BusinessStatus; createdAt: string }[];
  recentlyUpdated: { id: string; slug: string; name: string; status: BusinessStatus; updatedAt: string }[];
}
