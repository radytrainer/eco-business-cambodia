import { Controller, Delete, Get, HttpCode, Module, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { contactSchema, paginationQuerySchema, pushTokenSchema, updateProfileSchema, z } from '@eco/validation';
import { CurrentUser, Public, ReqCtx } from '../common/decorators';
import { ApiZodBody, ZBody, ZQuery } from '../common/pipes/zod.pipe';
import { paged } from '../common/interceptors/envelope.interceptor';
import type { AuthUser, RequestContext } from '../common/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';

@ApiTags('system')
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get('health')
  async health() {
    const db = await this.prisma.$queryRaw`SELECT 1`.then(() => 'ok').catch(() => 'down');
    const cache = await this.redis.client.ping().then(() => 'ok').catch(() => 'down');
    return { status: db === 'ok' ? 'ok' : 'degraded', db, redis: cache, time: new Date().toISOString() };
  }

  @Public()
  @Get('stats/public')
  stats() {
    return this.redis.cached('stats:public', 300, async () => {
      const live = { status: 'PUBLISHED' as const, deletedAt: null };
      const [businesses, verified, categories, provinces] = await this.prisma.$transaction([
        this.prisma.business.count({ where: live }),
        this.prisma.business.count({ where: { ...live, isVerified: true } }),
        this.prisma.category.count({ where: { isActive: true } }),
        this.prisma.province.count({ where: { businesses: { some: live } } }),
      ]);
      return { businesses, verified, categories, provinces };
    });
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 600_000 } })
  @Post('contact')
  @ApiZodBody(contactSchema)
  async contact(@ZBody(contactSchema) b: z.output<typeof contactSchema>) {
    if (b.website) return { id: 'ok' }; // honeypot
    const m = await this.prisma.contactMessage.create({ data: { name: b.name, email: b.email, topic: b.topic, message: b.message } });
    return { id: m.id };
  }
}

@ApiTags('users')
@ApiBearerAuth()
@Controller()
export class MeController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  @Patch('users/me')
  @ApiZodBody(updateProfileSchema)
  async updateMe(@CurrentUser() user: AuthUser, @ZBody(updateProfileSchema) b: z.output<typeof updateProfileSchema>, @ReqCtx() ctx: RequestContext) {
    await this.prisma.user.update({ where: { id: user.id }, data: b });
    await this.audit.log(ctx, { action: 'user.profile_update', entityType: 'user', entityId: user.id, after: b });
    return this.auth.me(user.id);
  }

  /** Account deletion: anonymises personal data, keeps audit trail integrity. */
  @Delete('users/me')
  async deleteMe(@CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    await this.prisma.$transaction([
      this.prisma.refreshToken.deleteMany({ where: { userId: user.id } }),
      this.prisma.pushToken.deleteMany({ where: { userId: user.id } }),
      this.prisma.favorite.deleteMany({ where: { userId: user.id } }),
      this.prisma.user.update({ where: { id: user.id }, data: { deletedAt: new Date(), status: 'SUSPENDED', email: `deleted-${user.id}@invalid.local`, name: 'Deleted user', passwordHash: '!' } }),
    ]);
    await this.audit.log(ctx, { action: 'user.delete_self', entityType: 'user', entityId: user.id });
    return { ok: true };
  }

  @Get('notifications')
  async notifications(@CurrentUser() user: AuthUser, @ZQuery(paginationQuerySchema) q: z.output<typeof paginationQuerySchema>) {
    const where = { userId: user.id };
    const [rows, total, unread] = await this.prisma.$transaction([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);
    const p = paged(rows, q.page, q.pageSize, total);
    return Object.assign(p, { items: rows.map((r) => ({ ...r, unreadTotal: unread })) });
  }

  @Post('notifications/:id/read')
  @HttpCode(204)
  async read(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId: user.id }, data: { readAt: new Date() } });
  }

  @Post('notifications/read-all')
  @HttpCode(204)
  async readAll(@CurrentUser() user: AuthUser) {
    await this.prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  }

  @Post('notifications/push-tokens')
  @HttpCode(204)
  @ApiZodBody(pushTokenSchema)
  async pushToken(@CurrentUser() user: AuthUser, @ZBody(pushTokenSchema) b: z.output<typeof pushTokenSchema>) {
    await this.prisma.pushToken.upsert({ where: { token: b.token }, create: { userId: user.id, token: b.token, platform: b.platform }, update: { userId: user.id, platform: b.platform } });
  }
}

@Module({ controllers: [HealthController, MeController] })
export class MiscModule {}
