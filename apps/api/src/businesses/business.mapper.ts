import { Prisma } from '@prisma/client';
import { ECO_ACTION_GROUPS, type BusinessCardDto, type BusinessDetailDto, type CategoryDto, type Locale } from '@eco/shared-types';

const ECO_GROUP_ORDER: readonly string[] = ECO_ACTION_GROUPS;

export const cardInclude = {
  translations: true,
  primaryCategory: true,
  province: true,
  district: true,
  logo: { select: { url: true } },
  cover: { select: { url: true } },
} satisfies Prisma.BusinessInclude;

export const detailInclude = {
  ...cardInclude,
  categories: { include: { category: true } },
  services: { include: { service: true } },
  materials: { include: { material: true } },
  ecoActions: { include: { ecoAction: true } },
  openingHours: { orderBy: [{ dayOfWeek: 'asc' }, { opensAt: 'asc' }] },
  images: { include: { media: true }, orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.BusinessInclude;

type CardRow = Prisma.BusinessGetPayload<{ include: typeof cardInclude }>;
type DetailRow = Prisma.BusinessGetPayload<{ include: typeof detailInclude }>;

export function categoryDto(c: CardRow['primaryCategory']): CategoryDto {
  return { id: c.id, slug: c.slug, nameEn: c.nameEn, nameKm: c.nameKm, icon: c.icon, color: c.color, group: c.group, descriptionEn: c.descriptionEn, descriptionKm: c.descriptionKm };
}

function pickTranslation(b: CardRow, locale: Locale) {
  const en = b.translations.find((t) => t.locale === 'en');
  const km = b.translations.find((t) => t.locale === 'km');
  const preferred = (locale === 'km' ? km : en) ?? en ?? km ?? b.translations[0];
  return { preferred, en, km };
}

const shorten = (s: string | null | undefined, n = 180) => (s ? (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s) : null);

export function toCard(b: CardRow, locale: Locale, distanceMeters?: number | null): BusinessCardDto {
  const { preferred, en, km } = pickTranslation(b, locale);
  return {
    id: b.id,
    slug: b.slug,
    name: preferred?.name ?? b.slug,
    nameEn: en?.name ?? preferred?.name ?? b.slug,
    nameKm: km?.name ?? null,
    shortDescription: shorten(preferred?.description),
    status: b.status,
    isVerified: b.isVerified,
    isFeatured: b.isFeatured,
    primaryCategory: categoryDto(b.primaryCategory),
    province: b.province ? { id: b.province.id, slug: b.province.slug, code: b.province.code, nameEn: b.province.nameEn, nameKm: b.province.nameKm } : null,
    district: b.district ? { id: b.district.id, slug: b.district.slug, provinceId: b.district.provinceId, nameEn: b.district.nameEn, nameKm: b.district.nameKm } : null,
    latitude: Number(b.latitude),
    longitude: Number(b.longitude),
    logoUrl: b.logo?.url ?? null,
    coverUrl: b.cover?.url ?? null,
    distanceMeters: distanceMeters ?? null,
    updatedAt: b.updatedAt.toISOString(),
  };
}

export function toDetail(b: DetailRow, locale: Locale): BusinessDetailDto {
  const card = toCard(b, locale);
  const { preferred } = pickTranslation(b, locale);
  return {
    ...card,
    description: preferred?.description ?? null,
    address: preferred?.address ?? null,
    translations: b.translations.map((t) => ({ locale: t.locale, name: t.name, description: t.description, address: t.address })),
    categories: b.categories.map((c) => categoryDto(c.category)),
    services: b.services.map(({ service: s }) => ({ id: s.id, slug: s.slug, nameEn: s.nameEn, nameKm: s.nameKm, icon: s.icon })),
    materials: b.materials.map(({ material: m }) => ({ id: m.id, slug: m.slug, nameEn: m.nameEn, nameKm: m.nameKm, icon: m.icon })),
    ecoActions: b.ecoActions
      .map(({ ecoAction: e }) => e)
      .filter((e) => e.isActive)
      .sort((x, y) => ECO_GROUP_ORDER.indexOf(x.group) - ECO_GROUP_ORDER.indexOf(y.group) || x.sortOrder - y.sortOrder)
      .map((e) => ({ id: e.id, slug: e.slug, nameEn: e.nameEn, nameKm: e.nameKm, group: e.group, sortOrder: e.sortOrder, isActive: e.isActive })),
    openingHours: b.openingHours.map((h) => ({ dayOfWeek: h.dayOfWeek, opensAt: h.opensAt, closesAt: h.closesAt, isClosed: h.isClosed })),
    images: b.images.map((i) => ({ id: i.media.id, url: i.media.url, altText: i.media.altText, width: i.media.width, height: i.media.height, caption: i.caption })),
    phone: b.phone,
    email: b.email,
    website: b.website,
    facebook: b.facebook,
    telegram: b.telegram,
    verifiedAt: b.verifiedAt?.toISOString() ?? null,
    attributionText: b.attributionText,
    ownerId: b.ownerId,
    createdAt: b.createdAt.toISOString(),
  };
}

export function slugify(s: string): string {
  return (
    s
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100) || 'business'
  );
}
