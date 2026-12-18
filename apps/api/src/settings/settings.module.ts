import { Controller, Delete, ForbiddenException, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { PERMISSIONS, type PartnerDto, type PublicSettingsDto } from '@eco/shared-types';
import { partnerUpsertSchema, patchOf, settingsUpdateSchema, siteContactSchema, z } from '@eco/validation';
import { CurrentUser, Public, RequirePermissions } from '../common/decorators';
import { ApiZodBody, ZBody } from '../common/pipes/zod.pipe';
import type { AuthUser } from '../common/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

const CACHE_KEY = 'settings:public';
type PartnerInput = z.output<typeof partnerUpsertSchema>;

/**
 * Site settings, footer copyright and attribution logos.
 * Decision D3: the original owner's attribution logo is a LOCKED partner row; only SUPER_ADMIN
 * (attribution.manage) may change or remove it.
 */
@ApiTags('settings')
@Controller()
export class SettingsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get('settings/public')
  publicSettings(): Promise<PublicSettingsDto> {
    return this.redis.cached(CACHE_KEY, 300, async () => {
      const [settings, partners] = await Promise.all([
        this.prisma.setting.findMany(),
        this.prisma.partner.findMany({ where: { isActive: true }, include: { logoMedia: { select: { url: true } } }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
      ]);
      const s = Object.fromEntries(settings.map((x) => [x.key, x.value])) as Record<string, unknown>;
      const dto = (p: (typeof partners)[number]): PartnerDto => ({ id: p.id, name: p.name, kind: p.kind, logoUrl: p.logoMedia?.url ?? p.logoUrl ?? '', url: p.url, roleEn: p.roleEn, roleKm: p.roleKm, sortOrder: p.sortOrder, locked: p.locked });
      return {
        siteName: (s.siteName as string) ?? 'Eco Business Cambodia',
        copyrightText: (s.copyrightText as string) ?? '© Eco-business. All rights reserved.',
        attributionNote: (s.attributionNote as string | null) ?? null,
        contactEmail: (s.contactEmail as string | null) ?? null,
        social: (s.social as PublicSettingsDto['social']) ?? {},
        attributionLogos: partners.filter((p) => p.kind === 'OWNER_ATTRIBUTION').map(dto),
        partners: partners.filter((p) => p.kind === 'PARTNER').map(dto),
        supporters: partners.filter((p) => p.kind === 'SPONSOR').map(dto),
      };
    });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Put('admin/settings')
  @ApiZodBody(settingsUpdateSchema)
  update(@ZBody(settingsUpdateSchema) b: z.output<typeof settingsUpdateSchema>, @CurrentUser() user: AuthUser) {
    return this.save(b, user);
  }

  /** Public email and social links. Separate from the settings above so that admins can change them too. */
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Put('admin/settings/contact')
  @ApiZodBody(siteContactSchema)
  updateContact(@ZBody(siteContactSchema) b: z.output<typeof siteContactSchema>, @CurrentUser() user: AuthUser) {
    const social = Object.fromEntries(Object.entries(b.social).filter(([, v]) => v));
    return this.save({ contactEmail: b.contactEmail, social }, user);
  }

  private async save(b: Record<string, unknown>, user: AuthUser) {
    // A JSON column needs Prisma's own null to store "empty".
    const json = (v: unknown) => (v === null ? Prisma.JsonNull : (v as Prisma.InputJsonValue));
    await this.prisma.$transaction(
      Object.entries(b)
        .filter(([, v]) => v !== undefined)
        .map(([key, value]) =>
          this.prisma.setting.upsert({ where: { key }, create: { key, value: json(value), updatedById: user.id }, update: { value: json(value), updatedById: user.id } }),
        ),
    );
    await this.redis.del(CACHE_KEY);
    return this.publicSettings();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PARTNER_MANAGE)
  @Get('admin/partners')
  list() {
    return this.prisma.partner.findMany({ include: { logoMedia: { select: { url: true } } }, orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }] });
  }

  private assertCanTouch(kind: string, locked: boolean, user: AuthUser) {
    if ((kind === 'OWNER_ATTRIBUTION' || locked) && !user.permissions.includes(PERMISSIONS.ATTRIBUTION_MANAGE)) {
      throw new ForbiddenException({ code: 'ATTRIBUTION_LOCKED', message: 'Only a super administrator can change ownership attribution' });
    }
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PARTNER_MANAGE)
  @Post('admin/partners')
  @ApiZodBody(partnerUpsertSchema)
  async create(@ZBody(partnerUpsertSchema) b: PartnerInput, @CurrentUser() user: AuthUser) {
    this.assertCanTouch(b.kind, false, user);
    const p = await this.prisma.partner.create({ data: { ...b, locked: b.kind === 'OWNER_ATTRIBUTION' } });
    await this.redis.del(CACHE_KEY);
    return p;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PARTNER_MANAGE)
  @Patch('admin/partners/:id')
  @ApiZodBody(patchOf(partnerUpsertSchema))
  async update2(@Param('id', ParseUUIDPipe) id: string, @ZBody(patchOf(partnerUpsertSchema)) b: Partial<PartnerInput>, @CurrentUser() user: AuthUser) {
    const existing = await this.prisma.partner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Partner not found' });
    this.assertCanTouch(existing.kind, existing.locked, user);
    if (b.kind) this.assertCanTouch(b.kind, false, user);
    const p = await this.prisma.partner.update({ where: { id }, data: b });
    await this.redis.del(CACHE_KEY);
    return p;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PARTNER_MANAGE)
  @Delete('admin/partners/:id')
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    const existing = await this.prisma.partner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Partner not found' });
    this.assertCanTouch(existing.kind, existing.locked, user);
    await this.prisma.partner.delete({ where: { id } });
    await this.redis.del(CACHE_KEY);
    return { ok: true };
  }
}

@Module({ controllers: [SettingsController] })
export class SettingsModule {}
