import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { submissionIssues } from '@eco/validation';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { PERMISSIONS, type BusinessCardDto, type Locale, type MapMarkerDto } from '@eco/shared-types';
import type { BusinessSearchQuery, BusinessUpsert, MapQuery } from '@eco/validation';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PermissionService } from '../auth/permission.service';
import { paged } from '../common/interceptors/envelope.interceptor';
import type { AuthUser, RequestContext } from '../common/request-context';
import { cardInclude, detailInclude, slugify, toCard, toDetail } from './business.mapper';

const SEARCH_CACHE = 'biz:search:';
const MAP_CACHE = 'biz:map:';

@Injectable()
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly perms: PermissionService,
  ) {}

  // ------------------------------------------------------------------ public

  async search(q: BusinessSearchQuery) {
    const key = SEARCH_CACHE + createHash('sha1').update(JSON.stringify(q)).digest('hex');
    const { ids, total, distances } = await this.redis.cached(key, 60, () => this.searchIds(q));
    const rows = await this.prisma.business.findMany({ where: { id: { in: ids } }, include: cardInclude });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const items = ids.flatMap((id, i) => {
      const r = byId.get(id);
      return r ? [toCard(r, q.locale, distances[i])] : [];
    });
    return paged(items, q.page, q.pageSize, total);
  }

  private async searchIds(q: BusinessSearchQuery): Promise<{ ids: string[]; total: number; distances: (number | null)[] }> {
    const where: Prisma.Sql[] = [Prisma.sql`b.status = 'PUBLISHED'::"BusinessStatus"`, Prisma.sql`b."deletedAt" IS NULL`];
    const term = q.q?.trim();
    if (term) {
      const like = `%${term.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
      where.push(Prisma.sql`(te.name ILIKE ${like} OR tk.name ILIKE ${like} OR te.description ILIKE ${like} OR similarity(te.name, ${term}) > 0.3)`);
    }
    if (q.category?.length) {
      where.push(Prisma.sql`(EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.id = bc."categoryId"
        WHERE bc."businessId" = b.id AND c.slug = ANY(${q.category}::text[]))
        OR b."primaryCategoryId" IN (SELECT id FROM categories WHERE slug = ANY(${q.category}::text[])))`);
    }
    if (q.group) {
      where.push(Prisma.sql`(b."primaryCategoryId" IN (SELECT id FROM categories WHERE "group" = ${q.group}::"CategoryGroup")
        OR EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.id = bc."categoryId" WHERE bc."businessId" = b.id AND c."group" = ${q.group}::"CategoryGroup"))`);
    }
    if (q.province) where.push(Prisma.sql`b."provinceId" = (SELECT id FROM provinces WHERE slug = ${q.province})`);
    if (q.district) where.push(Prisma.sql`b."districtId" IN (SELECT id FROM districts WHERE slug = ${q.district})`);
    if (q.services?.length) {
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM business_services bs JOIN services s ON s.id = bs."serviceId"
        WHERE bs."businessId" = b.id AND s.slug = ANY(${q.services}::text[]))`);
    }
    if (q.materials?.length) {
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM business_materials bm JOIN recyclable_materials m ON m.id = bm."materialId"
        WHERE bm."businessId" = b.id AND m.slug = ANY(${q.materials}::text[]))`);
    }
    if (q.ecoActions?.length) {
      // every requested eco-action must be present (AND), so filters narrow results
      where.push(Prisma.sql`(SELECT COUNT(DISTINCT e.slug) FROM business_eco_actions be JOIN eco_actions e ON e.id = be."ecoActionId"
        WHERE be."businessId" = b.id AND e."isActive" AND e.slug = ANY(${q.ecoActions}::text[])) = ${new Set(q.ecoActions).size}`);
    }
    if (q.verified !== undefined) where.push(Prisma.sql`b."isVerified" = ${q.verified}`);
    if (q.featured !== undefined) where.push(Prisma.sql`b."isFeatured" = ${q.featured}`);

    const hasPoint = q.lat !== undefined && q.lng !== undefined;
    const point = hasPoint ? Prisma.sql`ST_SetSRID(ST_MakePoint(${q.lng}, ${q.lat}), 4326)::geography` : null;
    if (point && q.radiusKm) where.push(Prisma.sql`ST_DWithin(b.geog, ${point}, ${q.radiusKm * 1000})`);
    const distance = point ? Prisma.sql`ST_Distance(b.geog, ${point})` : Prisma.sql`NULL::float8`;

    let order: Prisma.Sql;
    switch (q.sort) {
      case 'distance':
        order = point ? Prisma.sql`distance ASC NULLS LAST` : Prisma.sql`b."updatedAt" DESC`;
        break;
      case 'newest':
        order = Prisma.sql`b."publishedAt" DESC NULLS LAST, b."createdAt" DESC`;
        break;
      case 'updated':
        order = Prisma.sql`b."updatedAt" DESC`;
        break;
      case 'name':
        order = q.locale === 'km' ? Prisma.sql`COALESCE(tk.name, te.name) ASC` : Prisma.sql`te.name ASC`;
        break;
      default:
        order = term
          ? Prisma.sql`GREATEST(similarity(te.name, ${term}), similarity(COALESCE(tk.name, ''), ${term})) DESC, b."isVerified" DESC`
          : point
            ? Prisma.sql`b."isFeatured" DESC, distance ASC`
            : Prisma.sql`b."isFeatured" DESC, b."isVerified" DESC, b."updatedAt" DESC`;
    }

    const rows = await this.prisma.$queryRaw<{ id: string; distance: number | null; total: bigint }[]>(Prisma.sql`
      SELECT b.id, ${distance} AS distance, COUNT(*) OVER() AS total
      FROM businesses b
      JOIN business_translations te ON te."businessId" = b.id AND te.locale = 'en'::"Locale"
      LEFT JOIN business_translations tk ON tk."businessId" = b.id AND tk.locale = 'km'::"Locale"
      WHERE ${Prisma.join(where, ' AND ')}
      ORDER BY ${order}, b.id
      LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`);

    let total = Number(rows[0]?.total ?? 0);
    if (!rows.length && q.page > 1) {
      const c = await this.prisma.$queryRaw<{ n: bigint }[]>(Prisma.sql`
        SELECT COUNT(*) AS n FROM businesses b
        JOIN business_translations te ON te."businessId" = b.id AND te.locale = 'en'::"Locale"
        LEFT JOIN business_translations tk ON tk."businessId" = b.id AND tk.locale = 'km'::"Locale"
        WHERE ${Prisma.join(where, ' AND ')}`);
      total = Number(c[0]?.n ?? 0);
    }
    return { ids: rows.map((r) => r.id), total, distances: rows.map((r) => (r.distance === null ? null : Math.round(r.distance))) };
  }

  async map(q: MapQuery): Promise<MapMarkerDto[]> {
    const [minLng, minLat, maxLng, maxLat] = q.bbox.map((n) => Math.round(n * 100) / 100) as [number, number, number, number];
    const key = MAP_CACHE + createHash('sha1').update(JSON.stringify({ ...q, bbox: [minLng, minLat, maxLng, maxLat] })).digest('hex');
    return this.redis.cached(key, 60, async () => {
      const where: Prisma.Sql[] = [
        Prisma.sql`b.status = 'PUBLISHED'::"BusinessStatus"`,
        Prisma.sql`b."deletedAt" IS NULL`,
        Prisma.sql`b.geog && ST_MakeEnvelope(${minLng - 0.01}, ${minLat - 0.01}, ${maxLng + 0.01}, ${maxLat + 0.01}, 4326)::geography`,
      ];
      if (q.category?.length) {
        where.push(Prisma.sql`(c.slug = ANY(${q.category}::text[]) OR EXISTS (SELECT 1 FROM business_categories bc JOIN categories c2 ON c2.id = bc."categoryId"
          WHERE bc."businessId" = b.id AND c2.slug = ANY(${q.category}::text[])))`);
      }
      if (q.verified !== undefined) where.push(Prisma.sql`b."isVerified" = ${q.verified}`);
      if (q.q) where.push(Prisma.sql`(te.name ILIKE ${`%${q.q}%`} OR tk.name ILIKE ${`%${q.q}%`})`);
      const rows = await this.prisma.$queryRaw<
        { id: string; slug: string; name_en: string; name_km: string | null; lat: number; lng: number; category_slug: string; color: string; icon: string; verified: boolean }[]
      >(Prisma.sql`
        SELECT b.id, b.slug, te.name AS name_en, tk.name AS name_km, b.latitude::float8 AS lat, b.longitude::float8 AS lng,
               c.slug AS category_slug, c.color, c.icon, b."isVerified" AS verified
        FROM businesses b
        JOIN categories c ON c.id = b."primaryCategoryId"
        JOIN business_translations te ON te."businessId" = b.id AND te.locale = 'en'::"Locale"
        LEFT JOIN business_translations tk ON tk."businessId" = b.id AND tk.locale = 'km'::"Locale"
        WHERE ${Prisma.join(where, ' AND ')}
        LIMIT 3000`);
      return rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: q.locale === 'km' && r.name_km ? r.name_km : r.name_en,
        latitude: r.lat,
        longitude: r.lng,
        categorySlug: r.category_slug,
        color: r.color,
        icon: r.icon,
        isVerified: r.verified,
      }));
    });
  }

  async bySlug(slug: string, locale: Locale, viewer?: AuthUser) {
    const b = await this.prisma.business.findFirst({ where: { slug, deletedAt: null }, include: detailInclude });
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    if (b.status !== 'PUBLISHED' && !this.canManage(b, viewer) && !viewer?.permissions.includes(PERMISSIONS.BUSINESS_REVIEW)) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    }
    return toDetail(b, locale);
  }

  async byId(id: string, locale: Locale, viewer: AuthUser) {
    const b = await this.prisma.business.findFirst({ where: { id, deletedAt: null }, include: detailInclude });
    if (!b || (!this.canManage(b, viewer) && !viewer.permissions.includes(PERMISSIONS.BUSINESS_REVIEW))) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    }
    const pending = await this.prisma.businessChangeRequest.findFirst({ where: { businessId: id, status: 'PENDING' }, orderBy: { createdAt: 'desc' } });
    return { ...toDetail(b, locale), status: b.status, rejectionReason: b.rejectionReason, logoMediaId: b.logoMediaId, coverMediaId: b.coverMediaId, pendingChange: pending ? { id: pending.id, payload: pending.payload, createdAt: pending.createdAt } : null };
  }

  /** Counts a view / contact click. One per IP per business per hour (Redis NX). */
  async track(id: string, kind: 'view' | 'contact', ip: string | undefined) {
    const dedupe = `biz:track:${kind}:${id}:${createHash('sha1').update(ip ?? 'anon').digest('hex').slice(0, 16)}`;
    const fresh = await this.redis.client.set(dedupe, '1', 'EX', 3600, 'NX').catch(() => 'OK');
    if (fresh !== 'OK') return;
    const exists = await this.prisma.business.findFirst({ where: { id, status: 'PUBLISHED', deletedAt: null }, select: { id: true } });
    if (!exists) return;
    const today = new Date(new Date().toISOString().slice(0, 10));
    const field = kind === 'view' ? 'viewCount' : 'contactClickCount';
    const daily = kind === 'view' ? 'views' : 'contactClicks';
    await this.prisma.$transaction([
      this.prisma.business.update({ where: { id }, data: { [field]: { increment: 1 } }, select: { id: true } }),
      this.prisma.businessDailyStat.upsert({
        where: { businessId_date: { businessId: id, date: today } },
        create: { businessId: id, date: today, [daily]: 1 },
        update: { [daily]: { increment: 1 } },
      }),
    ]);
  }

  // ------------------------------------------------------------------ owner

  async mine(user: AuthUser, locale: Locale): Promise<BusinessCardDto[]> {
    const rows = await this.prisma.business.findMany({ where: { ownerId: user.id, deletedAt: null }, include: cardInclude, orderBy: { updatedAt: 'desc' } });
    return rows.map((r) => toCard(r, locale));
  }

  async create(data: BusinessUpsert, user: AuthUser, ctx: RequestContext) {
    await this.assertMediaOwnership(data, user);
    const en = data.translations.find((t) => t.locale === 'en')!;
    const slug = await this.uniqueSlug(slugify(en.name));
    const created = await this.prisma.$transaction(async (tx) => {
      const b = await tx.business.create({
        data: {
          slug,
          status: 'DRAFT',
          ownerId: user.id,
          createdById: user.id,
          ...this.scalarFields(data),
        },
      });
      await this.writeRelations(tx, b.id, data);
      // Creating a business grants the BUSINESS_OWNER role.
      const ownerRole = await tx.role.findUniqueOrThrow({ where: { key: 'BUSINESS_OWNER' } });
      await tx.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: ownerRole.id } }, create: { userId: user.id, roleId: ownerRole.id }, update: {} });
      await this.audit.log(ctx, { action: 'business.create', entityType: 'business', entityId: b.id, after: data }, tx);
      return b;
    });
    await this.perms.invalidate(user.id);
    return this.byId(created.id, 'en', { ...user, permissions: [...user.permissions, PERMISSIONS.BUSINESS_UPDATE_OWN] });
  }

  /**
   * Owners edit drafts / rejected listings directly. Edits to a PUBLISHED listing become a
   * pending change request reviewed by a moderator. Admins (business.update.any) edit directly.
   */
  async update(id: string, data: BusinessUpsert, user: AuthUser, ctx: RequestContext) {
    const b = await this.prisma.business.findFirst({ where: { id, deletedAt: null } });
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    const isAdmin = user.permissions.includes(PERMISSIONS.BUSINESS_UPDATE_ANY);
    if (!isAdmin && !this.canManage(b, user)) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You cannot edit this business' });
    await this.assertMediaOwnership(data, user, id);

    if (b.status === 'PUBLISHED' && !isAdmin) {
      await this.prisma.$transaction(async (tx) => {
        await tx.businessChangeRequest.updateMany({ where: { businessId: id, status: 'PENDING' }, data: { status: 'REJECTED', reviewNote: 'Superseded by a newer change', reviewedAt: new Date() } });
        const cr = await tx.businessChangeRequest.create({ data: { businessId: id, submittedById: user.id, payload: data as unknown as Prisma.InputJsonValue } });
        await this.audit.log(ctx, { action: 'business.change_requested', entityType: 'business', entityId: id, after: { changeRequestId: cr.id } }, tx);
      });
      await this.notifications.notifyPermission(PERMISSIONS.BUSINESS_REVIEW, 'moderation.change_request', 'A business update is waiting for review', undefined, { businessId: id });
      return { business: await this.byId(id, 'en', user), pendingChange: true };
    }

    await this.applyUpdate(id, data, ctx, b);
    return { business: await this.byId(id, 'en', user), pendingChange: false };
  }

  /** Writes an update straight to the listing (used by admins and when approving change requests). */
  async applyUpdate(id: string, data: BusinessUpsert, ctx: RequestContext, before?: unknown) {
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id }, data: this.scalarFields(data) });
      await this.writeRelations(tx, id, data);
      await this.audit.log(ctx, { action: 'business.update', entityType: 'business', entityId: id, before, after: data }, tx);
    });
    await this.invalidateCaches();
  }

  async submit(id: string, user: AuthUser, ctx: RequestContext) {
    const b = await this.prisma.business.findFirst({ where: { id, deletedAt: null } });
    if (!b || !this.canManage(b, user)) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    if (!['DRAFT', 'REJECTED'].includes(b.status)) throw new ConflictException({ code: 'INVALID_STATE', message: `Cannot submit a business with status ${b.status}` });
    // Drafts can be incomplete; a listing goes to review only with the information visitors need.
    const en = await this.prisma.businessTranslation.findFirst({ where: { businessId: id, locale: 'en' }, select: { description: true, address: true } });
    const missing = submissionIssues({
      descriptionEn: en?.description, addressEn: en?.address,
      phone: b.phone, email: b.email, website: b.website, facebook: b.facebook, telegram: b.telegram,
      ecoActionCount: await this.prisma.businessEcoAction.count({ where: { businessId: id } }),
    });
    if (missing.length) {
      throw new UnprocessableEntityException({ code: 'INCOMPLETE_LISTING', message: `Complete the listing before submitting: ${missing.join(', ')}`, details: missing.map((m) => ({ path: [m], message: `Required: ${m}` })) });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id }, data: { status: 'SUBMITTED', submittedAt: new Date(), rejectionReason: null } });
      await this.audit.log(ctx, { action: 'business.submit', entityType: 'business', entityId: id, before: { status: b.status }, after: { status: 'SUBMITTED' } }, tx);
    });
    await this.notifications.notifyPermission(PERMISSIONS.BUSINESS_REVIEW, 'moderation.submission', 'A new business is waiting for review', undefined, { businessId: id });
    return this.byId(id, 'en', user);
  }

  async stats(id: string, user: AuthUser) {
    const b = await this.prisma.business.findFirst({ where: { id, deletedAt: null }, select: { ownerId: true } });
    if (!b || (b.ownerId !== user.id && !user.permissions.includes(PERMISSIONS.ANALYTICS_READ))) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    const since = new Date(Date.now() - 30 * 86400_000);
    const rows = await this.prisma.businessDailyStat.findMany({ where: { businessId: id, date: { gte: since } }, orderBy: { date: 'asc' } });
    return rows.map((r) => ({ date: r.date.toISOString().slice(0, 10), views: r.views, contactClicks: r.contactClicks }));
  }

  async claim(id: string, evidence: string, user: AuthUser, ctx: RequestContext) {
    const b = await this.prisma.business.findFirst({ where: { id, deletedAt: null, status: 'PUBLISHED' } });
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    if (b.ownerId) throw new ConflictException({ code: 'ALREADY_OWNED', message: 'This business already has an owner' });
    const open = await this.prisma.businessClaim.findFirst({ where: { businessId: id, userId: user.id, status: 'PENDING' } });
    if (open) throw new ConflictException({ code: 'CLAIM_PENDING', message: 'You already have a pending claim for this business' });
    const c = await this.prisma.businessClaim.create({ data: { businessId: id, userId: user.id, evidence } });
    await this.audit.log(ctx, { action: 'business.claim', entityType: 'business', entityId: id, after: { claimId: c.id } });
    await this.notifications.notifyPermission(PERMISSIONS.BUSINESS_REVIEW, 'moderation.claim', 'A business ownership claim is waiting for review', undefined, { businessId: id });
    return { id: c.id };
  }

  async report(id: string, input: { type: string; message: string; email?: string }, user: AuthUser | undefined, ctx: RequestContext) {
    const b = await this.prisma.business.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    if (!user && !input.email) throw new BadRequestException({ code: 'EMAIL_REQUIRED', message: 'Please provide an email address so we can follow up' });
    const r = await this.prisma.businessReport.create({
      data: { businessId: id, reporterId: user?.id ?? null, reporterEmail: user ? null : input.email, type: input.type as never, message: input.message },
    });
    await this.audit.log(ctx, { action: 'report.create', entityType: 'business_report', entityId: r.id });
    return { id: r.id };
  }

  // ------------------------------------------------------------------ helpers

  canManage(b: { ownerId: string | null }, user?: AuthUser) {
    if (!user) return false;
    return (b.ownerId === user.id && user.permissions.includes(PERMISSIONS.BUSINESS_UPDATE_OWN)) || user.permissions.includes(PERMISSIONS.BUSINESS_UPDATE_ANY);
  }

  async invalidateCaches() {
    await Promise.all([this.redis.delPrefix(SEARCH_CACHE), this.redis.delPrefix(MAP_CACHE)]);
  }

  private scalarFields(d: BusinessUpsert) {
    return {
      primaryCategoryId: d.primaryCategoryId,
      provinceId: d.provinceId,
      districtId: d.districtId ?? null,
      latitude: new Prisma.Decimal(d.latitude.toFixed(6)),
      longitude: new Prisma.Decimal(d.longitude.toFixed(6)),
      phone: d.phone ?? null,
      email: d.email ?? null,
      website: d.website ?? null,
      facebook: d.facebook ?? null,
      telegram: d.telegram ?? null,
      logoMediaId: d.logoMediaId ?? null,
      coverMediaId: d.coverMediaId ?? null,
    };
  }

  private async writeRelations(tx: Prisma.TransactionClient, businessId: string, d: BusinessUpsert) {
    if (d.districtId) {
      const dist = await tx.district.findUnique({ where: { id: d.districtId }, select: { provinceId: true } });
      if (!dist || dist.provinceId !== d.provinceId) throw new BadRequestException({ code: 'INVALID_DISTRICT', message: 'District does not belong to the selected province' });
    }
    await tx.businessTranslation.deleteMany({ where: { businessId } });
    await tx.businessTranslation.createMany({ data: d.translations.map((t) => ({ businessId, locale: t.locale, name: t.name, description: t.description ?? null, address: t.address ?? null })) });
    const categoryIds = [...new Set([d.primaryCategoryId, ...d.categoryIds])];
    await tx.businessCategory.deleteMany({ where: { businessId } });
    await tx.businessCategory.createMany({ data: categoryIds.map((categoryId) => ({ businessId, categoryId })) });
    await tx.businessService.deleteMany({ where: { businessId } });
    if (d.serviceIds.length) await tx.businessService.createMany({ data: [...new Set(d.serviceIds)].map((serviceId) => ({ businessId, serviceId })) });
    await tx.businessMaterial.deleteMany({ where: { businessId } });
    if (d.materialIds.length) await tx.businessMaterial.createMany({ data: [...new Set(d.materialIds)].map((materialId) => ({ businessId, materialId })) });
    await tx.businessEcoAction.deleteMany({ where: { businessId } });
    if (d.ecoActionIds.length) await tx.businessEcoAction.createMany({ data: [...new Set(d.ecoActionIds)].map((ecoActionId) => ({ businessId, ecoActionId })) });
    await tx.businessOpeningHour.deleteMany({ where: { businessId } });
    if (d.openingHours.length)
      await tx.businessOpeningHour.createMany({
        data: d.openingHours.map((h) => ({ businessId, dayOfWeek: h.dayOfWeek, opensAt: h.isClosed ? null : h.opensAt, closesAt: h.isClosed ? null : h.closesAt, isClosed: h.isClosed })),
      });
    await tx.businessImage.deleteMany({ where: { businessId } });
    if (d.imageMediaIds.length) await tx.businessImage.createMany({ data: [...new Set(d.imageMediaIds)].map((mediaId, i) => ({ businessId, mediaId, sortOrder: i })) });
  }

  /** Users may only attach media they uploaded themselves (or that are already on this business). */
  private async assertMediaOwnership(d: BusinessUpsert, user: AuthUser, businessId?: string) {
    if (user.permissions.includes(PERMISSIONS.MEDIA_MANAGE)) return;
    const ids = [...new Set([d.logoMediaId, d.coverMediaId, ...d.imageMediaIds].filter((x): x is string => !!x))];
    if (!ids.length) return;
    const media = await this.prisma.mediaFile.findMany({ where: { id: { in: ids }, deletedAt: null }, select: { id: true, uploadedById: true } });
    let existing = new Set<string>();
    if (businessId) {
      const b = await this.prisma.business.findUnique({ where: { id: businessId }, select: { logoMediaId: true, coverMediaId: true, images: { select: { mediaId: true } } } });
      existing = new Set([b?.logoMediaId, b?.coverMediaId, ...(b?.images.map((i) => i.mediaId) ?? [])].filter((x): x is string => !!x));
    }
    const ok = new Set(media.filter((m) => m.uploadedById === user.id || existing.has(m.id)).map((m) => m.id));
    if (ids.some((id) => !ok.has(id))) throw new ForbiddenException({ code: 'MEDIA_NOT_OWNED', message: 'One or more images cannot be used' });
  }

  private async uniqueSlug(base: string) {
    const taken = await this.prisma.business.findUnique({ where: { slug: base }, select: { id: true } });
    return taken ? `${base}-${randomBytes(3).toString('hex')}` : base;
  }
}
