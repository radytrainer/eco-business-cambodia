import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 chars'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  PUBLIC_API_URL: z.string().default('http://localhost:4000'),
  /** Public web origin, used to build links in emails (e.g. password reset). */
  PUBLIC_WEB_URL: z.string().url().default('http://localhost:3000'),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(60),
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default('ap-southeast-1'),
  S3_PUBLIC_BASE_URL: z.string().optional(),
  MAIL_DRIVER: z.enum(['console', 'ses']).default('console'),
  MAIL_FROM: z.string().default('no-reply@eco-business-cambodia.com'),
  /** Visitor numbers in the admin overview; both empty = off. See docs/deployment/google-analytics.md. */
  GA_PROPERTY_ID: z.string().trim().optional(),
  GA_SERVICE_ACCOUNT_KEY_BASE64: z.string().trim().optional(),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;
/** Validated environment. Fails fast at boot if misconfigured. */
export function env(): Env {
  if (!cached) {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(`Invalid environment:\n${parsed.error.issues.map((i) => ` - ${i.path.join('.')}: ${i.message}`).join('\n')}`);
    }
    if (parsed.data.STORAGE_DRIVER === 's3' && !parsed.data.S3_BUCKET) throw new Error('S3_BUCKET is required when STORAGE_DRIVER=s3');
    cached = parsed.data;
  }
  return cached;
}
