# System Architecture

**Phase 2 deliverable.** See also: [database/erd.md](../database/erd.md), [api/overview.md](../api/overview.md), [deployment/aws.md](../deployment/aws.md).

## 1. Context

```mermaid
flowchart LR
  subgraph Clients
    W[Next.js web<br/>public + owner + admin]
    M[Expo app<br/>Android / iOS]
  end
  CF[Cloudflare<br/>DNS · WAF · CDN]
  subgraph AWS
    ALB[Application Load Balancer]
    WEB[web container<br/>Next.js SSR/ISR]
    API[api container<br/>NestJS /api/v1]
    WRK[worker container<br/>BullMQ jobs]
    PG[(RDS PostgreSQL 16<br/>+ PostGIS)]
    RD[(ElastiCache Redis)]
    S3[(S3 media bucket)]
    SES[SES email]
  end
  EXPO[Expo Push Service]
  OSM[Map tiles<br/>OSM-based provider]

  W --> CF --> ALB
  M --> CF
  ALB --> WEB
  ALB --> API
  WEB -- server fetch --> API
  API --> PG
  API --> RD
  API --> S3
  API -- enqueue --> RD
  WRK -- consume --> RD
  WRK --> PG
  WRK --> SES
  WRK --> EXPO
  W -. tiles .-> OSM
  M -. tiles .-> OSM
```

**Principles**
- There is **one API** for web and mobile. Business rules live only in `apps/api`. Pure, shared logic (validation schemas, calculator formulas) lives in `packages/*`.
- **PostgreSQL is the source of truth.** Redis is used only for cache, rate limits, queues and permission caches, never for permanent data.
- The API is stateless and scales horizontally. Workers scale independently.
- Every sensitive operation is authorised in the backend, through permission guards and ownership checks.

## 2. Monorepo

```
apps/
  api/        NestJS 11 REST API + BullMQ worker entrypoint
  web/        Next.js 16 (App Router, next-intl en/km, Tailwind 4, shadcn-style UI)
  mobile/     Expo (Expo Router, TanStack Query, SecureStore)
packages/
  shared-types/  enums, permission keys, API envelope types
  validation/    Zod schemas (request bodies + query params), shared by API/web/mobile
  calculators/   pure calculator formulas + default coefficients
  api-client/    typed fetch client used by web and mobile
  config/        shared tsconfig
infrastructure/
  docker/  nginx/
docs/
```

Tooling: pnpm workspaces and Turborepo. Shared packages are built with tsup to CJS + ESM.

**Version choices.** Next.js uses the latest stable major (16), as required. NestJS 11 and Prisma 6 are pinned to their mature majors; upgrades to Nest 12 and Prisma 7 are tracked as follow-up work. Zod 4 is used, and its built-in JSON Schema export feeds Swagger.

## 3. Request flow and conventions

- Base path: `/api/v1`. Swagger UI is at `/api/docs`, and the JSON spec at `/api/docs-json`.
- Success response: `{ "success": true, "data": …, "meta"?: { page, pageSize, total, totalPages } }`
- Error response: `{ "success": false, "error": { "code", "message", "details"? } }`
- Validation: a `ZodValidationPipe` with the shared schemas. Unknown keys are stripped.
- Pagination: `page` (from 1) and `pageSize` (at most 100). Sorting: `sort=field` or `sort=-field`.
- Logging: structured JSON (pino) with request IDs.
- Rate limiting: a Redis-backed throttler, with a global limit plus stricter limits on authentication and public forms.

## 4. Security architecture

| Concern | Design |
|---|---|
| Passwords | Argon2id |
| Access token | JWT (HS256 in dev, secret from env), 15 min, includes `sub` and `roles` |
| Refresh token | 256-bit random opaque token. Only its SHA-256 hash is stored. It rotates on every refresh. Reusing a revoked token revokes the whole token family. Lifetime 30 days |
| Web token storage | Refresh token in an `HttpOnly; Secure; SameSite=Strict` cookie scoped to `/api/v1/auth`; access token kept in memory. CSRF: SameSite=Strict + Origin check on cookie refresh |
| Mobile token storage | Expo SecureStore. The refresh token is sent in the request body |
| Authorisation | Role → permissions (database). `PermissionsGuard` with `@RequirePermissions()`, plus ownership checks in services. User permissions are cached in Redis for 5 minutes and cleared when roles change |
| Input | Zod validation everywhere. Prisma parameterised queries; raw SQL only through tagged templates. CMS HTML is sanitised on write |
| Uploads | MIME sniffing (magic bytes), 5 MB limit, images re-encoded to WebP with sharp (removes EXIF/GPS), random storage keys, S3 private bucket + CloudFront |
| Transport / headers | HTTPS only, Helmet, strict CORS allow-list from env |
| Audit | `AuditService.log()` on every privileged change. Audit log entries are append-only |
| Secrets | Only in environment variables (AWS Secrets Manager in prod). `.env` is git-ignored; `.env.example` is provided |

## 5. Search and geo

- `businesses.latitude` / `longitude` are the source columns. A **generated** `geog geography(Point,4326)` column with a GiST index serves radius (`ST_DWithin`), distance sorting and bounding-box map queries.
- Text search uses `pg_trgm` GIN indexes on the English and Khmer name columns of `business_translations`. Trigram matching works for Khmer, which has no word spaces.
- Map endpoint `GET /businesses/map?bbox=…` returns lightweight markers, cached in Redis for 60 seconds by rounded bbox and filters.

## 6. Background jobs (BullMQ)

| Queue | Jobs |
|---|---|
| `notifications` | email (SES / console in dev), Expo push, in-app record |
| `exports` | CSV/XLSX exports of large admin tables → S3 → signed URL |
| `maintenance` | stats roll-up, expired token cleanup |

## 7. Attribution model (decision D3)

`partners` table with `kind` ∈ `OWNER_ATTRIBUTION | PARTNER | SPONSOR`. The footer shows all active `OWNER_ATTRIBUTION` logos, in order, together with the configurable copyright line (`settings.footer.copyright`). Rows marked `locked` can be edited or deleted **only** by super administrators, and every change is written to the audit log.
