import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { env } from './config/env';
import { LOCAL_UPLOAD_DIR } from './media/storage.service';

/** Shared app configuration (used by main.ts and e2e tests). */
export function configureApp(app: INestApplication) {
  const e = env();
  const express = app as NestExpressApplication;
  express.set('trust proxy', 1); // behind ALB / Cloudflare / nginx
  express.disable('x-powered-by');
  app.useLogger(app.get(Logger));
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cookieParser());
  const origins = e.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  app.enableCors({ origin: origins, credentials: true, methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'], allowedHeaders: ['Content-Type', 'Authorization', 'X-Client', 'X-Request-Id'] });
  app.setGlobalPrefix('api/v1');
  if (e.STORAGE_DRIVER === 'local') express.useStaticAssets(LOCAL_UPLOAD_DIR, { prefix: '/uploads/', maxAge: '30d', immutable: true });

  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Eco Business Cambodia API')
      .setDescription('REST API v1 for the web and mobile apps. Responses use the envelope { success, data, meta? } / { success:false, error }.')
      .setVersion('1.0.0')
      .addBearerAuth()
      .build(),
  );
  SwaggerModule.setup('api/docs', app, doc, { jsonDocumentUrl: 'api/docs-json' });
  return app;
}
