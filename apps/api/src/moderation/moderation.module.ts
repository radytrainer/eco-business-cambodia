import { Controller, ConflictException, Delete, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { PERMISSIONS } from '@eco/shared-types';
import { adminBusinessQuerySchema, businessLocationSchema, businessUpsertSchema, paginationQuerySchema, reportQuerySchema, reportUpdateSchema, reviewDecisionSchema, verifySchema, z } from '@eco/validation';
import { CurrentUser, ReqCtx, RequirePermissions } from '../common/decorators';
import { ApiZodBody, ApiZodQuery, ZBody, ZQuery } from '../common/pipes/zod.pipe';
import { paged } from '../common/interceptors/envelope.interceptor';
import type { AuthUser, RequestContext } from '../common/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PermissionService } from '../auth/permission.service';
import { BusinessesService } from '../businesses/businesses.service';
import { BusinessesModule } from '../businesses/businesses.module';
import { cardInclude, toCard } from '../businesses/business.mapper';

type Decision = z.output<typeof reviewDecisionSchema>;
/** Written by the old-site importer on listings placed at their province centre. */
const NEEDS_PIN_NOTE = 'Location approximate';

@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly perms: PermissionService,
    private readonly businesses: BusinessesService,
  ) {}

  async listBusinesses(q: z.output<typeof adminBusinessQuerySchema>) {
    const where: Prisma.BusinessWhereInput = {
      deletedAt: null,
      ...(q.status ? { status: q.status } : {}),
      ...(q.verified !== undefined ? { isVerified: q.verified } : {}),
      ...(q.category ? { primaryCategory: { slug: q.category } } : {}),
      ...(q.province ? { province: { slug: q.province } } : {}),
      ...(q.q ? { OR: [{ slug: { contains: q.q, mode: 'insensitive' } }, { translations: { some: { name: { contains: q.q, mode: 'insensitive' } } } }] } : {}),
    };
    const field = q.sort.replace('-', '') as 'createdAt' | 'updatedAt' | 'slug';
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.business.findMany({
        where,
        include: { ...cardInclude, owner: { select: { id: true, name: true, email: true } } },
        orderBy: { [field]: q.sort.startsWith('-') ? 'desc' : 'asc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.business.count({ where }),
    ]);
    return paged(
      rows.map((r) => ({ ...toCard(r, 'en'), owner: r.owner, submittedAt: r.submittedAt, createdAt: r.createdAt, isDemo: r.isDemo })),
      q.page,
      q.pageSize,
      total,
    );
  }

  async review(id: string, d: Decision, ctx: RequestContext) {
    const b = await this.prisma.business.findFirst({ where: { id, deletedAt: null } });
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    if (b.status !== 'SUBMITTED') throw new ConflictException({ code: 'INVALID_STATE', message: 'Only submitted businesses can be reviewed' });
    const approve = d.decision === 'APPROVE';
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({
        where: { id },
        data: approve ? { status: 'PUBLISHED', publishedAt: b.publishedAt ?? new Date(), rejectionReason: null } : { status: 'REJECTED', rejectionReason: d.note ?? 'Rejected by moderator' },
      });
      await this.audit.log(ctx, { action: approve ? 'business.approve' : 'business.reject', entityType: 'business', entityId: id, before: { status: b.status }, after: { status: approve ? 'PUBLISHED' : 'REJECTED', note: d.note } }, tx);
    });
    await this.businesses.invalidateCaches();
    if (b.ownerId)
      await this.notifications.notify(b.ownerId, approve ? 'business.approved' : 'business.rejected', approve ? 'Your business is now live' : 'Your business submission needs changes', d.note ?? undefined, { businessId: id, slug: b.slug });
    return { ok: true };
  }

  /**
   * Imported listings the old site had no exact location for: placed at their province centre and kept
   * out of the directory (SUBMITTED) until someone sets the pin. Marked by their migration record.
   * Listings a moderator published anyway stay in the list until their pin is set.
   */
  async needsPin() {
    const records = await this.prisma.migrationRecord.findMany({
      where: { entityType: 'business', entityId: { not: null }, notes: { contains: NEEDS_PIN_NOTE } },
      select: { entityId: true, sourceTable: true, sourceId: true },
    });
    const source = new Map(records.map((r) => [r.entityId!, r]));
    const rows = await this.prisma.business.findMany({
      where: { id: { in: [...source.keys()] }, deletedAt: null, status: { in: ['SUBMITTED', 'PUBLISHED'] } },
      select: {
        id: true, slug: true, status: true, latitude: true, longitude: true, phone: true, website: true, facebook: true, createdAt: true,
        province: { select: { nameEn: true, slug: true } },
        primaryCategory: { select: { nameEn: true } },
        translations: { where: { locale: 'en' }, select: { name: true, address: true } },
      },
      orderBy: [{ province: { nameEn: 'asc' } }, { slug: 'asc' }],
    });
    return rows.map((b) => ({
      id: b.id, slug: b.slug, status: b.status, name: b.translations[0]?.name ?? b.slug, address: b.translations[0]?.address ?? null,
      category: b.primaryCategory.nameEn, province: b.province,
      latitude: Number(b.latitude), longitude: Number(b.longitude),
      phone: b.phone, website: b.website, facebook: b.facebook,
      sourceTable: source.get(b.id)!.sourceTable, sourceId: source.get(b.id)!.sourceId,
    }));
  }

  /** Sets the exact pin; with `publish`, a listing waiting for review goes live at the same time. */
  async setLocation(id: string, l: z.output<typeof businessLocationSchema>, ctx: RequestContext) {
    const b = await this.prisma.business.findFirst({ where: { id, deletedAt: null } });
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    if (l.publish && b.status !== 'SUBMITTED') throw new ConflictException({ code: 'INVALID_STATE', message: 'Only listings waiting for review can be published here' });
    const today = new Date().toISOString().slice(0, 10);
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id }, data: { latitude: l.latitude, longitude: l.longitude } });
      // The listing leaves the "needs a pin" list; the note keeps the history.
      const recs = await tx.migrationRecord.findMany({ where: { entityId: id, notes: { contains: NEEDS_PIN_NOTE } } });
      for (const r of recs) {
        await tx.migrationRecord.update({ where: { id: r.id }, data: { notes: `${r.notes!.replace(NEEDS_PIN_NOTE, 'Location was approximate')} Exact pin set by an administrator on ${today}.`.slice(0, 1000) } });
      }
      await this.audit.log(ctx, { action: 'business.location', entityType: 'business', entityId: id, before: { latitude: Number(b.latitude), longitude: Number(b.longitude) }, after: { latitude: l.latitude, longitude: l.longitude } }, tx);
    });
    if (l.publish) return this.review(id, { decision: 'APPROVE', note: undefined }, ctx);
    await this.businesses.invalidateCaches();
    return { ok: true };
  }

  async verify(id: string, v: z.output<typeof verifySchema>, user: AuthUser, ctx: RequestContext) {
    const b = await this.prisma.business.findFirst({ where: { id, deletedAt: null } });
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    if (v.verified && b.status !== 'PUBLISHED') throw new ConflictException({ code: 'INVALID_STATE', message: 'Only published businesses can be verified' });
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id }, data: { isVerified: v.verified, verifiedAt: v.verified ? new Date() : null } });
      await tx.businessVerification.create({ data: { businessId: id, verified: v.verified, method: v.method, note: v.note ?? null, verifiedById: user.id } });
      await this.audit.log(ctx, { action: v.verified ? 'business.verify' : 'business.unverify', entityType: 'business', entityId: id, after: v }, tx);
    });
    await this.businesses.invalidateCaches();
    if (b.ownerId && v.verified) await this.notifications.notify(b.ownerId, 'business.verified', 'Your business has been verified', undefined, { businessId: id, slug: b.slug });
    return { ok: true };
  }

  async setFeatured(id: string, featured: boolean, ctx: RequestContext) {
    await this.prisma.business.update({ where: { id }, data: { isFeatured: featured } });
    await this.audit.log(ctx, { action: 'business.feature', entityType: 'business', entityId: id, after: { featured } });
    await this.businesses.invalidateCaches();
    return { ok: true };
  }

  async archive(id: string, ctx: RequestContext) {
    const b = await this.prisma.business.update({ where: { id }, data: { status: 'ARCHIVED', deletedAt: new Date() } });
    await this.audit.log(ctx, { action: 'business.delete', entityType: 'business', entityId: id, before: { status: b.status } });
    await this.businesses.invalidateCaches();
    return { ok: true };
  }

  // ---- change requests
  async listChanges(q: z.output<typeof paginationQuerySchema>) {
    const where = { status: 'PENDING' as const };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.businessChangeRequest.findMany({
        where,
        include: { business: { include: cardInclude }, submittedBy: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: 'asc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.businessChangeRequest.count({ where }),
    ]);
    return paged(rows.map((r) => ({ id: r.id, createdAt: r.createdAt, payload: r.payload, submittedBy: r.submittedBy, business: toCard(r.business, 'en') })), q.page, q.pageSize, total);
  }

  async decideChange(id: string, d: Decision, user: AuthUser, ctx: RequestContext) {
    const cr = await this.prisma.businessChangeRequest.findUnique({ where: { id }, include: { business: true } });
    if (!cr) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Change request not found' });
    if (cr.status !== 'PENDING') throw new ConflictException({ code: 'INVALID_STATE', message: 'Change request already decided' });
    if (d.decision === 'APPROVE') {
      const payload = businessUpsertSchema.parse(cr.payload); // re-validate stored payload
      await this.businesses.applyUpdate(cr.businessId, payload, ctx);
    }
    await this.prisma.businessChangeRequest.update({ where: { id }, data: { status: d.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', reviewedById: user.id, reviewedAt: new Date(), reviewNote: d.note ?? null } });
    await this.audit.log(ctx, { action: `change_request.${d.decision.toLowerCase()}`, entityType: 'business_change_request', entityId: id, after: { note: d.note } });
    await this.notifications.notify(cr.submittedById, 'business.change_decided', d.decision === 'APPROVE' ? 'Your business update was approved' : 'Your business update was not approved', d.note ?? undefined, { businessId: cr.businessId, slug: cr.business.slug });
    return { ok: true };
  }

  // ---- claims
  async listClaims(q: z.output<typeof paginationQuerySchema>) {
    const where = { status: 'PENDING' as const };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.businessClaim.findMany({ where, include: { business: { include: cardInclude }, user: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: 'asc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.businessClaim.count({ where }),
    ]);
    return paged(rows.map((r) => ({ id: r.id, evidence: r.evidence, createdAt: r.createdAt, user: r.user, business: toCard(r.business, 'en') })), q.page, q.pageSize, total);
  }

  async decideClaim(id: string, d: Decision, user: AuthUser, ctx: RequestContext) {
    const c = await this.prisma.businessClaim.findUnique({ where: { id }, include: { business: true } });
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Claim not found' });
    if (c.status !== 'PENDING') throw new ConflictException({ code: 'INVALID_STATE', message: 'Claim already decided' });
    const approve = d.decision === 'APPROVE';
    if (approve && c.business.ownerId) throw new ConflictException({ code: 'ALREADY_OWNED', message: 'Business already has an owner' });
    await this.prisma.$transaction(async (tx) => {
      await tx.businessClaim.update({ where: { id }, data: { status: approve ? 'APPROVED' : 'REJECTED', reviewedById: user.id, reviewedAt: new Date(), reviewNote: d.note ?? null } });
      if (approve) {
        await tx.business.update({ where: { id: c.businessId }, data: { ownerId: c.userId } });
        const role = await tx.role.findUniqueOrThrow({ where: { key: 'BUSINESS_OWNER' } });
        await tx.userRole.upsert({ where: { userId_roleId: { userId: c.userId, roleId: role.id } }, create: { userId: c.userId, roleId: role.id }, update: {} });
        await tx.businessClaim.updateMany({ where: { businessId: c.businessId, status: 'PENDING', id: { not: id } }, data: { status: 'REJECTED', reviewNote: 'Another claim was approved', reviewedAt: new Date() } });
      }
      await this.audit.log(ctx, { action: approve ? 'claim.approve' : 'claim.reject', entityType: 'business_claim', entityId: id, after: { businessId: c.businessId, userId: c.userId } }, tx);
    });
    await this.perms.invalidate(c.userId);
    await this.notifications.notify(c.userId, 'business.claim_decided', approve ? 'Your ownership claim was approved' : 'Your ownership claim was not approved', d.note ?? undefined, { businessId: c.businessId });
    return { ok: true };
  }

  // ---- reports
  async listReports(q: z.output<typeof reportQuerySchema>) {
    const where = q.status ? { status: q.status } : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.businessReport.findMany({ where, include: { business: { include: cardInclude }, reporter: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.businessReport.count({ where }),
    ]);
    return paged(
      rows.map((r) => ({ id: r.id, type: r.type, message: r.message, status: r.status, createdAt: r.createdAt, resolutionNote: r.resolutionNote, reporter: r.reporter ?? { email: r.reporterEmail }, business: toCard(r.business, 'en') })),
      q.page,
      q.pageSize,
      total,
    );
  }

  async updateReport(id: string, u: z.output<typeof reportUpdateSchema>, user: AuthUser, ctx: RequestContext) {
    const done = u.status === 'RESOLVED' || u.status === 'DISMISSED';
    const r = await this.prisma.businessReport.update({
      where: { id },
      data: { status: u.status, resolutionNote: u.resolutionNote ?? null, resolvedById: done ? user.id : null, resolvedAt: done ? new Date() : null },
    });
    await this.audit.log(ctx, { action: 'report.update', entityType: 'business_report', entityId: id, after: u });
    if (done && r.reporterId) await this.notifications.notify(r.reporterId, 'report.resolved', 'Thanks — your report has been reviewed', u.resolutionNote ?? undefined, { businessId: r.businessId });
    return { ok: true };
  }
}

const featureSchema = z.object({ featured: z.boolean() });

@ApiTags('moderation')
@ApiBearerAuth()
@Controller('admin')
export class ModerationController {
  constructor(private readonly svc: ModerationService) {}

  @RequirePermissions(PERMISSIONS.BUSINESS_REVIEW)
  @Get('businesses')
  @ApiZodQuery(adminBusinessQuerySchema)
  list(@ZQuery(adminBusinessQuerySchema) q: z.output<typeof adminBusinessQuerySchema>) {
    return this.svc.listBusinesses(q);
  }

  @RequirePermissions(PERMISSIONS.BUSINESS_REVIEW)
  @Get('businesses/needs-pin')
  needsPin() {
    return this.svc.needsPin();
  }

  @RequirePermissions(PERMISSIONS.BUSINESS_REVIEW)
  @Patch('businesses/:id/location')
  @ApiZodBody(businessLocationSchema)
  setLocation(@Param('id', ParseUUIDPipe) id: string, @ZBody(businessLocationSchema) l: z.output<typeof businessLocationSchema>, @ReqCtx() ctx: RequestContext) {
    return this.svc.setLocation(id, l, ctx);
  }

  @RequirePermissions(PERMISSIONS.BUSINESS_REVIEW)
  @Post('businesses/:id/review')
  @HttpCode(200)
  @ApiZodBody(reviewDecisionSchema)
  review(@Param('id', ParseUUIDPipe) id: string, @ZBody(reviewDecisionSchema) d: Decision, @ReqCtx() ctx: RequestContext) {
    return this.svc.review(id, d, ctx);
  }

  @RequirePermissions(PERMISSIONS.BUSINESS_VERIFY)
  @Post('businesses/:id/verify')
  @HttpCode(200)
  @ApiZodBody(verifySchema)
  verify(@Param('id', ParseUUIDPipe) id: string, @ZBody(verifySchema) v: z.output<typeof verifySchema>, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    return this.svc.verify(id, v, user, ctx);
  }

  @RequirePermissions(PERMISSIONS.BUSINESS_FEATURE)
  @Patch('businesses/:id/feature')
  @ApiZodBody(featureSchema)
  feature(@Param('id', ParseUUIDPipe) id: string, @ZBody(featureSchema) b: { featured: boolean }, @ReqCtx() ctx: RequestContext) {
    return this.svc.setFeatured(id, b.featured, ctx);
  }

  @RequirePermissions(PERMISSIONS.BUSINESS_DELETE_ANY)
  @Delete('businesses/:id')
  archive(@Param('id', ParseUUIDPipe) id: string, @ReqCtx() ctx: RequestContext) {
    return this.svc.archive(id, ctx);
  }

  @RequirePermissions(PERMISSIONS.BUSINESS_REVIEW)
  @Get('change-requests')
  changes(@ZQuery(paginationQuerySchema) q: z.output<typeof paginationQuerySchema>) {
    return this.svc.listChanges(q);
  }

  @RequirePermissions(PERMISSIONS.BUSINESS_REVIEW)
  @Post('change-requests/:id/decision')
  @HttpCode(200)
  @ApiZodBody(reviewDecisionSchema)
  decideChange(@Param('id', ParseUUIDPipe) id: string, @ZBody(reviewDecisionSchema) d: Decision, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    return this.svc.decideChange(id, d, user, ctx);
  }

  @RequirePermissions(PERMISSIONS.BUSINESS_REVIEW)
  @Get('claims')
  claims(@ZQuery(paginationQuerySchema) q: z.output<typeof paginationQuerySchema>) {
    return this.svc.listClaims(q);
  }

  @RequirePermissions(PERMISSIONS.BUSINESS_REVIEW)
  @Post('claims/:id/decision')
  @HttpCode(200)
  @ApiZodBody(reviewDecisionSchema)
  decideClaim(@Param('id', ParseUUIDPipe) id: string, @ZBody(reviewDecisionSchema) d: Decision, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    return this.svc.decideClaim(id, d, user, ctx);
  }

  @RequirePermissions(PERMISSIONS.REPORT_MODERATE)
  @Get('reports')
  @ApiZodQuery(reportQuerySchema)
  reports(@ZQuery(reportQuerySchema) q: z.output<typeof reportQuerySchema>) {
    return this.svc.listReports(q);
  }

  @RequirePermissions(PERMISSIONS.REPORT_MODERATE)
  @Patch('reports/:id')
  @ApiZodBody(reportUpdateSchema)
  updateReport(@Param('id', ParseUUIDPipe) id: string, @ZBody(reportUpdateSchema) u: z.output<typeof reportUpdateSchema>, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    return this.svc.updateReport(id, u, user, ctx);
  }
}

@Module({ imports: [BusinessesModule], controllers: [ModerationController], providers: [ModerationService] })
export class ModerationModule {}
