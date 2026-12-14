import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { RequestMethod } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'crypto';
import { env } from './config/env';
import { PrismaModule } from './prisma/prisma.service';
import { RedisModule, RedisService } from './redis/redis.service';
import { AuditModule } from './audit/audit.service';
import { NotificationsCoreModule } from './notifications/notifications.service';
import { AuthModule } from './auth/auth.module';
import { BusinessesModule } from './businesses/businesses.module';
import { ModerationModule } from './moderation/moderation.module';
import { FavoritesModule } from './favorites/favorites.controller';
import { TaxonomyModule } from './taxonomy/taxonomy.module';
import { SettingsModule } from './settings/settings.module';
import { MediaModule } from './media/media.module';
import { ContentModule } from './content/content.module';
import { CalculatorsModule } from './calculators/calculators.module';
import { AdminModule } from './admin/admin.module';
import { MiscModule } from './misc/misc.module';
import { MapPinsModule } from './map-pins/map-pins.module';
import { AuthGuard } from './common/guards/auth.guard';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { EnvelopeInterceptor } from './common/interceptors/envelope.interceptor';
import { RedisThrottlerStorage } from './common/throttler-redis.storage';

@Module({
  imports: [
    LoggerModule.forRoot({
      // Express 5 / path-to-regexp v8 wildcard syntax (avoids the legacy '*' route warning)
      forRoutes: [{ path: '{*splat}', method: RequestMethod.ALL }],
      pinoHttp: {
        level: env().NODE_ENV === 'production' ? 'info' : env().NODE_ENV === 'test' ? 'silent' : 'debug',
        genReqId: (req) => (req.headers['x-request-id'] as string) ?? randomUUID(),
        redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
        transport: env().NODE_ENV === 'development' ? { target: 'pino-pretty', options: { singleLine: true } } : undefined,
        autoLogging: { ignore: (req) => req.url === '/api/v1/health' },
      },
    }),
    PrismaModule,
    RedisModule,
    ThrottlerModule.forRootAsync({
      inject: [RedisService],
      useFactory: (redis: RedisService) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
    AuditModule,
    NotificationsCoreModule,
    AuthModule,
    BusinessesModule,
    ModerationModule,
    FavoritesModule,
    TaxonomyModule,
    SettingsModule,
    MediaModule,
    ContentModule,
    CalculatorsModule,
    AdminModule,
    MiscModule,
    MapPinsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
