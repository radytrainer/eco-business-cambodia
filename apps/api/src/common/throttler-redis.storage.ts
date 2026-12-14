import { Injectable } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { RedisService } from '../redis/redis.service';

interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

/** Shared rate-limit counters in Redis so limits hold across API instances. Fails open if Redis is down. */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly redis: RedisService) {}

  async increment(key: string, ttl: number, limit: number, blockDuration: number, throttlerName: string): Promise<ThrottlerStorageRecord> {
    const hitKey = `rl:${throttlerName}:${key}`;
    const blockKey = `${hitKey}:blocked`;
    try {
      const blockedTtl = await this.redis.client.pttl(blockKey);
      if (blockedTtl > 0) return { totalHits: limit + 1, timeToExpire: Math.ceil(blockedTtl / 1000), isBlocked: true, timeToBlockExpire: Math.ceil(blockedTtl / 1000) };
      const [[, hits], [, pttl]] = (await this.redis.client.multi().incr(hitKey).pttl(hitKey).exec()) as [[null, number], [null, number]];
      if (pttl < 0) await this.redis.client.pexpire(hitKey, ttl);
      const timeToExpire = Math.ceil((pttl < 0 ? ttl : pttl) / 1000);
      if (hits > limit) {
        await this.redis.client.set(blockKey, '1', 'PX', blockDuration || ttl);
        return { totalHits: hits, timeToExpire, isBlocked: true, timeToBlockExpire: Math.ceil((blockDuration || ttl) / 1000) };
      }
      return { totalHits: hits, timeToExpire, isBlocked: false, timeToBlockExpire: 0 };
    } catch {
      return { totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 };
    }
  }
}
