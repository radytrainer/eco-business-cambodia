import { Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { changePasswordSchema, forgotPasswordSchema, loginSchema, refreshSchema, registerSchema, resetPasswordSchema } from '@eco/validation';
import type { AuthTokensDto } from '@eco/shared-types';
import { CurrentUser, Public, ReqCtx } from '../common/decorators';
import { ApiZodBody, ZBody } from '../common/pipes/zod.pipe';
import type { AppRequest, AuthUser, RequestContext } from '../common/request-context';
import { AuthService } from './auth.service';
import { env } from '../config/env';
import type { z } from 'zod';

const COOKIE = 'eco_rt';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Web clients get the refresh token as an httpOnly cookie; mobile (X-Client: mobile) gets it in the body. */
  private respond(req: AppRequest, res: Response, t: AuthTokensDto): AuthTokensDto {
    if (req.headers['x-client'] === 'mobile') return t;
    res.cookie(COOKIE, t.refreshToken, {
      httpOnly: true,
      secure: env().NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: env().REFRESH_TOKEN_TTL_DAYS * 86400_000,
    });
    const { refreshToken: _omit, ...rest } = t;
    return rest;
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  @ApiZodBody(registerSchema)
  async register(@ZBody(registerSchema) body: z.output<typeof registerSchema>, @ReqCtx() ctx: RequestContext, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res, await this.auth.register(body, ctx));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  @ApiZodBody(loginSchema)
  async login(@ZBody(loginSchema) body: z.output<typeof loginSchema>, @ReqCtx() ctx: RequestContext, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res, await this.auth.login(body, ctx));
  }

  /** Always 204, whether or not the account exists. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  @Post('forgot-password')
  @HttpCode(204)
  @ApiZodBody(forgotPasswordSchema)
  async forgotPassword(@ZBody(forgotPasswordSchema) body: z.output<typeof forgotPasswordSchema>, @ReqCtx() ctx: RequestContext, @Req() req: AppRequest) {
    const lang = req.headers['accept-language']?.toString().toLowerCase().startsWith('km') ? 'km' : undefined;
    await this.auth.forgotPassword(body.email, lang, ctx);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  @Post('reset-password')
  @HttpCode(204)
  @ApiZodBody(resetPasswordSchema)
  async resetPassword(@ZBody(resetPasswordSchema) body: z.output<typeof resetPasswordSchema>, @ReqCtx() ctx: RequestContext) {
    await this.auth.resetPassword(body.token, body.password, ctx);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  @ApiZodBody(refreshSchema)
  async refresh(@ZBody(refreshSchema) body: z.output<typeof refreshSchema>, @ReqCtx() ctx: RequestContext, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    const token = body.refreshToken ?? (req.cookies?.[COOKIE] as string | undefined);
    return this.respond(req, res, await this.auth.refresh(token, ctx));
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(@ZBody(refreshSchema) body: z.output<typeof refreshSchema>, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(body.refreshToken ?? (req.cookies?.[COOKIE] as string | undefined));
    res.clearCookie(COOKIE, { path: '/api/v1/auth' });
    return { ok: true };
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @ApiBearerAuth()
  @Post('change-password')
  @HttpCode(200)
  @ApiZodBody(changePasswordSchema)
  async changePassword(@CurrentUser() user: AuthUser, @ZBody(changePasswordSchema) b: z.output<typeof changePasswordSchema>, @ReqCtx() ctx: RequestContext) {
    await this.auth.changePassword(user.id, b.currentPassword, b.newPassword, ctx);
    return { ok: true };
  }
}
