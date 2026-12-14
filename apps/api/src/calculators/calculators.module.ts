import { Controller, Get, Module, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { getCalculator, runCalculator } from '@eco/calculators';
import { PERMISSIONS, type CalculatorDto, type Locale } from '@eco/shared-types';
import { calculatorComputeSchema, calculatorCoefficientsSchema, calculatorMetaUpdateSchema, localeSchema, z } from '@eco/validation';
import { CurrentUser, Public, ReqCtx, RequirePermissions } from '../common/decorators';
import { ApiZodBody, ZBody, ZQuery } from '../common/pipes/zod.pipe';
import type { AuthUser, RequestContext } from '../common/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AuditService } from '../audit/audit.service';

const localeQ = z.object({ locale: localeSchema.default('en') });

@ApiTags('calculators')
@Controller()
export class CalculatorsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  private async load(slug: string) {
    const c = await this.prisma.calculator.findFirst({
      where: { slug, isActive: true },
      include: { coefficientSets: { where: { isActive: true }, orderBy: { version: 'desc' }, take: 1 } },
    });
    if (!c || !getCalculator(slug)) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Calculator not found' });
    return c;
  }

  private dto(c: Awaited<ReturnType<CalculatorsController['load']>>, locale: Locale): CalculatorDto {
    const set = c.coefficientSets[0];
    return {
      id: c.id,
      slug: c.slug,
      audience: c.audience,
      name: locale === 'km' ? c.nameKm : c.nameEn,
      description: (locale === 'km' ? c.descriptionKm : c.descriptionEn) ?? c.descriptionEn ?? '',
      methodology: (locale === 'km' ? c.methodologyKm : c.methodologyEn) ?? c.methodologyEn ?? '',
      coefficientVersion: set?.version ?? 0,
      coefficients: (set?.values as Record<string, number>) ?? {},
      sources: (set?.sources as CalculatorDto['sources']) ?? [],
    };
  }

  @Public()
  @Get('calculators')
  async list(@ZQuery(localeQ) q: { locale: Locale }) {
    return this.redis.cached(`calc:list:${q.locale}`, 300, async () => {
      const rows = await this.prisma.calculator.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        include: { coefficientSets: { where: { isActive: true }, orderBy: { version: 'desc' }, take: 1 } },
      });
      return rows.filter((r) => getCalculator(r.slug)).map((r) => this.dto(r, q.locale));
    });
  }

  @Public()
  @Get('calculators/:slug')
  async get(@Param('slug') slug: string, @ZQuery(localeQ) q: { locale: Locale }) {
    return this.dto(await this.load(slug), q.locale);
  }

  /** Server-side computation (same shared formulas as the clients). Saving requires login. */
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('calculators/:slug/compute')
  @ApiZodBody(calculatorComputeSchema)
  async compute(@Param('slug') slug: string, @ZBody(calculatorComputeSchema) b: z.output<typeof calculatorComputeSchema>, @CurrentUser() user?: AuthUser) {
    const c = await this.load(slug);
    const set = c.coefficientSets[0];
    const { inputs, result } = runCalculator(slug, b.inputs, (set?.values as Record<string, number>) ?? undefined);
    if (!b.save || !set) return { inputs, result, coefficientVersion: set?.version ?? 0 };
    const shareToken = randomBytes(9).toString('base64url');
    await this.prisma.calculatorResult.create({
      data: { calculatorId: c.id, coefficientSetId: set.id, userId: user?.id ?? null, inputs: inputs as Prisma.InputJsonValue, outputs: result as unknown as Prisma.InputJsonValue, shareToken },
    });
    return { inputs, result, coefficientVersion: set.version, shareToken };
  }

  @Public()
  @Get('calculators/results/:token')
  async result(@Param('token') token: string) {
    const r = await this.prisma.calculatorResult.findUnique({ where: { shareToken: token }, include: { calculator: { select: { slug: true } }, coefficientSet: { select: { version: true } } } });
    if (!r) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Result not found' });
    return { slug: r.calculator.slug, inputs: r.inputs, result: r.outputs, coefficientVersion: r.coefficientSet.version, createdAt: r.createdAt };
  }

  // ---------------- admin
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CALCULATOR_MANAGE)
  @Get('admin/calculators')
  adminList() {
    return this.prisma.calculator.findMany({ orderBy: { sortOrder: 'asc' }, include: { coefficientSets: { orderBy: { version: 'desc' } } } });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CALCULATOR_MANAGE)
  @Patch('admin/calculators/:slug')
  @ApiZodBody(calculatorMetaUpdateSchema)
  async updateMeta(@Param('slug') slug: string, @ZBody(calculatorMetaUpdateSchema) b: z.output<typeof calculatorMetaUpdateSchema>, @ReqCtx() ctx: RequestContext) {
    const c = await this.prisma.calculator.update({ where: { slug }, data: b });
    await this.audit.log(ctx, { action: 'calculator.update', entityType: 'calculator', entityId: c.id, after: b });
    await this.redis.delPrefix('calc:');
    return c;
  }

  /** Publishing new coefficients creates a new immutable version and activates it. */
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CALCULATOR_MANAGE)
  @Post('admin/calculators/:slug/coefficients')
  @ApiZodBody(calculatorCoefficientsSchema)
  async newVersion(@Param('slug') slug: string, @ZBody(calculatorCoefficientsSchema) b: z.output<typeof calculatorCoefficientsSchema>, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    const def = getCalculator(slug);
    if (!def) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Calculator not found' });
    const unknown = Object.keys(b.coefficients).filter((k) => !def.coefficients.some((c) => c.key === k));
    if (unknown.length) throw new NotFoundException({ code: 'UNKNOWN_COEFFICIENT', message: `Unknown coefficients: ${unknown.join(', ')}` });
    const c = await this.prisma.calculator.findUniqueOrThrow({ where: { slug } });
    const set = await this.prisma.$transaction(async (tx) => {
      const last = await tx.calculatorCoefficientSet.findFirst({ where: { calculatorId: c.id }, orderBy: { version: 'desc' } });
      const merged = { ...((last?.values as Record<string, number>) ?? {}), ...b.coefficients };
      await tx.calculatorCoefficientSet.updateMany({ where: { calculatorId: c.id }, data: { isActive: false } });
      return tx.calculatorCoefficientSet.create({
        data: { calculatorId: c.id, version: (last?.version ?? 0) + 1, values: merged, sources: b.sources as Prisma.InputJsonValue, isActive: true, createdById: user.id },
      });
    });
    await this.audit.log(ctx, { action: 'calculator.coefficients', entityType: 'calculator', entityId: c.id, after: { version: set.version, values: set.values } });
    await this.redis.delPrefix('calc:');
    return set;
  }
}

@Module({ controllers: [CalculatorsController] })
export class CalculatorsModule {}
