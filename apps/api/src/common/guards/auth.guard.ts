import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { PermissionKey } from '@eco/shared-types';
import { IS_PUBLIC, PERMISSIONS_KEY } from '../decorators';
import { AppRequest } from '../request-context';
import { PermissionService } from '../../auth/permission.service';

/**
 * Global guard:
 *  1. Parses a Bearer access token when present (also on public routes).
 *  2. Rejects unauthenticated requests to non-public routes.
 *  3. Enforces @RequirePermissions() using DB-backed permissions (cached).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly perms: PermissionService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    const required = this.reflector.getAllAndOverride<PermissionKey[]>(PERMISSIONS_KEY, [ctx.getHandler(), ctx.getClass()]) ?? [];

    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
      try {
        const payload = await this.jwt.verifyAsync<{ sub: string }>(header.slice(7));
        const access = await this.perms.forUser(payload.sub);
        if (access && access.status === 'ACTIVE') {
          req.user = { id: payload.sub, email: access.email, roles: access.roles, permissions: access.permissions };
        } else if (!isPublic) {
          throw new UnauthorizedException({ code: 'ACCOUNT_DISABLED', message: 'Account is disabled' });
        }
      } catch (e) {
        if (!isPublic) {
          if (e instanceof UnauthorizedException) throw e;
          throw new UnauthorizedException({ code: 'INVALID_TOKEN', message: 'Invalid or expired access token' });
        }
      }
    }

    if (isPublic && required.length === 0) return true;
    if (!req.user) throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Authentication required' });
    const missing = required.filter((p) => !req.user!.permissions.includes(p));
    if (missing.length) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You do not have permission to perform this action' });
    return true;
  }
}
