import { Controller, Delete, Get, Module, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { PERMISSIONS, type CategoryDto, type ProvinceDto } from '@eco/shared-types';
import { categoryUpsertSchema, districtUpsertSchema, ecoActionUpsertSchema, patchOf, provinceUpsertSchema, taxonomyItemUpsertSchema, z } from '@eco/validation';
import { Public, ReqCtx, RequirePermissions } from '../common/decorators';
import { ApiZodBody, ZBody, ZQuery } from '../common/pipes/zod.pipe';
import type { RequestContext } from '../common/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AuditService } from '../audit/audit.service';

const CACHE = 'tax:';
const districtQuerySchema = z.object({ province: z.string().trim().max(80).optional() });

@ApiTags('taxonomy')
@Controller()
export class TaxonomyController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  private async changed(ctx: RequestContext, action: string, entityType: string, entityId: string, after?: unknown) {
    await this.redis.delPrefix(CACHE);
    await this.audit.log(ctx, { action, entityType, entityId, after });
  }

  // ---------------- public reads (cached)
  @Public()
  @Get('categories')
  categories(): Promise<CategoryDto[]> {
    return this.redis.cached(`${CACHE}categories`, 300, async () => {
      const rows = await this.prisma.category.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }] });
      const counts = await this.prisma.$queryRaw<{ id: string; n: bigint }[]>(Prisma.sql`
        SELECT bc."categoryId" AS id, COUNT(DISTINCT b.id) AS n FROM business_categories bc
        JOIN businesses b ON b.id = bc."businessId" AND b.status = 'PUBLISHED' AND b."deletedAt" IS NULL GROUP BY bc."categoryId"`);
      const map = new Map(counts.map((c) => [c.id, Number(c.n)]));
      return rows.map((c) => ({ id: c.id, slug: c.slug, nameEn: c.nameEn, nameKm: c.nameKm, descriptionEn: c.descriptionEn, descriptionKm: c.descriptionKm, icon: c.icon, color: c.color, group: c.group, businessCount: map.get(c.id) ?? 0 }));
    });
  }

  @Public()
  @Get('provinces')
  provinces(): Promise<ProvinceDto[]> {
    return this.redis.cached(`${CACHE}provinces`, 3600, async () =>
      this.prisma.province.findMany({ orderBy: { nameEn: 'asc' }, include: { districts: { orderBy: { nameEn: 'asc' } } } }),
    );
  }

  @Public()
  @Get('provinces/:slug/districts')
  districts(@Param('slug') slug: string) {
    return this.prisma.district.findMany({ where: { province: { slug } }, orderBy: { nameEn: 'asc' } });
  }

  /** Alias required by the API spec: /districts, optionally filtered with ?province=<slug or id>. */
  @Public()
  @Get('districts')
  allDistricts(@ZQuery(districtQuerySchema) q: z.output<typeof districtQuerySchema>) {
    const province = q.province;
    const where = !province ? {} : z.uuid().safeParse(province).success ? { provinceId: province } : { province: { slug: province } };
    return this.prisma.district.findMany({ where, orderBy: [{ provinceId: 'asc' }, { nameEn: 'asc' }] });
  }

  /** Alias required by the API spec: /locations returns provinces with districts. */
  @Public()
  @Get('locations')
  locations() {
    return this.provinces();
  }

  @Public()
  @Get('services')
  services() {
    return this.redis.cached(`${CACHE}services`, 3600, () => this.prisma.service.findMany({ orderBy: { nameEn: 'asc' } }));
  }

  @Public()
  @Get('materials')
  materials() {
    return this.redis.cached(`${CACHE}materials`, 3600, () => this.prisma.recyclableMaterial.findMany({ orderBy: { nameEn: 'asc' } }));
  }

  /** Active eco-actions, ordered by group (enum order: energy, water, plastic, waste, community) then sortOrder. */
  @Public()
  @Get('eco-actions')
  ecoActions() {
    return this.redis.cached(`${CACHE}eco-actions`, 3600, () =>
      this.prisma.ecoAction.findMany({ where: { isActive: true }, orderBy: [{ group: 'asc' }, { sortOrder: 'asc' }, { nameEn: 'asc' }] }),
    );
  }

  // ---------------- admin CRUD
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Get('admin/categories')
  allCategories() {
    return this.prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }], include: { _count: { select: { businesses: true } } } });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Post('admin/categories')
  @ApiZodBody(categoryUpsertSchema)
  async createCategory(@ZBody(categoryUpsertSchema) b: z.output<typeof categoryUpsertSchema>, @ReqCtx() ctx: RequestContext) {
    const c = await this.prisma.category.create({ data: b });
    await this.changed(ctx, 'category.create', 'category', c.id, b);
    return c;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Patch('admin/categories/:id')
  @ApiZodBody(patchOf(categoryUpsertSchema))
  async updateCategory(@Param('id', ParseUUIDPipe) id: string, @ZBody(patchOf(categoryUpsertSchema)) b: Partial<z.output<typeof categoryUpsertSchema>>, @ReqCtx() ctx: RequestContext) {
    const c = await this.prisma.category.update({ where: { id }, data: b });
    await this.changed(ctx, 'category.update', 'category', id, b);
    return c;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Delete('admin/categories/:id')
  async deleteCategory(@Param('id', ParseUUIDPipe) id: string, @ReqCtx() ctx: RequestContext) {
    // Categories in use are deactivated rather than deleted (FK Restrict protects primary categories).
    const used = await this.prisma.business.count({ where: { OR: [{ primaryCategoryId: id }, { categories: { some: { categoryId: id } } }] } });
    if (used) await this.prisma.category.update({ where: { id }, data: { isActive: false } });
    else await this.prisma.category.delete({ where: { id } });
    await this.changed(ctx, used ? 'category.deactivate' : 'category.delete', 'category', id);
    return { ok: true, deactivated: used > 0 };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Post('admin/provinces')
  @ApiZodBody(provinceUpsertSchema)
  async createProvince(@ZBody(provinceUpsertSchema) b: z.output<typeof provinceUpsertSchema>, @ReqCtx() ctx: RequestContext) {
    const p = await this.prisma.province.create({ data: b });
    await this.changed(ctx, 'province.create', 'province', p.id, b);
    return p;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Patch('admin/provinces/:id')
  async updateProvince(@Param('id', ParseUUIDPipe) id: string, @ZBody(provinceUpsertSchema.partial()) b: Partial<z.output<typeof provinceUpsertSchema>>, @ReqCtx() ctx: RequestContext) {
    const p = await this.prisma.province.update({ where: { id }, data: b });
    await this.changed(ctx, 'province.update', 'province', id, b);
    return p;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Post('admin/districts')
  @ApiZodBody(districtUpsertSchema)
  async createDistrict(@ZBody(districtUpsertSchema) b: z.output<typeof districtUpsertSchema>, @ReqCtx() ctx: RequestContext) {
    const d = await this.prisma.district.create({ data: b });
    await this.changed(ctx, 'district.create', 'district', d.id, b);
    return d;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Patch('admin/districts/:id')
  async updateDistrict(@Param('id', ParseUUIDPipe) id: string, @ZBody(districtUpsertSchema.partial()) b: Partial<z.output<typeof districtUpsertSchema>>, @ReqCtx() ctx: RequestContext) {
    const d = await this.prisma.district.update({ where: { id }, data: b });
    await this.changed(ctx, 'district.update', 'district', id, b);
    return d;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Post('admin/services')
  @ApiZodBody(taxonomyItemUpsertSchema)
  async createService(@ZBody(taxonomyItemUpsertSchema) b: z.output<typeof taxonomyItemUpsertSchema>, @ReqCtx() ctx: RequestContext) {
    const s = await this.prisma.service.create({ data: b });
    await this.changed(ctx, 'service.create', 'service', s.id, b);
    return s;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Patch('admin/services/:id')
  async updateService(@Param('id', ParseUUIDPipe) id: string, @ZBody(taxonomyItemUpsertSchema.partial()) b: Partial<z.output<typeof taxonomyItemUpsertSchema>>, @ReqCtx() ctx: RequestContext) {
    const s = await this.prisma.service.update({ where: { id }, data: b });
    await this.changed(ctx, 'service.update', 'service', id, b);
    return s;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Delete('admin/services/:id')
  async deleteService(@Param('id', ParseUUIDPipe) id: string, @ReqCtx() ctx: RequestContext) {
    await this.prisma.service.delete({ where: { id } });
    await this.changed(ctx, 'service.delete', 'service', id);
    return { ok: true };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Post('admin/materials')
  @ApiZodBody(taxonomyItemUpsertSchema)
  async createMaterial(@ZBody(taxonomyItemUpsertSchema) b: z.output<typeof taxonomyItemUpsertSchema>, @ReqCtx() ctx: RequestContext) {
    const m = await this.prisma.recyclableMaterial.create({ data: b });
    await this.changed(ctx, 'material.create', 'material', m.id, b);
    return m;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Patch('admin/materials/:id')
  async updateMaterial(@Param('id', ParseUUIDPipe) id: string, @ZBody(taxonomyItemUpsertSchema.partial()) b: Partial<z.output<typeof taxonomyItemUpsertSchema>>, @ReqCtx() ctx: RequestContext) {
    const m = await this.prisma.recyclableMaterial.update({ where: { id }, data: b });
    await this.changed(ctx, 'material.update', 'material', id, b);
    return m;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Delete('admin/materials/:id')
  async deleteMaterial(@Param('id', ParseUUIDPipe) id: string, @ReqCtx() ctx: RequestContext) {
    await this.prisma.recyclableMaterial.delete({ where: { id } });
    await this.changed(ctx, 'material.delete', 'material', id);
    return { ok: true };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Get('admin/eco-actions')
  allEcoActions() {
    return this.prisma.ecoAction.findMany({ orderBy: [{ group: 'asc' }, { sortOrder: 'asc' }, { nameEn: 'asc' }], include: { _count: { select: { businesses: true } } } });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Post('admin/eco-actions')
  @ApiZodBody(ecoActionUpsertSchema)
  async createEcoAction(@ZBody(ecoActionUpsertSchema) b: z.output<typeof ecoActionUpsertSchema>, @ReqCtx() ctx: RequestContext) {
    const e = await this.prisma.ecoAction.create({ data: b });
    await this.changed(ctx, 'ecoAction.create', 'ecoAction', e.id, b);
    return e;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Patch('admin/eco-actions/:id')
  async updateEcoAction(@Param('id', ParseUUIDPipe) id: string, @ZBody(patchOf(ecoActionUpsertSchema)) b: Partial<z.output<typeof ecoActionUpsertSchema>>, @ReqCtx() ctx: RequestContext) {
    const e = await this.prisma.ecoAction.update({ where: { id }, data: b });
    await this.changed(ctx, 'ecoAction.update', 'ecoAction', id, b);
    return e;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAXONOMY_MANAGE)
  @Delete('admin/eco-actions/:id')
  async deleteEcoAction(@Param('id', ParseUUIDPipe) id: string, @ReqCtx() ctx: RequestContext) {
    await this.prisma.ecoAction.delete({ where: { id } });
    await this.changed(ctx, 'ecoAction.delete', 'ecoAction', id);
    return { ok: true };
  }
}

@Module({ controllers: [TaxonomyController] })
export class TaxonomyModule {}
