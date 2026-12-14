import type { Request } from 'express';
import type { PermissionKey, RoleKey } from '@eco/shared-types';

export interface AuthUser {
  id: string;
  email: string;
  roles: RoleKey[];
  permissions: PermissionKey[];
}

export interface RequestContext {
  userId: string | null;
  ip?: string;
  userAgent?: string;
}

export type AppRequest = Request & { user?: AuthUser; requestId?: string };

export function ctxFrom(req: AppRequest): RequestContext {
  return { userId: req.user?.id ?? null, ip: req.ip, userAgent: req.headers['user-agent'] };
}
