import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { env } from '../config/env';

export const NOTIFICATION_QUEUE = 'notifications';

export interface NotifyJob {
  notificationId: string;
  userId: string;
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  channels: ('email' | 'push')[];
}

/**
 * A transactional email sent straight to an address without creating an in-app notification
 * (used for password reset, so the one-time link is never persisted in the database).
 */
export interface EmailJob {
  kind: 'email';
  to: string;
  subject: string;
  text: string;
}

export type NotificationQueueJob = NotifyJob | EmailJob;
export const isEmailJob = (j: NotificationQueueJob): j is EmailJob => (j as EmailJob).kind === 'email';

export function redisConnection() {
  const u = new URL(env().REDIS_URL);
  return { host: u.hostname, port: Number(u.port || 6379), password: u.password || undefined, username: u.username || undefined, tls: u.protocol === 'rediss:' ? {} : undefined };
}

/** Creates in-app notifications and enqueues email / push delivery (processed by the worker). */
@Injectable()
export class NotificationsService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly queue = new Queue<NotificationQueueJob>(NOTIFICATION_QUEUE, {
    connection: redisConnection(),
    defaultJobOptions: { attempts: 5, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: 1000, removeOnFail: 5000 },
  });

  constructor(private readonly prisma: PrismaService) {}

  async notify(userId: string, type: string, title: string, body?: string, data?: Record<string, unknown>, channels: NotifyJob['channels'] = ['email', 'push']) {
    const n = await this.prisma.notification.create({ data: { userId, type, title, body, data: (data ?? undefined) as Prisma.InputJsonValue | undefined } });
    await this.queue.add(type, { notificationId: n.id, userId, title, body, data, channels }).catch((e) => this.logger.warn(`enqueue failed: ${e.message}`));
    return n;
  }

  /** Queue a transactional email (not stored as a notification). */
  async sendEmail(to: string, subject: string, text: string) {
    await this.queue.add('email', { kind: 'email', to, subject, text }, { removeOnComplete: true, removeOnFail: 100 });
  }

  /** Notify every user holding a given permission (e.g. moderators about a new submission). */
  async notifyPermission(permissionKey: string, type: string, title: string, body?: string, data?: Record<string, unknown>) {
    const users = await this.prisma.user.findMany({
      where: { deletedAt: null, status: 'ACTIVE', roles: { some: { role: { permissions: { some: { permission: { key: permissionKey } } } } } } },
      select: { id: true },
      take: 200,
    });
    await Promise.all(users.map((u) => this.notify(u.id, type, title, body, data, ['email'])));
  }

  async onModuleDestroy() {
    await this.queue.close();
  }
}

@Global()
@Module({ providers: [NotificationsService], exports: [NotificationsService] })
export class NotificationsCoreModule {}
