import { Injectable } from '@nestjs/common';
import type { PermissionKey, RoleKey } from '@eco/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

export interface UserAccess {
  email: string;
  status: string;
  roles: RoleKey[];
  permissions: PermissionKey[];
}

/** Resolves a user's roles & permissions from the DB, cached in Redis for 5 minutes. */
@Injectable()
export class PermissionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  key(userId: string) {
    return `perm:user:${userId}`;
  }

  async forUser(userId: string): Promise<UserAccess | null> {
    return this.redis.cached(this.key(userId), 300, async () => {
      const user = await this.prisma.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: {
          email: true,
          status: true,
          roles: { select: { role: { select: { key: true, permissions: { select: { permission: { select: { key: true } } } } } } } },
        },
      });
      if (!user) return null;
      const roles = user.roles.map((r) => r.role.key as RoleKey);
      const permissions = [...new Set(user.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key)))] as PermissionKey[];
      return { email: user.email, status: user.status, roles, permissions };
    });
  }

  async invalidate(userId: string) {
    await this.redis.del(this.key(userId));
  }
}
