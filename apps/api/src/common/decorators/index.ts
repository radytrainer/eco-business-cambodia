import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '@eco/shared-types';
import { AppRequest, ctxFrom } from '../request-context';

export const IS_PUBLIC = 'isPublic';
/** Route is accessible without authentication (a token is still parsed if present). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const PERMISSIONS_KEY = 'permissions';
/** User must hold ALL listed permissions. */
export const RequirePermissions = (...perms: PermissionKey[]) => SetMetadata(PERMISSIONS_KEY, perms);

export const CurrentUser = createParamDecorator((_d: unknown, ctx: ExecutionContext) => {
  return ctx.switchToHttp().getRequest<AppRequest>().user;
});

export const ReqCtx = createParamDecorator((_d: unknown, ctx: ExecutionContext) => {
  return ctxFrom(ctx.switchToHttp().getRequest<AppRequest>());
});
