# Eco Business Cambodia

A bilingual (English / ខ្មែរ) directory of environmentally responsible businesses in Cambodia: recyclers, repair shops, refill stations, zero-waste shops and eco-friendly cafés and hotels. It includes a map, impact calculators, articles and events, an owner dashboard and moderation tools.

> **Heritage & attribution:** the original Eco-Business Cambodia directory was created by **Only One Planet Cambodia**. The owner's logo and copyright notice are kept in the footer as a protected (locked) attribution entry. See [docs/copyright](copyright/ip-and-content-migration-checklist.md).
>
> **Data:** the real listings and Environmental Info content come from the old site (see [old-site import](database/old-site-import.md)). On a fresh database, the seed adds fictional "(Demo)" listings, articles and events for development; remove them with `pnpm --filter @eco/api prisma:seed -- --purge-demo` (they are then never recreated unless you pass `--with-demo`).

## Monorepo

| Path | What |
|---|---|
| `apps/web` | Next.js 16 site: public pages, owner dashboard, admin (next-intl, Tailwind 4, Leaflet/OSM) |
| `apps/api` | NestJS 11 REST API `/api/v1` (Prisma 6, PostgreSQL 16 + PostGIS, Redis, BullMQ worker) |
| `apps/mobile` | Expo SDK 58 app (Expo Router, expo-maps, secure-store) |
| `packages/shared-types` | DTOs, enums, permission keys |
| `packages/validation` | Zod schemas shared by API, web and mobile |
| `packages/api-client` | Typed fetch client with token refresh |
| `packages/calculators` | Calculator formulas (the same results on every platform) |
| `infrastructure/` | Dockerfiles, nginx config, ECS deploy script |
| `docs/` | Requirements, architecture, ERD, API, deployment, testing, guides |

## Quick start (development)

Requirements: Node 22+, pnpm 11, Docker.

```bash
cp .env.example .env               # set POSTGRES_PASSWORD and a random JWT_ACCESS_SECRET
pnpm install
pnpm db:up                         # PostgreSQL+PostGIS (port 5433) and Redis (port 6380)
pnpm --filter "./packages/**" build
pnpm db:migrate && pnpm db:seed    # reference data (+ demo data on a fresh development database)
pnpm dev                           # API http://localhost:4000 (docs at /api/docs) + web http://localhost:3000
pnpm --filter @eco/api worker      # optional: email/push/maintenance jobs
```

Demo accounts (development only, created by the seed): `superadmin@`, `admin@`, `moderator@`, `owner@` and `user@demo.eco-business.local`. The password is `SEED_PASSWORD`, or `EcoDemo-2026` if that is not set. Remove the demo listings, articles and events with `pnpm --filter @eco/api prisma:seed -- --purge-demo` (the accounts stay).

To try the Moderation screen, add sample items (1 change request, 1 ownership claim, 2 reports for a hidden demo draft listing, plus 3 contact messages from `@demo.example`): `cd apps/api && npx dotenv -e ../../.env -- npx ts-node src/cli/seed-demo-moderation.ts` (`--remove` deletes them; `--purge-demo` also removes them).

Full stack in containers: `docker compose --profile app up --build`, then open http://localhost:8080.

## Tests

```bash
pnpm --filter @eco/calculators test     # formula unit tests
pnpm --filter @eco/api test             # API unit tests
pnpm --filter @eco/api test:e2e         # API end-to-end (separate test DB)
pnpm --filter @eco/web test:e2e         # Playwright (web + API running)
pnpm -r typecheck
```

See [docs/testing/testing.md](testing/testing.md).

## Documentation

- [Requirements & feature spec](requirements/02-requirements-and-feature-spec.md) · [Analysis of the old site](requirements/01-existing-site-analysis.md)
- [Architecture](architecture/architecture.md) · [Database ERD](database/erd.md) · [API overview](api/overview.md)
- [Deploying on AWS](deployment/aws.md)
- [User & business owner guide](guides/user-guide.md) · [Admin & moderator guide](guides/admin-guide.md)
- [Progress reports](PROGRESS.md)

## Security notes

- Secrets live only in environment variables or AWS Secrets Manager. Nothing in `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*` is secret.
- Every permission is enforced by the API (RBAC plus ownership checks). The apps only hide controls.
- PostgreSQL is the source of truth. Redis holds only caches, rate limits and queues.
