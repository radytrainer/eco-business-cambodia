import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { env } from '../config/env';

/** Redis is used ONLY for cache, rate limiting, queues and permission caches — never as source of truth. */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly client = new Redis(env().REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: false });

  constructor() {
    this.client.on('error', (e) => this.logger.warn(`redis: ${e.message}`));
  }

  /** Cache-aside helper. Falls back to the loader if Redis is unavailable. */
  async cached<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
    try {
      const hit = await this.client.get(key);
      if (hit) return JSON.parse(hit) as T;
    } catch {
      return loader();
    }
    const value = await loader();
    this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds).catch(() => undefined);
    return value;
  }

  async del(...keys: string[]) {
    if (keys.length) await this.client.del(...keys).catch(() => undefined);
  }

  /** Delete keys by prefix (SCAN; safe for production). */
  async delPrefix(prefix: string) {
    let cursor = '0';
    try {
      do {
        const [next, keys] = await this.client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 200);
        cursor = next;
        if (keys.length) await this.client.del(...keys);
      } while (cursor !== '0');
    } catch {
      /* cache invalidation is best-effort */
    }
  }

  async onModuleDestroy() {
    await this.client.quit().catch(() => undefined);
  }
}

@Global()
@Module({ providers: [RedisService], exports: [RedisService] })
export class RedisModule {}
