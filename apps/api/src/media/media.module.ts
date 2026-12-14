import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { randomUUID } from 'crypto';
import sharp from 'sharp';
import { sniffImage } from './sniff-image';
import { PERMISSIONS, PERMISSION_STATUSES } from '@eco/shared-types';
import { paginationQuerySchema, z } from '@eco/validation';
import { CurrentUser, ReqCtx, RequirePermissions } from '../common/decorators';
import { ZBody, ZQuery } from '../common/pipes/zod.pipe';
import { paged } from '../common/interceptors/envelope.interceptor';
import type { AuthUser, RequestContext } from '../common/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StorageService } from './storage.service';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif']);
const metaSchema = z.object({
  altText: z.string().trim().max(300).optional(),
  sourceAuthor: z.string().trim().max(200).optional(),
  sourceUrl: z.url().max(600).optional(),
  license: z.string().trim().max(200).optional(),
  permissionStatus: z.enum(PERMISSION_STATUSES).optional(),
});

@ApiTags('media')
@ApiBearerAuth()
@Controller()
export class MediaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Upload an image. The real type is sniffed from magic bytes (the client MIME type is ignored),
   * then re-encoded to WebP — this strips EXIF/GPS metadata and neutralises polyglot files.
   */
  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @Throttle({ default: { limit: 30, ttl: 600_000 } })
  @Post('media')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' }, altText: { type: 'string' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  async upload(@UploadedFile() file: Express.Multer.File | undefined, @Body() body: Record<string, string>, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    if (!file) throw new BadRequestException({ code: 'NO_FILE', message: 'No file uploaded' });
    // The type comes from the file's own bytes, never from its name or the Content-Type the client sent.
    const mime = sniffImage(file.buffer);
    if (!mime || !ALLOWED.has(mime)) throw new BadRequestException({ code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Only JPEG, PNG, WebP, GIF, AVIF or HEIC images are allowed' });
    let out: { data: Buffer; info: { size: number; width: number; height: number } };
    try {
      out = await sharp(file.buffer, { limitInputPixels: 50_000_000 })
        .rotate()
        .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
    } catch {
      throw new BadRequestException({ code: 'INVALID_IMAGE', message: 'The image could not be processed' });
    }
    const meta = metaSchema.parse({ altText: body.altText || undefined });
    const key = `images/${new Date().toISOString().slice(0, 7)}/${randomUUID()}.webp`;
    const url = await this.storage.put(key, out.data, 'image/webp');
    const m = await this.prisma.mediaFile.create({
      data: { storageKey: key, url, mimeType: 'image/webp', sizeBytes: out.info.size, width: out.info.width, height: out.info.height, altText: meta.altText, uploadedById: user.id },
    });
    await this.audit.log(ctx, { action: 'media.upload', entityType: 'media', entityId: m.id });
    return { id: m.id, url: m.url, width: m.width, height: m.height };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_MANAGE)
  @Get('admin/media')
  async list(@ZQuery(paginationQuerySchema) q: z.output<typeof paginationQuerySchema>) {
    const where = { deletedAt: null };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.mediaFile.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: { uploadedBy: { select: { name: true, email: true } } } }),
      this.prisma.mediaFile.count({ where }),
    ]);
    return paged(rows, q.page, q.pageSize, total);
  }

  /** Record source / licence / permission status (IP checklist). */
  @RequirePermissions(PERMISSIONS.MEDIA_MANAGE)
  @Patch('admin/media/:id')
  async updateMeta(@Param('id', ParseUUIDPipe) id: string, @ZBody(metaSchema) b: z.output<typeof metaSchema>, @ReqCtx() ctx: RequestContext) {
    const m = await this.prisma.mediaFile.update({ where: { id }, data: b });
    await this.audit.log(ctx, { action: 'media.update', entityType: 'media', entityId: id, after: b });
    return m;
  }

  @Delete('media/:id')
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @ReqCtx() ctx: RequestContext) {
    const m = await this.prisma.mediaFile.findFirst({ where: { id, deletedAt: null } });
    if (!m) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Media not found' });
    if (m.uploadedById !== user.id && !user.permissions.includes(PERMISSIONS.MEDIA_MANAGE)) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Not allowed' });
    await this.prisma.mediaFile.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.storage.remove(m.storageKey);
    await this.audit.log(ctx, { action: 'media.delete', entityType: 'media', entityId: id });
    return { ok: true };
  }
}

@Module({ controllers: [MediaController], providers: [StorageService], exports: [StorageService] })
export class MediaModule {}
