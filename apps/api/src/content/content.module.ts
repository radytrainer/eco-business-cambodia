import { Controller, Delete, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, BadRequestException, ConflictException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { cleanHtml } from '../common/html';
import { isPublicLicence, PERMISSIONS, type ArticleCardDto, type ArticleDetailDto, type Locale } from '@eco/shared-types';
import { articleQuerySchema, articleUpsertSchema, eventUpsertSchema, localeSchema, patchOf, paginationQuerySchema, z } from '@eco/validation';
import { CurrentUser, Public, ReqCtx, RequirePermissions } from '../common/decorators';
import { ApiZodBody, ApiZodQuery, ZBody, ZQuery } from '../common/pipes/zod.pipe';
import { paged } from '../common/interceptors/envelope.interceptor';
import type { AuthUser, RequestContext } from '../common/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

type ArticleInput = z.output<typeof articleUpsertSchema>;
type EventInput = z.output<typeof eventUpsertSchema>;

const articleInclude = { translations: true, category: true, cover: { select: { url: true } }, author: { select: { name: true } } } satisfies Prisma.ArticleInclude;
type ArticleRow = Prisma.ArticleGetPayload<{ include: typeof articleInclude }>;

export { cleanHtml } from '../common/html';

function pick(a: ArticleRow, locale: Locale) {
  return a.translations.find((t) => t.locale === locale) ?? a.translations.find((t) => t.locale === 'en') ?? a.translations[0];
}

function toCard(a: ArticleRow, locale: Locale): ArticleCardDto {
  const t = pick(a, locale);
  return {
    id: a.id,
    slug: a.slug,
    type: a.type,
    title: t?.title ?? a.slug,
    excerpt: t?.excerpt ?? null,
    coverUrl: a.cover?.url ?? null,
    categoryName: a.category ? (locale === 'km' ? a.category.nameKm : a.category.nameEn) : null,
    categorySlug: a.category?.slug ?? null,
    publishedAt: a.publishedAt?.toISOString() ?? null,
    availableLocales: a.translations.map((x) => x.locale),
    sourceName: a.sourceName,
    mediaUrl: a.mediaUrl,
    language: a.language,
  };
}

function toDetail(a: ArticleRow, locale: Locale): ArticleDetailDto {
  const t = pick(a, locale);
  return { ...toCard(a, locale), body: t?.body ?? '', seoTitle: t?.seoTitle ?? null, seoDescription: t?.seoDescription ?? null, authorName: a.author?.name ?? null, sourceUrl: a.sourceUrl, sourceAuthor: a.sourceAuthor, license: isPublicLicence(a.license) ? a.license : null }; // internal permission notes never reach readers
}

const publishedWhere = (): Prisma.ArticleWhereInput => ({
  deletedAt: null,
  // Third-party content without cleared permission is never published (IP policy).
  permissionStatus: { in: ['OWNED', 'TRANSFERRED', 'LICENSED'] },
  OR: [{ status: 'PUBLISHED' }, { status: 'SCHEDULED', publishedAt: { lte: new Date() } }],
});

@ApiTags('content')
@Controller()
export class ContentController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Public()
  @Get('articles')
  @ApiZodQuery(articleQuerySchema)
  async list(@ZQuery(articleQuerySchema) q: z.output<typeof articleQuerySchema>) {
    const where: Prisma.ArticleWhereInput = {
      AND: [
        publishedWhere(),
        q.type ? { type: q.type } : {},
        q.category ? { category: { slug: q.category } } : {},
        q.q ? { translations: { some: { OR: [{ title: { contains: q.q, mode: 'insensitive' } }, { excerpt: { contains: q.q, mode: 'insensitive' } }] } } } : {},
      ],
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.article.findMany({ where, include: articleInclude, orderBy: { publishedAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.article.count({ where }),
    ]);
    return paged(rows.map((r) => toCard(r, q.locale)), q.page, q.pageSize, total);
  }

  @Public()
  @Get('article-categories')
  categories() {
    return this.prisma.articleCategory.findMany({ orderBy: { nameEn: 'asc' } });
  }

  @Public()
  @Get('articles/:slug')
  async bySlug(@Param('slug') slug: string, @ZQuery(z.object({ locale: localeSchema.default('en') })) q: { locale: Locale }) {
    const a = await this.prisma.article.findFirst({ where: { AND: [publishedWhere(), { slug }] }, include: articleInclude });
    if (!a) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Article not found' });
    return toDetail(a, q.locale);
  }

  @Public()
  @Get('events')
  async events(@ZQuery(paginationQuerySchema.extend({ past: z.coerce.boolean().default(false) })) q: { page: number; pageSize: number; past: boolean }) {
    const now = new Date();
    const where: Prisma.EventWhereInput = { deletedAt: null, status: 'PUBLISHED', ...(q.past ? { startsAt: { lt: now } } : { OR: [{ startsAt: { gte: now } }, { endsAt: { gte: now } }] }) };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.event.findMany({ where, orderBy: { startsAt: q.past ? 'desc' : 'asc' }, include: { cover: { select: { url: true } } }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.event.count({ where }),
    ]);
    return paged(rows, q.page, q.pageSize, total);
  }

  @Public()
  @Get('events/:slug')
  async eventBySlug(@Param('slug') slug: string) {
    const e = await this.prisma.event.findFirst({ where: { slug, deletedAt: null, status: 'PUBLISHED' }, include: { cover: { select: { url: true } } } });
    if (!e) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Event not found' });
    return e;
  }

  // ---------------- admin
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Get('admin/articles')
  async adminList(@ZQuery(paginationQuerySchema.extend({ q: z.string().optional() })) q: { page: number; pageSize: number; q?: string }) {
    const where: Prisma.ArticleWhereInput = { deletedAt: null, ...(q.q ? { translations: { some: { title: { contains: q.q, mode: 'insensitive' } } } } : {}) };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.article.findMany({ where, include: articleInclude, orderBy: { updatedAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.article.count({ where }),
    ]);
    return paged(rows.map((r) => ({ ...toCard(r, 'en'), status: r.status, permissionStatus: r.permissionStatus, updatedAt: r.updatedAt, isDemo: r.isDemo })), q.page, q.pageSize, total);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Get('admin/articles/:id')
  async adminGet(@Param('id', ParseUUIDPipe) id: string) {
    const a = await this.prisma.article.findFirst({ where: { id, deletedAt: null }, include: articleInclude });
    if (!a) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Article not found' });
    return a;
  }

  private data(b: ArticleInput) {
    return {
      slug: b.slug,
      type: b.type,
      status: b.status,
      categoryId: b.categoryId ?? null,
      coverMediaId: b.coverMediaId ?? null,
      publishedAt: b.publishedAt ?? (b.status === 'PUBLISHED' ? new Date() : null),
      sourceName: b.sourceName ?? null,
      sourceUrl: b.sourceUrl ?? null,
      sourceAuthor: b.sourceAuthor ?? null,
      license: b.license ?? null,
      permissionStatus: b.permissionStatus,
      mediaUrl: b.mediaUrl ?? null,
      language: b.language ?? null,
    };
  }

  private translations(b: ArticleInput) {
    return b.translations.map((t) => ({ locale: t.locale, title: t.title, excerpt: t.excerpt ?? null, body: cleanHtml(t.body), seoTitle: t.seoTitle ?? null, seoDescription: t.seoDescription ?? null }));
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Post('admin/articles')
  @ApiZodBody(articleUpsertSchema)
  async create(@ZBody(articleUpsertSchema) b: ArticleInput, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    const a = await this.prisma.article.create({ data: { ...this.data(b), authorId: user.id, translations: { create: this.translations(b) } } });
    await this.audit.log(ctx, { action: 'article.create', entityType: 'article', entityId: a.id, after: { slug: a.slug, status: a.status } });
    return a;
  }

  /** Quick publish / unpublish from the list, without sending the whole article. */
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Patch('admin/articles/:id/status')
  async setArticleStatus(@Param('id', ParseUUIDPipe) id: string, @ZBody(z.object({ status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']) })) b: { status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' }, @ReqCtx() ctx: RequestContext) {
    const cur = await this.prisma.article.findFirst({ where: { id, deletedAt: null }, select: { status: true, permissionStatus: true, publishedAt: true } });
    if (!cur) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Article not found' });
    if (b.status === 'PUBLISHED' && !['OWNED', 'TRANSFERRED', 'LICENSED'].includes(cur.permissionStatus)) {
      throw new ConflictException({ code: 'RIGHTS_NOT_CLEARED', message: 'Confirm the rights (Owned, Transferred or Licensed) before publishing.' });
    }
    const a = await this.prisma.article.update({ where: { id }, data: { status: b.status, publishedAt: b.status === 'PUBLISHED' ? (cur.publishedAt ?? new Date()) : cur.publishedAt } });
    await this.audit.log(ctx, { action: 'article.status', entityType: 'article', entityId: id, before: { status: cur.status }, after: { status: a.status } });
    return { id: a.id, status: a.status };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Patch('admin/articles/:id')
  @ApiZodBody(articleUpsertSchema)
  async update(@Param('id', ParseUUIDPipe) id: string, @ZBody(articleUpsertSchema) b: ArticleInput, @ReqCtx() ctx: RequestContext) {
    const a = await this.prisma.$transaction(async (tx) => {
      await tx.articleTranslation.deleteMany({ where: { articleId: id } });
      return tx.article.update({ where: { id }, data: { ...this.data(b), translations: { create: this.translations(b) } } });
    });
    await this.audit.log(ctx, { action: 'article.update', entityType: 'article', entityId: id, after: { slug: a.slug, status: a.status, permissionStatus: a.permissionStatus } });
    return a;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Delete('admin/articles/:id')
  async remove(@Param('id', ParseUUIDPipe) id: string, @ReqCtx() ctx: RequestContext) {
    await this.prisma.article.update({ where: { id }, data: { deletedAt: new Date(), status: 'ARCHIVED' } });
    await this.audit.log(ctx, { action: 'article.delete', entityType: 'article', entityId: id });
    return { ok: true };
  }

  // ---------------- admin: events

  private eventWhere(when: 'upcoming' | 'past' | 'drafts' | 'all', q?: string): Prisma.EventWhereInput {
    const now = new Date();
    return {
      AND: [
        { deletedAt: null },
        when === 'upcoming' ? { status: 'PUBLISHED', OR: [{ startsAt: { gte: now } }, { endsAt: { gte: now } }] } : {},
        when === 'past' ? { status: 'PUBLISHED', startsAt: { lt: now }, OR: [{ endsAt: null }, { endsAt: { lt: now } }] } : {},
        when === 'drafts' ? { status: { not: 'PUBLISHED' } } : {},
        q ? { OR: [{ titleEn: { contains: q, mode: 'insensitive' } }, { titleKm: { contains: q, mode: 'insensitive' } }, { location: { contains: q, mode: 'insensitive' } }] } : {},
      ],
    };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Get('admin/events')
  async adminEvents(@ZQuery(paginationQuerySchema.extend({ q: z.string().trim().max(100).optional(), when: z.enum(['upcoming', 'past', 'drafts', 'all']).default('all') })) q: { page: number; pageSize: number; q?: string; when: 'upcoming' | 'past' | 'drafts' | 'all' }) {
    const where = this.eventWhere(q.when, q.q);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.event.findMany({ where, orderBy: { startsAt: q.when === 'past' ? 'desc' : 'asc' }, include: { cover: { select: { url: true } } }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.event.count({ where }),
    ]);
    return paged(rows, q.page, q.pageSize, total);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Get('admin/events/counts')
  async adminEventCounts(@ZQuery(z.object({ q: z.string().trim().max(100).optional() })) q: { q?: string }) {
    const [upcoming, past, drafts, all] = await this.prisma.$transaction((['upcoming', 'past', 'drafts', 'all'] as const).map((w) => this.prisma.event.count({ where: this.eventWhere(w, q.q) })));
    return { upcoming, past, drafts, all };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Get('admin/events/:id')
  async adminEvent(@Param('id', ParseUUIDPipe) id: string) {
    const e = await this.prisma.event.findFirst({ where: { id, deletedAt: null }, include: { cover: { select: { url: true } } } });
    if (!e) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Event not found' });
    return e;
  }

  private assertDates(startsAt?: Date, endsAt?: Date | null) {
    if (startsAt && endsAt && endsAt < startsAt) throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'The event must end after it starts', details: [{ path: ['endsAt'], message: 'The event must end after it starts' }] });
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Post('admin/events')
  @ApiZodBody(eventUpsertSchema)
  async createEvent(@ZBody(eventUpsertSchema) b: EventInput, @ReqCtx() ctx: RequestContext) {
    this.assertDates(b.startsAt, b.endsAt);
    const e = await this.prisma.event.create({ data: { ...b, coverMediaId: b.coverMediaId ?? null } });
    await this.audit.log(ctx, { action: 'event.create', entityType: 'event', entityId: e.id });
    return e;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Patch('admin/events/:id')
  async updateEvent(@Param('id', ParseUUIDPipe) id: string, @ZBody(patchOf(eventUpsertSchema)) b: Partial<EventInput>, @ReqCtx() ctx: RequestContext) {
    const current = await this.prisma.event.findFirst({ where: { id, deletedAt: null }, select: { startsAt: true, endsAt: true } });
    if (!current) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Event not found' });
    this.assertDates(b.startsAt ?? current.startsAt, b.endsAt === undefined ? current.endsAt : b.endsAt);
    const e = await this.prisma.event.update({ where: { id }, data: b });
    await this.audit.log(ctx, { action: 'event.update', entityType: 'event', entityId: id });
    return e;
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  @Delete('admin/events/:id')
  async removeEvent(@Param('id', ParseUUIDPipe) id: string, @ReqCtx() ctx: RequestContext) {
    await this.prisma.event.update({ where: { id }, data: { deletedAt: new Date(), status: 'ARCHIVED' } });
    await this.audit.log(ctx, { action: 'event.delete', entityType: 'event', entityId: id });
    return { ok: true };
  }
}

@Module({ controllers: [ContentController] })
export class ContentModule {}
