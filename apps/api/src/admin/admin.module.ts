import { BadRequestException, Controller, Delete, ForbiddenException, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Put, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import ExcelJS from 'exceljs';
import { PERMISSIONS, ROLE_KEYS, type AdminOverviewDto, type RoleKey } from '@eco/shared-types';
import { adminUserQuerySchema, adminUserUpdateSchema, auditQuerySchema, paginationQuerySchema, z } from '@eco/validation';
import { CurrentUser, ReqCtx, RequirePermissions } from '../common/decorators';
import { ApiZodBody, ApiZodQuery, ZBody, ZQuery } from '../common/pipes/zod.pipe';
import { paged } from '../common/interceptors/envelope.interceptor';
import type { AuthUser, RequestContext } from '../common/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PermissionService } from '../auth/permission.service';

const PRIVILEGED: RoleKey[] = ['ADMIN', 'SUPER_ADMIN'];
import { csvEscape } from '../common/csv';
import { verifyMigration } from '../migration/verify-migration';
import { PERMISSION_STATUSES } from '../migration/legacy-import';

const contactMessageQuerySchema = paginationQuerySchema.extend({ status: z.enum(['open', 'handled', 'all']).default('all') });
const contactMessageUpdateSchema = z.object({ handled: z.boolean().default(true) }).optional();
const exportQuery = z.object({ format: z.enum(['csv', 'xlsx']).default('csv') });
const migrationQuery = paginationQuerySchema.extend({
  sourceSystem: z.string().trim().max(60).optional(),
  permissionStatus: z.enum(PERMISSION_STATUSES).optional(),
  q: z.string().trim().max(120).optional(),
});


@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly perms: PermissionService,
  ) {}

  @RequirePermissions(PERMISSIONS.ANALYTICS_READ)
  @Get('overview')
  async overview(): Promise<AdminOverviewDto> {
    const live = { deletedAt: null };
    const [businesses, published, verified, pending, rejected, users, openReports, pendingChanges, pendingClaims] = await this.prisma.$transaction([
      this.prisma.business.count({ where: live }),
      this.prisma.business.count({ where: { ...live, status: 'PUBLISHED' } }),
      this.prisma.business.count({ where: { ...live, isVerified: true } }),
      this.prisma.business.count({ where: { ...live, status: 'SUBMITTED' } }),
      this.prisma.business.count({ where: { ...live, status: 'REJECTED' } }),
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.businessReport.count({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } } }),
      this.prisma.businessChangeRequest.count({ where: { status: 'PENDING' } }),
      this.prisma.businessClaim.count({ where: { status: 'PENDING' } }),
    ]);
    const byCategory = await this.prisma.$queryRaw<{ slug: string; name: string; count: bigint }[]>(Prisma.sql`
      SELECT c.slug, c."nameEn" AS name, COUNT(b.id) AS count FROM categories c
      LEFT JOIN businesses b ON b."primaryCategoryId" = c.id AND b."deletedAt" IS NULL AND b.status = 'PUBLISHED'
      GROUP BY c.id ORDER BY count DESC, c."nameEn"`);
    const byProvince = await this.prisma.$queryRaw<{ slug: string; name: string; count: bigint }[]>(Prisma.sql`
      SELECT p.slug, p."nameEn" AS name, COUNT(b.id) AS count FROM provinces p
      JOIN businesses b ON b."provinceId" = p.id AND b."deletedAt" IS NULL AND b.status = 'PUBLISHED'
      GROUP BY p.id ORDER BY count DESC LIMIT 12`);
    const signups = await this.prisma.$queryRaw<{ date: Date; count: bigint }[]>(Prisma.sql`
      SELECT d::date AS date, COUNT(u.id) AS count
      FROM generate_series(current_date - interval '29 days', current_date, interval '1 day') d
      LEFT JOIN users u ON u."createdAt"::date = d::date
      GROUP BY d ORDER BY d`);
    const nameOf = (t: { locale: string; name: string }[]) => t.find((x) => x.locale === 'en')?.name ?? '';
    const [recent, updated] = await Promise.all([
      this.prisma.business.findMany({ where: live, orderBy: { createdAt: 'desc' }, take: 8, include: { translations: true } }),
      this.prisma.business.findMany({ where: live, orderBy: { updatedAt: 'desc' }, take: 8, include: { translations: true } }),
    ]);
    return {
      totals: { businesses, published, verified, pending, rejected, users, openReports, pendingChanges, pendingClaims },
      byCategory: byCategory.map((r) => ({ slug: r.slug, name: r.name, count: Number(r.count) })),
      byProvince: byProvince.map((r) => ({ slug: r.slug, name: r.name, count: Number(r.count) })),
      signupsByDay: signups.map((r) => ({ date: r.date.toISOString().slice(0, 10), count: Number(r.count) })),
      recentBusinesses: recent.map((b) => ({ id: b.id, slug: b.slug, name: nameOf(b.translations), status: b.status, createdAt: b.createdAt.toISOString() })),
      recentlyUpdated: updated.map((b) => ({ id: b.id, slug: b.slug, name: nameOf(b.translations), status: b.status, updatedAt: b.updatedAt.toISOString() })),
    };
  }

  // ---------------- users
  @RequirePermissions(PERMISSIONS.USER_READ)
  @Get('users')
  @ApiZodQuery(adminUserQuerySchema)
  async users(@ZQuery(adminUserQuerySchema) q: z.output<typeof adminUserQuerySchema>) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(q.status ? { status: q.status } : {}),
      ...(q.role ? { roles: { some: { role: { key: q.role } } } } : {}),
      ...(q.q ? { OR: [{ email: { contains: q.q, mode: 'insensitive' } }, { name: { contains: q.q, mode: 'insensitive' } }] } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: { id: true, email: true, name: true, status: true, locale: true, createdAt: true, lastLoginAt: true, roles: { select: { role: { select: { key: true } } } }, _count: { select: { ownedBusinesses: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return paged(rows.map((u) => ({ ...u, roles: u.roles.map((r) => r.role.key), businessCount: u._count.ownedBusinesses, _count: undefined })), q.page, q.pageSize, total);
  }

  /**
   * Update roles / status. Only holders of role.manage (SUPER_ADMIN) may grant or remove
   * ADMIN / SUPER_ADMIN, or modify another administrator. Users cannot change themselves.
   */
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  @Patch('users/:id')
  @ApiZodBody(adminUserUpdateSchema)
  async updateUser(@Param('id', ParseUUIDPipe) id: string, @ZBody(adminUserUpdateSchema) b: z.output<typeof adminUserUpdateSchema>, @CurrentUser() actor: AuthUser, @ReqCtx() ctx: RequestContext) {
    if (id === actor.id) throw new BadRequestException({ code: 'SELF_MODIFICATION', message: 'You cannot change your own roles or status' });
    const target = await this.prisma.user.findFirst({ where: { id, deletedAt: null }, include: { roles: { include: { role: true } } } });
    if (!target) throw new NotFoundException({ code: 'NOT_FOUND', message: 'User not found' });
    const current = target.roles.map((r) => r.role.key as RoleKey);
    const canManageRoles = actor.permissions.includes(PERMISSIONS.ROLE_MANAGE);
    const touchesPrivileged = current.some((r) => PRIVILEGED.includes(r)) || (b.roles ?? []).some((r) => PRIVILEGED.includes(r));
    if (touchesPrivileged && !canManageRoles) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only a super administrator can manage administrators' });

    await this.prisma.$transaction(async (tx) => {
      if (b.roles) {
        const roles = await tx.role.findMany({ where: { key: { in: b.roles } } });
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.userRole.createMany({ data: roles.map((r) => ({ userId: id, roleId: r.id })) });
      }
      if (b.status) {
        await tx.user.update({ where: { id }, data: { status: b.status } });
        if (b.status === 'SUSPENDED') await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      await this.audit.log(ctx, { action: 'user.update', entityType: 'user', entityId: id, before: { roles: current, status: target.status }, after: b }, tx);
    });
    await this.perms.invalidate(id);
    return { ok: true };
  }

  // ---------------- roles & permissions
  @RequirePermissions(PERMISSIONS.USER_READ)
  @Get('roles')
  roles() {
    return this.prisma.role.findMany({ include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } }, orderBy: { name: 'asc' } });
  }

  @RequirePermissions(PERMISSIONS.ROLE_MANAGE)
  @Get('permissions')
  permissions() {
    return this.prisma.permission.findMany({ orderBy: { key: 'asc' } });
  }

  @RequirePermissions(PERMISSIONS.ROLE_MANAGE)
  @Put('roles/:key/permissions')
  async setRolePermissions(@Param('key') key: string, @ZBody(z.object({ permissions: z.array(z.string().max(80)) })) b: { permissions: string[] }, @ReqCtx() ctx: RequestContext) {
    if (!(ROLE_KEYS as readonly string[]).includes(key)) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Role not found' });
    if (key === 'SUPER_ADMIN') throw new BadRequestException({ code: 'PROTECTED_ROLE', message: 'Super administrator permissions cannot be reduced' });
    const role = await this.prisma.role.findUniqueOrThrow({ where: { key }, include: { permissions: { include: { permission: true } }, users: { select: { userId: true } } } });
    const perms = await this.prisma.permission.findMany({ where: { key: { in: b.permissions } } });
    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
      this.prisma.rolePermission.createMany({ data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })) }),
    ]);
    await this.audit.log(ctx, { action: 'role.permissions', entityType: 'role', entityId: role.id, before: role.permissions.map((p) => p.permission.key), after: perms.map((p) => p.key) });
    await Promise.all(role.users.map((u) => this.perms.invalidate(u.userId)));
    return { ok: true };
  }

  // ---------------- audit
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  @Get('audit-logs')
  @ApiZodQuery(auditQuerySchema)
  async auditLogs(@ZQuery(auditQuerySchema) q: z.output<typeof auditQuerySchema>) {
    const where: Prisma.AuditLogWhereInput = {
      ...(q.entityType ? { entityType: q.entityType } : {}),
      ...(q.entityId ? { entityId: q.entityId } : {}),
      ...(q.actorId ? { actorId: q.actorId } : {}),
      ...(q.action ? { action: { startsWith: q.action } } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({ where, include: { actor: { select: { name: true, email: true } } }, orderBy: { id: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.auditLog.count({ where }),
    ]);
    return paged(rows.map((r) => ({ ...r, id: r.id.toString() })), q.page, q.pageSize, total);
  }

  // ---------------- contact messages
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Get('contact-messages')
  async contactMessages(@ZQuery(contactMessageQuerySchema) q: z.output<typeof contactMessageQuerySchema>) {
    const where = q.status === 'open' ? { handled: false } : q.status === 'handled' ? { handled: true } : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.contactMessage.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.contactMessage.count({ where }),
    ]);
    return paged(rows, q.page, q.pageSize, total);
  }

  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Get('contact-messages/counts')
  async contactMessageCounts() {
    const [open, handled] = await Promise.all([this.prisma.contactMessage.count({ where: { handled: false } }), this.prisma.contactMessage.count({ where: { handled: true } })]);
    return { open, handled, all: open + handled };
  }

  /** Marks a message handled (default) or back to open. Body is optional for older clients. */
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Patch('contact-messages/:id')
  async markHandled(@Param('id', ParseUUIDPipe) id: string, @ZBody(contactMessageUpdateSchema) b: z.output<typeof contactMessageUpdateSchema>, @ReqCtx() ctx: RequestContext) {
    const m = await this.prisma.contactMessage.findUnique({ where: { id } });
    if (!m) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Message not found' });
    const handled = b?.handled ?? true;
    await this.prisma.contactMessage.update({ where: { id }, data: { handled } });
    await this.audit.log(ctx, { action: handled ? 'contact_message.handled' : 'contact_message.reopened', entityType: 'contact_message', entityId: id, before: { handled: m.handled }, after: { handled } });
    return { ok: true, handled };
  }

  /** Deletes a message (e.g. spam). The audit entry keeps who deleted it and when, not the message text. */
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Delete('contact-messages/:id')
  async deleteMessage(@Param('id', ParseUUIDPipe) id: string, @ReqCtx() ctx: RequestContext) {
    const m = await this.prisma.contactMessage.findUnique({ where: { id } });
    if (!m) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Message not found' });
    await this.prisma.contactMessage.delete({ where: { id } });
    await this.audit.log(ctx, { action: 'contact_message.delete', entityType: 'contact_message', entityId: id, before: { createdAt: m.createdAt, handled: m.handled } });
    return { ok: true };
  }

  // ---------------- content migration record (Phase 7), for administrator review
  @RequirePermissions(PERMISSIONS.ATTRIBUTION_MANAGE)
  @Get('migration-records')
  @ApiZodQuery(migrationQuery)
  async migrationRecords(@ZQuery(migrationQuery) q: z.output<typeof migrationQuery>) {
    const where: Prisma.MigrationRecordWhereInput = {
      ...(q.sourceSystem ? { sourceSystem: q.sourceSystem } : {}),
      ...(q.permissionStatus ? { permissionStatus: q.permissionStatus } : {}),
      ...(q.q ? { OR: [{ sourceId: { contains: q.q, mode: 'insensitive' } }, { originalAuthor: { contains: q.q, mode: 'insensitive' } }] } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.migrationRecord.findMany({ where, orderBy: { migratedAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.migrationRecord.count({ where }),
    ]);
    const bizIds = rows.filter((r) => r.entityType === 'business' && r.entityId).map((r) => r.entityId!);
    const userIds = [...new Set(rows.map((r) => r.migratedById).filter((x): x is string => !!x))];
    const [biz, users] = await Promise.all([
      this.prisma.business.findMany({ where: { id: { in: bizIds } }, select: { id: true, slug: true, status: true, deletedAt: true, translations: { where: { locale: 'en' }, select: { name: true } } } }),
      this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } }),
    ]);
    const bMap = new Map(biz.map((b) => [b.id, b]));
    const uMap = new Map(users.map((u) => [u.id, u]));
    const items = rows.map((r) => {
      const b = r.entityId ? bMap.get(r.entityId) : undefined;
      return {
        ...r,
        entity: b ? { slug: b.slug, name: b.translations[0]?.name ?? b.slug, status: b.status, deleted: !!b.deletedAt } : null,
        migratedBy: r.migratedById ? uMap.get(r.migratedById) ?? null : null,
      };
    });
    return paged(items, q.page, q.pageSize, total);
  }

  @RequirePermissions(PERMISSIONS.ATTRIBUTION_MANAGE)
  @Get('migration-records/verify')
  async verifyMigrationRecords(@ZQuery(z.object({ sourceSystem: z.string().trim().max(60).optional() })) q: { sourceSystem?: string }) {
    return verifyMigration(this.prisma, q.sourceSystem);
  }

  // ---------------- exports (streamed; capped at 50k rows)
  @RequirePermissions(PERMISSIONS.EXPORT_DATA)
  @Get('export/:entity')
  async export(@Param('entity') entity: string, @ZQuery(exportQuery) q: { format: 'csv' | 'xlsx' }, @Res() res: Response, @ReqCtx() ctx: RequestContext, @CurrentUser() user: AuthUser) {
    let columns: string[];
    let rows: Record<string, unknown>[];
    if (entity === 'businesses') {
      const data = await this.prisma.business.findMany({
        where: { deletedAt: null },
        include: { translations: true, primaryCategory: true, province: true, district: true, owner: { select: { email: true } } },
        orderBy: { createdAt: 'asc' },
        take: 50_000,
      });
      columns = ['id', 'slug', 'nameEn', 'nameKm', 'status', 'verified', 'featured', 'category', 'province', 'district', 'latitude', 'longitude', 'phone', 'email', 'website', 'ownerEmail', 'views', 'contactClicks', 'isDemo', 'createdAt', 'updatedAt'];
      rows = data.map((b) => ({
        id: b.id, slug: b.slug, nameEn: b.translations.find((t) => t.locale === 'en')?.name, nameKm: b.translations.find((t) => t.locale === 'km')?.name,
        status: b.status, verified: b.isVerified, featured: b.isFeatured, category: b.primaryCategory.slug, province: b.province.nameEn, district: b.district?.nameEn,
        latitude: Number(b.latitude), longitude: Number(b.longitude), phone: b.phone, email: b.email, website: b.website, ownerEmail: b.owner?.email,
        views: b.viewCount, contactClicks: b.contactClickCount, isDemo: b.isDemo, createdAt: b.createdAt, updatedAt: b.updatedAt,
      }));
    } else if (entity === 'users') {
      const data = await this.prisma.user.findMany({ where: { deletedAt: null }, include: { roles: { include: { role: true } } }, orderBy: { createdAt: 'asc' }, take: 50_000 });
      columns = ['id', 'email', 'name', 'status', 'roles', 'createdAt', 'lastLoginAt'];
      rows = data.map((u) => ({ id: u.id, email: u.email, name: u.name, status: u.status, roles: u.roles.map((r) => r.role.key).join('|'), createdAt: u.createdAt, lastLoginAt: u.lastLoginAt }));
    } else if (entity === 'reports') {
      const data = await this.prisma.businessReport.findMany({ include: { business: { select: { slug: true } } }, orderBy: { createdAt: 'asc' }, take: 50_000 });
      columns = ['id', 'business', 'type', 'status', 'message', 'createdAt', 'resolvedAt'];
      rows = data.map((r) => ({ id: r.id, business: r.business.slug, type: r.type, status: r.status, message: r.message, createdAt: r.createdAt, resolvedAt: r.resolvedAt }));
    } else if (entity === 'migration') {
      // the migration log also needs the permission that guards the migration review page
      if (!user.permissions.includes(PERMISSIONS.ATTRIBUTION_MANAGE)) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Missing permission' });
      const data = await this.prisma.migrationRecord.findMany({ orderBy: { migratedAt: 'asc' }, take: 50_000 });
      columns = ['id', 'sourceSystem', 'sourceTable', 'sourceId', 'entityType', 'entityId', 'permissionStatus', 'license', 'originalAuthor', 'migratedById', 'migratedAt', 'notes'];
      rows = data.map((r) => ({ ...r }));
    } else throw new NotFoundException({ code: 'NOT_FOUND', message: 'Unknown export' });

    await this.audit.log(ctx, { action: 'data.export', entityType: entity, after: { format: q.format, rows: rows.length } });
    const filename = `${entity}-${new Date().toISOString().slice(0, 10)}.${q.format}`;
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    if (q.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.write('\uFEFF' + columns.join(',') + '\n'); // BOM so Excel reads Khmer UTF-8 correctly
      for (const r of rows) res.write(columns.map((c) => csvEscape(r[c])).join(',') + '\n');
      return res.end();
    }
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(entity);
    ws.columns = columns.map((c) => ({ header: c, key: c, width: 20 }));
    rows.forEach((r) => ws.addRow(r));
    ws.getRow(1).font = { bold: true };
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    await wb.xlsx.write(res);
    res.end();
  }
}

@Module({ controllers: [AdminController] })
export class AdminModule {}
