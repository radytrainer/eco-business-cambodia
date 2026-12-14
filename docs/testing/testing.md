# Testing

| Layer | Tool | Where | Command |
|---|---|---|---|
| Calculator formulas | Vitest | `packages/calculators/src/*.test.ts` | `pnpm --filter @eco/calculators test` |
| API unit tests (security helpers) | Jest | `apps/api/src/**/*.spec.ts` | `pnpm --filter @eco/api test` |
| API end-to-end | Jest + Supertest against a real Postgres/Redis | `apps/api/test/*.e2e-spec.ts` | `pnpm --filter @eco/api test:e2e` |
| Web end-to-end | Playwright | `apps/web/e2e/*.spec.ts` | `pnpm --filter @eco/web test:e2e` |
| Types | `tsc --noEmit` | all packages | `pnpm -r typecheck` |

## API end-to-end suite

It runs against a **separate database (`eco_business_test`) and Redis DB 1**, so development data is never touched (`apps/api/test/setup-env.js`). Before the first run:

```bash
pnpm db:up
docker compose exec postgres createdb -U eco eco_business_test
cd apps/api && DATABASE_URL=postgresql://eco:<pw>@localhost:5433/eco_business_test pnpm exec prisma migrate deploy
```

The suite covers:

- **Authentication:** registration, login, wrong password, refresh-token rotation, detection of a reused (stolen) refresh token, which revokes the whole token family, and the httpOnly cookie for web.
- **Authorisation:**
  - anonymous users get 401 and normal users get 403 on admin routes;
  - an admin cannot grant ADMIN or SUPER_ADMIN;
  - the locked owner-attribution row cannot be edited without `attribution.manage`.
- **Business lifecycle:** create draft → submit → moderator approves → public → owner edit becomes a change request → approve → search finds it.
- **Data integrity:** the audit log is append-only (a database trigger rejects `UPDATE`/`DELETE`). Validation errors return the standard error envelope.
- **Community features:** guest reports and favourites.

## Web end-to-end (Playwright)

The tests need the API (with seeded demo data) and the web app running:

```bash
pnpm --filter @eco/web exec playwright install chromium   # first time only
pnpm --filter @eco/web build && pnpm --filter @eco/web start &
pnpm --filter @eco/web test:e2e
```

They cover:

- home and directory search;
- switching between English and Khmer;
- business detail, including JSON-LD;
- the calculator;
- the login redirect for protected pages;
- an admin user reaching the admin overview.

## Manual checks before a release

- Khmer text renders with the Noto Sans Khmer font and comfortable line height on iOS Safari and Android Chrome.
- Map clustering at country zoom, and the "use my location" permission flow.
- Image upload from a phone camera (HEIC → WebP) and removal of EXIF GPS data.
- Keyboard-only navigation through the header, filters, dialogs and the business form. Visible focus rings.
- Lighthouse on `/en` and `/en/directory`: Performance ≥ 85 (mobile), Accessibility ≥ 95, SEO ≥ 95.
