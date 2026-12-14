# Testing

| Layer | Tool | Where | Command |
|---|---|---|---|
| Calculator formulas | Vitest | `packages/calculators/src/*.test.ts` | `pnpm --filter @eco/calculators test` |
| API unit tests (security helpers) | Jest | `apps/api/src/**/*.spec.ts` | `pnpm --filter @eco/api test` |
| API end-to-end | Jest + Supertest against a real Postgres/Redis | `apps/api/test/*.e2e-spec.ts` | `pnpm --filter @eco/api test:e2e` |
| Web end-to-end, accessibility (axe), security headers | Playwright + `@axe-core/playwright` | `apps/web/e2e/*.spec.ts` | `pnpm --filter @eco/web test:e2e` |
| Mobile logic and screens | Jest (`jest-expo`) + Testing Library | `apps/mobile/src/__tests__` | `pnpm --filter @eco/mobile test` |
| Load | Node script | `scripts/load-test.mjs` | `node scripts/load-test.mjs <apiBase> <businessSlug> 25 10` |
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
- **Map pins for imported listings:** a normal user gets 403; a pin outside Cambodia gets 400; "save & publish" makes the listing public, rewrites the migration note and writes two audit entries; publishing again gets 409.
- **Uploads:** a JPEG is stored as WebP with the EXIF data (including GPS) removed; SVG and a PHP file renamed `.jpg` are refused (`UNSUPPORTED_MEDIA_TYPE`); a broken JPEG is refused (`INVALID_IMAGE`). The file type is read from the file's first bytes, not from its name or the browser.
- **Excel export** returns a real `.xlsx` (zip) file.
- **Login lockout:** after 10 wrong passwords in 15 minutes an account answers 429 `TOO_MANY_ATTEMPTS` even from new IP addresses; a password reset unlocks it.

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

`quality.spec.ts` adds:

- **Accessibility:** axe (WCAG 2.1 A/AA) on 13 pages in English and Khmer: home, directory, map, a business, calculators, learn, events, about, contact, login, register, the 404 page. The test fails on any *serious* or *critical* violation.
- **Content Security Policy:** the header is present, and no page logs a CSP violation.
- **404 page:** unknown addresses show the "not found" page with a title and `noindex`.
- Only the two calculators from the old site are listed; the About page uses the square partner logos and the footer the wide ones.

## Mobile tests

`pnpm --filter @eco/mobile test` (35 tests): helpers (Khmer text, phone numbers, events, HTML, links), the shared UI parts, the calculator screen with the owner's test inputs (coffee shop $1,871.25 first year, $1,916.25 after), the search screen's group chips, and the Expo Go link fix (`+native-intent.tsx`).

## Results, Phase 8 (2026-12-14)

| Check | Result |
|---|---|
| Calculator package | 12/12 |
| API unit / end-to-end | 32/32, 40/40 |
| Web Playwright | 28/28 (two login tests can time out on a cold dev server; they pass when run again) |
| axe | 0 serious or critical violations on 13 pages |
| CSP | 0 violations on 11 pages |
| Mobile Jest | 35/35 |
| Migration check | 1,093 records, 0 errors, 0 warnings |

**Load test** (local dev machine, 25 concurrent clients, 10 seconds per address, database with the imported data):

| Address | Requests/s | p95 | Errors |
|---|---|---|---|
| Search | 180–200 | < 200 ms | 0 |
| Business page | 189 | 181 ms | 0 |
| Map pins, all Cambodia | 363 | 91 ms | 0 |
| Map pins, Phnom Penh | 440 | 75 ms | 0 |
| Categories | 812 | 42 ms | 0 |

A production server should do better (compiled code, no dev tools running); run the script again there before launch, from another machine.

## Security review (2026-12-14)

- **Fixed:** uploaded files are recognised by their first bytes (`media/sniff-image.ts`), which removed the `file-type` package; `sharp` upgraded to 0.35; `exceljs` and `effect` dependencies pinned to fixed versions (`pnpm-workspace.yaml` overrides); a Content Security Policy on the web app; per-account login lockout on top of the per-IP rate limit.
- **Already in place and re-checked:** argon2id passwords, refresh-token rotation with reuse detection, httpOnly cookies, role and permission guards on every admin route, HTML sanitising of articles, append-only audit log, private media bucket.
- **`pnpm audit --prod`:** 13 → 6 advisories. The 6 left are in build and test tools (`deepmerge-ts` in the Prisma config loader, `glob` / `minimatch` in Jest and in the zip library), not in code that handles requests. Check again at each release.
- The 404 page answers HTTP 200 (Next.js streams the page before it knows) but carries `noindex`, so search engines do not index it.

## Manual checks before a release

- Khmer text renders with the Noto Sans Khmer font and comfortable line height on iOS Safari and Android Chrome.
- Map clustering at country zoom, and the "use my location" permission flow.
- Image upload from a phone camera (HEIC → WebP) and removal of EXIF GPS data.
- Keyboard-only navigation through the header, filters, dialogs and the business form. Visible focus rings.
- Photo upload from the mobile app (camera and gallery).
- Lighthouse on `/en` and `/en/directory`: Performance ≥ 85 (mobile), Accessibility ≥ 95, SEO ≥ 95.
