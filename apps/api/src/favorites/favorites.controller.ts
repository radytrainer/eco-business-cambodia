import { Controller, Delete, Get, HttpCode, Module, NotFoundException, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@eco/shared-types';
import { localeSchema, z } from '@eco/validation';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { ZQuery } from '../common/pipes/zod.pipe';
import type { AuthUser } from '../common/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { cardInclude, toCard } from '../businesses/business.mapper';

@ApiTags('favorites')
@ApiBearerAuth()
@RequirePermissions(PERMISSIONS.FAVORITE_MANAGE)
@Controller('favorites')
export class FavoritesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @ZQuery(z.object({ locale: localeSchema.default('en') })) q: { locale: 'en' | 'km' }) {
    const favs = await this.prisma.favorite.findMany({
      where: { userId: user.id, business: { status: 'PUBLISHED', deletedAt: null } },
      include: { business: { include: cardInclude } },
      orderBy: { createdAt: 'desc' },
    });
    return favs.map((f) => toCard(f.business, q.locale));
  }

  @Get('ids')
  async ids(@CurrentUser() user: AuthUser) {
    return (await this.prisma.favorite.findMany({ where: { userId: user.id }, select: { businessId: true } })).map((f) => f.businessId);
  }

  @Put(':businessId')
  @HttpCode(204)
  async add(@CurrentUser() user: AuthUser, @Param('businessId', ParseUUIDPipe) businessId: string) {
    const b = await this.prisma.business.findFirst({ where: { id: businessId, status: 'PUBLISHED', deletedAt: null }, select: { id: true } });
    if (!b) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Business not found' });
    await this.prisma.favorite.upsert({ where: { userId_businessId: { userId: user.id, businessId } }, create: { userId: user.id, businessId }, update: {} });
  }

  @Delete(':businessId')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('businessId', ParseUUIDPipe) businessId: string) {
    await this.prisma.favorite.deleteMany({ where: { userId: user.id, businessId } });
  }
}

@Module({ controllers: [FavoritesController] })
export class FavoritesModule {}
