import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PERMISSIONS } from '@eco/shared-types';
import { businessSearchQuerySchema, businessUpsertSchema, claimSchema, localeSchema, mapQuerySchema, reportCreateSchema, z } from '@eco/validation';
import type { BusinessSearchQuery, BusinessUpsert, MapQuery } from '@eco/validation';
import { CurrentUser, Public, ReqCtx, RequirePermissions } from '../common/decorators';
import { ApiZodBody, ApiZodQuery, ZBody, ZQuery } from '../common/pipes/zod.pipe';
import type { AppRequest, AuthUser, RequestContext } from '../common/request-context';
import { BusinessesService } from './businesses.service';

const reportWithBusinessSchema = reportCreateSchema.extend({ businessId: z.uuid() });

const localeQuery = z.object({ locale: localeSchema.default('en') });
const trackSchema = z.object({ kind: z.enum(['view', 'contact']) });

@ApiTags('businesses')
@Controller()
export class BusinessesController {
  constructor(private readonly svc: BusinessesService) {}

  @Public()
  @Get('businesses')
  @ApiZodQuery(businessSearchQuerySchema)
  search(@ZQuery(businessSearchQuerySchema) q: BusinessSearchQuery) {
    return this.svc.search(q);
  }

  @Public()
  @Get('businesses/map')
  @ApiZodQuery(mapQuerySchema)
  map(@ZQuery(mapQuerySchema) q: MapQuery) {
    return this.svc.map(q);
  }

  /** Category shortcuts required by the spec, e.g. /recyclers, /repair-shops. */
  @Public()
  @Get('recyclers')
  @ApiZodQuery(businessSearchQuerySchema)
  recyclers(@ZQuery(businessSearchQuerySchema) q: BusinessSearchQuery) {
    return this.svc.search({ ...q, category: ['recyclers', 'recycling-collection-points'] });
  }

  @Public()
  @Get('repair-shops')
  @ApiZodQuery(businessSearchQuerySchema)
  repairShops(@ZQuery(businessSearchQuerySchema) q: BusinessSearchQuery) {
    return this.svc.search({ ...q, category: ['repair-shops'] });
  }

  @Public()
  @Get('businesses/:slug')
  bySlug(@Param('slug') slug: string, @ZQuery(localeQuery) q: { locale: 'en' | 'km' }, @CurrentUser() user?: AuthUser) {
    return this.svc.bySlug(slug, q.locale, user);
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('businesses/:id/track')
  @HttpCode(204)
  async track(@Param('id', ParseUUIDPipe) id: string, @ZBody(trackSchema) b: { kind: 'view' | 'contact' }, @Req() req: AppRequest) {
    await this.svc.track(id, b.kind, req.ip);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('businesses/:id/reports')
  @ApiZodBody(reportCreateSchema)
  report(@Param('id', ParseUUIDPipe) id: string, @ZBody(reportCreateSchema) b: z.output<typeof reportCreateSchema>, @ReqCtx() ctx: RequestContext, @CurrentUser() user?: AuthUser) {
    if (b.website) return { id: 'ok' }; // honeypot tripped: silently drop
    return this.svc.report(id, b, user, ctx);
  }

  /** Alias required by the API spec: POST /reports with the business id in the body. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('reports')
  @ApiZodBody(reportWithBusinessSchema)
  reportAlias(@ZBody(reportWithBusinessSchema) b: z.output<typeof reportWithBusinessSchema>, @ReqCtx() ctx: RequestContext, @CurrentUser() user?: AuthUser) {
    if (b.website) return { id: 'ok' };
    const { businessId, ...rest } = b;
    return this.svc.report(businessId, rest, user, ctx);
  }

  // ---------------- authenticated owner endpoints
  @ApiBearerAuth()
  @Get('me/businesses')
  mine(@CurrentUser() user: AuthUser, @ZQuery(localeQuery) q: { locale: 'en' | 'km' }) {
    return this.svc.mine(user, q.locale);
  }

  @ApiBearerAuth()
  @Get('me/businesses/:id')
  mineOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @ZQuery(localeQuery) q: { locale: 'en' | 'km' }) {
    return this.svc.byId(id, q.locale, user);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.BUSINESS_CREATE)
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @Post('businesses')
  @ApiZodBody(businessUpsertSchema)
  create(@ZBody(businessUpsertSchema) b: BusinessUpsert, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    return this.svc.create(b, user, ctx);
  }

  @ApiBearerAuth()
  @Patch('businesses/:id')
  @ApiZodBody(businessUpsertSchema)
  update(@Param('id', ParseUUIDPipe) id: string, @ZBody(businessUpsertSchema) b: BusinessUpsert, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    return this.svc.update(id, b, user, ctx);
  }

  @ApiBearerAuth()
  @Post('businesses/:id/submit')
  @HttpCode(200)
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    return this.svc.submit(id, user, ctx);
  }

  @ApiBearerAuth()
  @Get('businesses/:id/stats')
  stats(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.svc.stats(id, user);
  }

  @ApiBearerAuth()
  @Post('businesses/:id/claims')
  @ApiZodBody(claimSchema)
  claim(@Param('id', ParseUUIDPipe) id: string, @ZBody(claimSchema) b: { evidence: string }, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    return this.svc.claim(id, b.evidence, user, ctx);
  }
}
