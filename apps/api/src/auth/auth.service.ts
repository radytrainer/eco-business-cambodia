import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'crypto';
import type { AuthTokensDto, PermissionKey, RoleKey, UserDto } from '@eco/shared-types';
import type { z } from 'zod';
import type { loginSchema, registerSchema } from '@eco/validation';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PermissionService } from './permission.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RedisService } from '../redis/redis.service';
import { env } from '../config/env';
import type { RequestContext } from '../common/request-context';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
// Pre-computed hash used to keep login timing constant when the email doesn't exist.
let dummyHash: Promise<string> | null = null;

/**
 * Per-account brute-force protection, on top of the per-IP rate limit (which an attacker can get around
 * with many addresses): after LOGIN_MAX_FAILURES wrong passwords for one email within the window, that
 * email cannot log in until the window ends. Counted for unknown emails too, so it reveals nothing.
 * Resetting the password still works.
 */
export const LOGIN_MAX_FAILURES = 10;
export const LOGIN_LOCK_SECONDS = 15 * 60;
const failKey = (email: string) => `login-fail:${sha256(email.trim().toLowerCase())}`;

export function ttlToSeconds(ttl: string): number {
  const m = /^(\d+)([smhd])$/.exec(ttl);
  if (!m) return 900;
  return Number(m[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[m[2] as 's' | 'm' | 'h' | 'd'];
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly perms: PermissionService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly redis: RedisService,
  ) {}

  async register(input: z.output<typeof registerSchema>, ctx: RequestContext) {
    const exists = await this.prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (exists) throw new ConflictException({ code: 'EMAIL_TAKEN', message: 'An account with this email already exists' });
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const userRole = await this.prisma.role.findUniqueOrThrow({ where: { key: 'USER' } });
    const user = await this.prisma.user.create({
      data: { email: input.email, name: input.name, locale: input.locale, passwordHash, roles: { create: { roleId: userRole.id } } },
    });
    await this.audit.log({ ...ctx, userId: user.id }, { action: 'user.register', entityType: 'user', entityId: user.id });
    return this.issue(user.id, ctx);
  }

  async login(input: z.output<typeof loginSchema>, ctx: RequestContext) {
    const key = failKey(input.email);
    const failures = Number(await this.redis.client.get(key).catch(() => null)) || 0;
    if (failures >= LOGIN_MAX_FAILURES) {
      throw new HttpException({ code: 'TOO_MANY_ATTEMPTS', message: 'Too many failed attempts. Try again in 15 minutes, or reset your password.' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const user = await this.prisma.user.findFirst({ where: { email: input.email, deletedAt: null } });
    if (!user) {
      dummyHash ??= argon2.hash('timing-equaliser', { type: argon2.argon2id });
      await argon2.verify(await dummyHash, input.password).catch(() => false);
      await this.loginFailed(key);
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    }
    const ok = await argon2.verify(user.passwordHash, input.password);
    if (!ok) {
      if ((await this.loginFailed(key)) === LOGIN_MAX_FAILURES) {
        await this.audit.log({ ...ctx, userId: user.id }, { action: 'auth.login_locked', entityType: 'user', entityId: user.id, after: { minutes: LOGIN_LOCK_SECONDS / 60 } });
      }
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    }
    await this.redis.client.del(key).catch(() => undefined);
    if (user.status !== 'ACTIVE') throw new UnauthorizedException({ code: 'ACCOUNT_DISABLED', message: 'This account is suspended' });
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this.issue(user.id, ctx);
  }

  /** Counts a failed login for this email; the count expires LOGIN_LOCK_SECONDS after the first failure. */
  private async loginFailed(key: string): Promise<number> {
    try {
      const n = await this.redis.client.incr(key);
      if (n === 1) await this.redis.client.expire(key, LOGIN_LOCK_SECONDS);
      return n;
    } catch {
      return 0; // Redis down: the per-IP rate limit still applies
    }
  }

  /**
   * Refresh-token rotation with reuse detection: a revoked token being presented again
   * means it was stolen — the whole token family is revoked.
   */
  async refresh(token: string | undefined, ctx: RequestContext) {
    if (!token) throw new UnauthorizedException({ code: 'NO_REFRESH_TOKEN', message: 'Missing refresh token' });
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!stored) throw new UnauthorizedException({ code: 'INVALID_REFRESH_TOKEN', message: 'Invalid refresh token' });
    if (stored.revokedAt) {
      await this.prisma.refreshToken.updateMany({ where: { familyId: stored.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.log({ ...ctx, userId: stored.userId }, { action: 'auth.refresh_reuse_detected', entityType: 'user', entityId: stored.userId });
      throw new UnauthorizedException({ code: 'REFRESH_TOKEN_REUSED', message: 'Session expired, please log in again' });
    }
    if (stored.expiresAt < new Date()) throw new UnauthorizedException({ code: 'REFRESH_TOKEN_EXPIRED', message: 'Session expired' });
    return this.issue(stored.userId, ctx, stored.familyId, stored.id);
  }

  async logout(token: string | undefined) {
    if (!token) return;
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (stored) await this.prisma.refreshToken.updateMany({ where: { familyId: stored.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async me(userId: string): Promise<UserDto> {
    const [user, access] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { avatar: { select: { url: true } } } }),
      this.perms.forUser(userId),
    ]);
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      locale: user.locale,
      roles: (access?.roles ?? []) as RoleKey[],
      permissions: (access?.permissions ?? []) as PermissionKey[],
      avatarUrl: user.avatar?.url ?? null,
      createdAt: user.createdAt.toISOString(),
    };
  }

  private async issue(userId: string, ctx: RequestContext, familyId?: string, replacesId?: string): Promise<AuthTokensDto> {
    const e = env();
    const access = await this.perms.forUser(userId);
    const accessToken = await this.jwt.signAsync({ sub: userId, roles: access?.roles ?? [] });
    const refreshToken = randomBytes(32).toString('base64url');
    const created = await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: sha256(refreshToken),
        familyId: familyId ?? randomUUID(),
        expiresAt: new Date(Date.now() + e.REFRESH_TOKEN_TTL_DAYS * 86400_000),
        userAgent: ctx.userAgent?.slice(0, 300),
        ip: ctx.ip?.slice(0, 64),
      },
    });
    if (replacesId) {
      await this.prisma.refreshToken.update({ where: { id: replacesId }, data: { revokedAt: new Date(), replacedById: created.id } });
    }
    return { accessToken, accessTokenExpiresIn: ttlToSeconds(e.JWT_ACCESS_TTL), refreshToken, user: await this.me(userId) };
  }

  async changePassword(userId: string, current: string, next: string, ctx: RequestContext) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await argon2.verify(user.passwordHash, current)))
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect' });
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await argon2.hash(next, { type: argon2.argon2id }) } }),
      this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.log(ctx, { action: 'user.password_change', entityType: 'user', entityId: userId });
  }

  /**
   * Starts a password reset. Always resolves the same way whether or not the email exists,
   * so the endpoint can't be used to discover accounts.
   */
  async forgotPassword(email: string, locale: 'en' | 'km' | undefined, ctx: RequestContext) {
    const user = await this.prisma.user.findFirst({ where: { email, deletedAt: null, status: 'ACTIVE' } });
    if (!user) return;
    // Throttle per account: at most 3 live requests per hour.
    const recent = await this.prisma.passwordResetToken.count({
      where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 3600_000) } },
    });
    if (recent >= 3) return;
    const token = randomBytes(32).toString('base64url');
    const ttl = env().PASSWORD_RESET_TTL_MINUTES;
    await this.prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttl * 60_000), ip: ctx.ip?.slice(0, 64) },
    });
    const lang = locale ?? user.locale;
    const link = `${env().PUBLIC_WEB_URL.replace(/\/$/, '')}/${lang}/reset-password?token=${token}`;
    const subject = lang === 'km' ? 'កំណត់ពាក្យសម្ងាត់ឡើងវិញ — Eco Business Cambodia' : 'Reset your password — Eco Business Cambodia';
    const text = [
      `Hello ${user.name},`,
      '',
      'We received a request to reset the password for your Eco Business Cambodia account.',
      `Open this link within ${ttl} minutes to choose a new password:`,
      link,
      '',
      "If you didn't ask for this, you can ignore this email; your password won't change.",
    ].join('\n');
    await this.notifications.sendEmail(user.email, subject, text);
    await this.audit.log({ ...ctx, userId: user.id }, { action: 'user.password_reset_requested', entityType: 'user', entityId: user.id });
  }

  /** Completes a reset: single-use token, sets a new argon2id hash and signs out every session. */
  async resetPassword(token: string, password: string, ctx: RequestContext) {
    const stored = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
    if (!stored || stored.usedAt || stored.expiresAt < new Date() || stored.user.deletedAt || stored.user.status !== 'ACTIVE')
      throw new BadRequestException({ code: 'INVALID_RESET_TOKEN', message: 'This reset link is invalid or has expired' });
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Claim the token atomically: a second concurrent use finds usedAt already set.
      const claimed = await tx.passwordResetToken.updateMany({ where: { id: stored.id, usedAt: null }, data: { usedAt: now } });
      if (claimed.count !== 1) throw new BadRequestException({ code: 'INVALID_RESET_TOKEN', message: 'This reset link is invalid or has expired' });
      // Any other outstanding links for this account stop working too.
      await tx.passwordResetToken.updateMany({ where: { userId: stored.userId, usedAt: null }, data: { usedAt: now } });
      await tx.user.update({ where: { id: stored.userId }, data: { passwordHash } });
      await tx.refreshToken.updateMany({ where: { userId: stored.userId, revokedAt: null }, data: { revokedAt: now } });
    });
    await this.redis.client.del(failKey(stored.user.email)).catch(() => undefined); // the owner can log in right away
    await this.audit.log({ ...ctx, userId: stored.userId }, { action: 'user.password_reset', entityType: 'user', entityId: stored.userId });
  }
}
