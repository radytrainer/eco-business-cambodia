# Progress Report

## Phase 1: Discovery and requirements (2026-12-11)

**Status:** Complete, waiting for review and approval. As the readme requires, no code has been written yet.

### Completed
- Analysed the existing site: 26 pages, navigation, taxonomy, technology (Softr + Airtable), attribution, and quality issues. See [requirements/01-existing-site-analysis.md](requirements/01-existing-site-analysis.md).
- Requirements and feature specification: functional requirements with IDs and priorities, non-functional requirements, permission matrix, proposed data-model changes, success criteria. See [requirements/02-requirements-and-feature-spec.md](requirements/02-requirements-and-feature-spec.md).
- IP and content migration checklist. See [copyright/ip-and-content-migration-checklist.md](copyright/ip-and-content-migration-checklist.md).

### Outstanding issues and blockers
1. The listing data lives in Airtable and is not in the public HTML. Counts and field mapping need an export from the owner.
2. Which rights were transferred (brand, content, photos, partner logos) is not confirmed.
3. A Google Maps API key is exposed on the old site. The seller should rotate or restrict it.
4. Ten open questions for the owner are listed in §11 of the specification.

### Next: Phase 2, System architecture
- Architecture diagram (web, mobile, API, PostgreSQL with PostGIS, Redis/BullMQ, object storage, Cloudflare)
- Database ERD, Prisma schema draft, index plan
- OpenAPI outline for `/api/v1/*`
- Security architecture (authentication flow, token rotation, RBAC model, upload pipeline)
- Monorepo layout (pnpm workspaces + Turborepo) and infrastructure/CI plan

Phase 3 (UI/UX design system and wireframes) follows. Coding starts at Phase 4, once Phases 1–3 are approved.

---

## Decisions received (2026-12-11)
D1: extra categories approved. D2: build now with **demo data**, real data later. D3: keep the original owner's logo and copyright in the footer as a **list of attribution logos**, with more to come. D4: deploy on **AWS**. See §10a of the specification.

## Phases 2–6: Architecture, build, tests, deployment (2026-12-12)

**Status:** Feature-complete MVP running locally on demo data. Not yet deployed. Real data and a rights confirmation from the owner are still needed.

### Completed
| Area | Delivered |
|---|---|
| Architecture & data | [architecture.md](architecture/architecture.md), [ERD](database/erd.md), Prisma schema and SQL migration: PostGIS geography, trigram search, check constraints, append-only audit trigger |
| API | NestJS `/api/v1`:<br>• auth (JWT, rotating refresh tokens with reuse detection, argon2id)<br>• RBAC with 23 permissions and ownership checks<br>• search, geo and map endpoints<br>• business lifecycle with moderation, change requests and claims<br>• reports, favourites<br>• media pipeline (type sniffing, WebP re-encoding, EXIF removal; local or S3)<br>• CMS with HTML sanitising and content-rights gating<br>• versioned calculators<br>• settings with a locked owner-attribution row<br>• admin overview, users and roles, audit log, CSV/XLSX export with formula-injection guard<br>• BullMQ worker (email via SES, Expo push)<br>• OpenAPI at `/api/docs`. See [API overview](api/overview.md). |
| Web | Next.js 16, EN/KM:<br>• home (search-first hero with popular categories, numbers and newest listings; directory groups + category tiles; eco-actions explainer; recently added; map; business-owner band; guides), directory (header band with listing count, group tabs with real per-group counts, one results toolbar, cards with category/verified badges and logo) with URL-state filters, categories, map with clustering, calculators hub with the business calculator open on the page (type and see results without another click; personal calculators as compact cards), business detail (JSON-LD; identity card over the cover, sticky section links, an eco summary with the 9 areas lit or dimmed and one colour-coded card per area with a plain-language explanation, contact and hours with today and open-now), calculators<br>• learn, events, about (heritage and partners), contact<br>• login and register, account (favourites, notifications, profile, delete)<br>• **owner dashboard**: 7-step listing form (including eco-actions) with map pin picker, photo uploads, opening hours, 30-day stats chart, submit for review<br>• **admin**: overview charts, businesses, moderation queues, users/roles/permission matrix, articles and events, categories, calculator coefficients, attribution logos and settings, contact messages, audit log, exports<br>• sitemap, robots, generated OG image |
| Mobile | Expo SDK 58: home screen with greeting, search, summary card (counts, Near me, Map), a 3 × 3 category grid, directory-group shortcuts and featured / recently added carousels; *All categories* list (grouped, searchable); a page per category (coloured header, search in category, Near me / Verified, featured, full list); full search with infinite list, filters and near-me; business page with cover, identity card, quick actions, an eco summary (number of practices, the 9 areas lit or dimmed, tap to jump) and one folding card per area with a plain-language explanation, then about, opening hours with open-now (Cambodia time), contact and photos; native map (expo-maps): round pins in the category colour with the white category icon, the same style as the website (PNG pins drawn by the API at /map-pins/{icon}.png, cached); full screen with floating search, colour-coded category filters, place count, locate-me and show-all-Cambodia buttons, and a preview card (view details, directions) when a pin is tapped; business detail (call, directions, save, share, report); tips (search, type tabs with counts, topics, featured + guides carousel + latest; tip page with cover, type/topic, watch-video button and attribution); calculators sharing the same formulas (hub: business calculator first as a featured card, personal calculators as a compact 2-column grid, how-it-works; calculator: inputs with units, live results card with 5-year total); notifications inbox (All/Unread, grouped Today/Yesterday/Earlier, an icon per type, tap to open the listing or the editor when changes are needed); account (profile header, counters, my businesses with review status, saved, settings, login/register with forgot-password, push, delete); add or edit a business from the phone in 5 steps (drafts and sent-back listings are saved and submitted; live listings send a change request; fields the phone form does not show are kept) (basics, location with GPS, contact, eco-actions, photos & review) using the same submission rules as the website and API. The refresh token is kept in secure storage. |
| Infrastructure | Dockerfiles for api/worker and web (multi-stage, non-root, health checks); nginx reference proxy; docker compose; CI workflow (typecheck, unit, API e2e with Postgres/Redis services, builds, image builds); manual **AWS ECS Fargate deploy workflow** (OIDC, ECR, one-off migration task, rolling update). See [aws.md](deployment/aws.md). |
| Docs | [Getting started](GETTING-STARTED.md), [testing](testing/testing.md), [user/owner guide](guides/user-guide.md), [admin guide](guides/admin-guide.md) |

### Verification run
- Calculators unit tests: 6 of 6 pass.
- API unit tests (CSV injection, HTML sanitiser): 6 of 6 pass.
- API e2e: 20 of 20 pass.
- Web Playwright: 8 of 8 pass (search, language switch, JSON-LD, calculator, auth redirect, admin login, 403 for normal users).
- Typecheck is clean for api, web and mobile.
- `next build` succeeds. All public routes return 200 against the live API; unknown routes return 404.
- Docker images build. Both containers run against Postgres/Redis, and migrations run on start.
- Mobile Android bundle exports; `expo-doctor` passes 20 of 20 checks.

### Outstanding issues
1. **Real data:** waiting for the owner's Airtable export. An import script (`source = MIGRATION`, `migration_records`) still needs to be written against the real field mapping.
2. **Rights confirmation:** which content, photos and logos were transferred. The real logos were supplied by the project lead on 2026-12-13 (`apps/web/public/attribution/`: Eco-Business Cambodia — original platform; Impact Hub Phnom Penh — owner & operator; Passerelles Numériques — development partner), set with `apps/api/src/cli/set-partner-logos.ts`. Written confirmation of logo use is still to be filed (checklist A3/C9).
3. **Khmer translations** on web and mobile need a native-speaker review. District codes in the seed are placeholders.
4. **Calculator coefficients** are illustrative and need sourced values before launch.
5. **Not yet verified on devices:** the mobile map needs a development build plus a Google Maps Android key. Push needs an EAS project ID. The mobile app has been typechecked and bundled, but not yet run on a device.
6. Admin UI text is English-only for now. The public site and mobile app are bilingual.
7. The API image (about 1.3 GB) includes dev dependencies. Use `pnpm deploy --prod` later to shrink it.
8. The old site's exposed Google Maps key should be rotated by the seller.

### Next
- Provision the AWS staging environment (VPC, RDS+PostGIS, ElastiCache, S3/CloudFront, ECS) and run the Deploy workflow.
- Write the Airtable import script once the export arrives. Remove demo data (`--purge-demo`) and set `NEXT_PUBLIC_SHOW_DEMO_NOTICE=false`.
- Mobile: run `eas init`, build a development client, test on Android and iOS devices, then prepare store listings.
- Accessibility and Lighthouse pass. Khmer review. Load test the search and map endpoints.

## Continued build: readme gaps closed (2026-12-12)

### Completed
- **Password reset:**
  - API: `POST /auth/forgot-password` and `/auth/reset-password`, backed by a new `password_reset_tokens` table (migration `20261212100000_password_reset`).
  - Only a SHA-256 hash of the token is stored. Each token works once and expires after 60 minutes. There is a limit of 3 requests per account per hour, plus an IP rate limit.
  - The response is the same whether or not the account exists. A completed reset signs out every session and is written to the audit log.
  - The email goes out as a direct job on the queue, so the link is never stored as an in-app notification. The worker also purges expired reset tokens.
  - Web: `/forgot-password` and `/reset-password` pages in EN and KM, with `no-referrer` on the reset page and both pages excluded in robots.txt.
- **Route aliases from the readme spec:** `GET /districts?province=` and `POST /reports`.
- **Phase 7 legacy import:**
  - `pnpm --filter @eco/api import:legacy`. It is a dry run unless you pass `--commit`, and it is idempotent through `migration_records`.
  - Rows whose rights are not OWNED, TRANSFERRED or LICENSED are refused. Records keep their attribution and ownership metadata, and each import is audited.
  - Imports land in the moderation queue by default.
  - Includes a sample CSV with deliberately bad rows and a field mapping file. Guide: [database/legacy-import.md](database/legacy-import.md). The IP checklist now links to it.
- **Mobile:**
  - **Tips** tab: article list and detail, with source and licence attribution.
  - **Add a business** screen: GPS, camera or library photos, and category/province/district pickers. It submits to moderation.

### Verification run
- API unit tests: 15 of 15 pass (adds CSV parser, hours parser and row mapping/validation).
- API e2e: 24 of 24 pass (adds forgot/reset password, `/districts` and `/reports`).
- Web Playwright: 9 of 9 pass (adds the forgot/reset pages). `next build` succeeds.
- Typecheck is clean for api, web and mobile.
- Legacy import against the sample file: 8 rows, 3 valid, 5 rejected with reasons, 1 imported with warnings. A second run skips the rows already imported.
- **Mobile on the Pixel 8 emulator (Expo Go):**
  - Working: Tips list and detail in KM and EN; the Add-a-business form; login; GPS filling the coordinates; camera capture adding a photo.
  - The first submission failed with "Unsupported FormDataPart implementation". Expo's `fetch` needs a real Blob, so photos are now sent as `expo-file-system` `File` objects.
  - The fixed flow was then checked against the API (photo upload, create, submit, ending in SUBMITTED with 1 image).
  - **Not re-tested in the device UI:** the emulator ran out of memory before that could happen.

### Outstanding issues (additions)
- Re-test the photo upload on a real phone or a fresh emulator (the API side of the flow is verified).
- Dev database now holds 2 sample imports (`sourceSystem = sample`, marked demo) and 1 "Mobile Flow Test (Demo)" submission from testing. All are removed by `--purge-demo` or a reseed.

## Eco-actions, filter sidebar and calculator redesign (2026-12-13)
The old website listed each business's "Eco-actions". They are now a first-class feature:
- **Data:** `eco_actions` (24 seeded, in 5 groups: energy, water, plastic, waste & recycling, community & staff) and `business_eco_actions`. Migration `20261213090000_eco_actions`. Wording is generic (for example, the old site's "Cans/Cardboard given to Edjai" became "Cans and cardboard sent for recycling"). **Khmer labels need native-speaker review.**
- **API:** `GET /eco-actions`, `ecoActions` on business detail, `ecoActions` search filter (must match all selected), `ecoActionIds` on create/update (published listings still go through change requests), admin CRUD under `taxonomy.manage`. Hidden eco-actions disappear from profiles and filters.
- **Web:** grouped "Eco-actions" section on the business page; new step 3 "Eco-actions" in the owner form (7 steps now); "Eco-actions" section in the directory filters with removable chips; admin management on the Taxonomy page.
- **Mobile:** grouped eco-actions on the business screen.
- **Demo data:** demo businesses get a random set of eco-actions (dev only; removed with `--purge-demo`).
- **Checks:** API unit 19/19, API e2e 27/27 (2 new eco-action tests), web Playwright 10/10, web and mobile type-checks clean, mobile i18n tests pass.
- **Also this round:** directory filter sidebar regrouped into titled sections with active-filter chips; calculator list and detail pages redesigned.

## Directory groups: Food & Drink, Accommodation, Eco-Businesses (2026-12-13)

- `Category.group` (enum `CategoryGroup`, default `ECO_BUSINESS`). Migration `20261213120000_category_groups` sets the restaurants/cafés and accommodation categories.
- API: `/businesses?group=<slug>`; categories expose `group`; admins change it with `PATCH /admin/categories/:id {group}`.
- Web: an *Eco-Biz Directory* dropdown in the header (and in the mobile menu), group tabs on `/directory` (the heading, meta, canonical and map follow the group), a Category filter grouped by type, the home page categories in three group cards, group URLs in the sitemap, and a *Directory group* column in admin Taxonomy.
- Fix: in Zod 4, `.partial()` still applies defaults, so PATCH requests reset fields they did not send. Hiding a category reset its icon, colour, order and group; editing an event set it back to DRAFT; editing a partner reset its order, visibility and permission status. PATCH endpoints now use `patchOf()` from `@eco/validation`.
- Tests: API e2e 29/29 (group filter, partial update keeps fields); Playwright 11/11 (menu and group tabs).
- Not done yet: the mobile app has no group chips on Explore.

## Old-site content imported; Environmental Info section (2026-12-12)

- Snapshot of eco-business-cambodia.com (Softr/Airtable public data, Google map layer, 1,264 images) in `data/legacy-snapshot/` (git-ignored), made by `scripts/legacy-harvest/`. Internal fields (contact names/emails, admin notes, form comments) are dropped.
- New importer `pnpm --filter @eco/api import:old-site` (idempotent; unit tests in `src/cli/import-old-site.spec.ts`). See [old-site import](database/old-site-import.md).
- Imported into the dev database: 298 businesses (57 waiting for an exact pin, status SUBMITTED), 64 new eco-actions, 494 articles, 107 videos, 100 infographics, 17 DIY guides, 52 eco-organisations, 1,191 images.
- New content types `VIDEO` and `INFOGRAPHIC`, with `Article.mediaUrl` and `Article.language` (migration `20261213150000_media_content_types`).
- Web: *Environmental Info* menu (Articles & publications, Videos, Infographics, DIY & guides, Eco-organisations), video player, full-size infographic with download, topic filters and search on Learn, YouTube thumbnails on cards. Admin article form has video link and language fields.
- Business page: the name no longer sits on the cover photo, and logos fit their box. The demo banner now says only listings marked "(Demo)" are examples.
- Tests: API unit 25/25, API e2e 29/29, Playwright 11/11.
- To do: get written permission (checklist A7); set pins for the 57 SUBMITTED listings; Khmer names/descriptions for imported businesses (the old site had them only for some pitches).

## Demo data removed (2026-12-12)

- Dev database purged with `pnpm --filter @eco/api prisma:seed -- --purge-demo`: 81 demo businesses, 6 demo articles, 3 demo events and the 2 article categories only they used. The site now shows only the imported real content (241 published listings, 57 waiting for a map pin, 769 Environmental Info items).
- The purge is remembered (setting `demo.purged`), so running the seed again no longer recreates demo content (`--with-demo` forces it).
- The "demonstration data" banner is now off unless `NEXT_PUBLIC_SHOW_DEMO_NOTICE=true`.
- Kept on purpose: the five `@demo.eco-business.local` login accounts (development only; never created when `NODE_ENV=production`), and the demo content in the separate e2e test database, which the API tests use as fixtures.

## Learn, articles and events redesigned; location in the search bar (2026-12-12)

- Learn list: landing view (featured article, section cards with counts, latest videos and infographics); type tabs with counts that follow the search/topic; empty types hidden; "results for" line with clear link; filtered pages are noindex.
- Article page: breadcrumb, meta line, hero image with credit, source card, topic chips, share (Facebook, Telegram, copy link), sidebar, related items; repeated summary and internal licence notes are no longer shown. Articles now return `categorySlug`.
- Events: new list page (next-up card, upcoming and past cards with date badges, call to action) and new event page `/events/[slug]` (add to Google Calendar or .ics, map link, share, Event structured data). New API endpoint `GET /events/:slug`. Three demo events (isDemo, "(Demo)") were added for preview; remove them with `--purge-demo`.
- Directory: location moved from the sidebar to a "where" picker in the search bar (near me with distance, popular places, province/district).
- Brand icons (Facebook, Instagram, YouTube, Telegram) on business pages and in the footer; Facebook button in the mobile app.
- Fix: pages now revalidate every 60 s (`[locale]/layout.tsx`), so a page built while the API was unreachable no longer stays empty.
- Mobile: image URLs from a local API are rewritten for devices (`mediaUrl`), demo notice removed, logos fit their box, "Near me" handles unavailable location, Metro ignores build/data folders (`apps/mobile/metro.config.js`).

## Add-a-business form redesigned (2026-12-12)

- Five steps instead of seven (Basics, Location & contact, Opening hours, Eco-actions & services, Photos & submit), with a stepper that shows done/error state, a progress bar, inline errors, a checklist and a direct **Submit for review** button (owners no longer save first and submit separately).
- Opening hours are entered as groups of days with the same hours (presets Mon–Fri, Mon–Sat, Every day, Weekend; open 24 hours; "No fixed hours"), with a live summary.
- Required before submitting (shared rule `submissionIssues` in `@eco/validation`, enforced by `POST /businesses/:id/submit` with `422 INCOMPLETE_LISTING`): description ≥ 40 characters, address, at least one contact method, at least one eco-action. Drafts still only need name, category, province and map pin.
- Tests: API e2e 30/30 (new: incomplete draft is refused with the missing items), Playwright 11/11.


## Phase 9 started: infrastructure as code (2026-12-14)

### Completed
- **Terraform for the whole AWS environment** in `infrastructure/terraform` (replaces the 9 manual console steps): VPC and security groups; RDS PostgreSQL 16 (encrypted, forced TLS, PITR); ElastiCache Redis 7 (`noeviction`, TLS, auth token); private versioned media bucket behind CloudFront; ECR; ECS Fargate api / web / worker services with automatic rollback and CPU autoscaling, plus the `migrate` task; ALB with ACM certificate and HTTP→HTTPS redirect; Secrets Manager secret generated by Terraform; IAM roles including the GitHub OIDC deploy role scoped to the repository and environment; SES domain identity.
- **Backups:** RDS automated backups + point-in-time recovery, AWS Backup plan (daily 35 days, monthly 90/365 days), S3 versioning (90 days), production deletion protection + final snapshot. Restore procedure documented.
- **Monitoring:** 10 CloudWatch alarms emailed through SNS (5xx, unhealthy containers, p95 latency, database CPU/storage/connections, Redis memory, worker down), Container Insights, log retention.
- `environments/staging.tfvars` (about USD 70–90/month) and `production.tfvars` (about USD 190/month); Terraform outputs give the Cloudflare DNS records, the SES DKIM records, the GitHub environment values and the one-off seed command.
- CI: new `terraform` job (`fmt -check`, `validate`). [aws.md](deployment/aws.md) rewritten around Terraform.

### Verification
- `terraform fmt` and `terraform validate` pass (Terraform 1.9, AWS provider 5.x). Nothing has been created on AWS: no `plan` or `apply` was run (no AWS credentials on this machine).

### Blocked on the owner
1. An AWS account (or credentials with admin rights) and approval of the monthly cost.
2. The domain names for staging and production, and access to their DNS (Cloudflare).
3. ~~A GitHub repository~~ done: radytrainer/eco-business-cambodia (the GitHub environments still need the values from `terraform output github_environment`).
4. The email address that should receive alarms, and the domain email is sent from.

## Deploying with the local data (2026-12-14)

### Completed
- **Data transfer to AWS:** `infrastructure/scripts/export-local-data.sh` (local dump without sessions, reset links or push tokens) and `transfer-to-aws.sh <env>` (media → S3, dump → private transfer bucket, one-off `restore` ECS task in the VPC). `restore-in-ecs.sh` restores in a single transaction, refuses to overwrite a database with tables unless forced, leaves out the PostGIS extensions RDS does not need, rewrites `localhost` media links to CloudFront and suspends the demo accounts.
- Terraform: private transfer bucket (encrypted, HTTPS-only, expires after 3 days) and `restore` task definition (`postgres:16`); new outputs used by the script.
- `pnpm --filter @eco/api create-admin <email> "<name>"`: creates or promotes a real super admin (hidden password prompt, same rules and argon2id hashing as sign-up).
- Mobile app source is now tracked in the main repository (it was a nested git repository, so GitHub only had a pointer to it).
- [aws.md](deployment/aws.md): "Moving the local data to AWS".

### Verification
- Full rehearsal against a throwaway PostGIS 16 database, with the stock `postgres:16` image running the restore script: 301 businesses, 770 articles, 1,194 media files, 210 districts, 8 migrations restored; 0 localhost links left; demo users suspended; a second run refused (exit 2). `create-admin` tested on a scratch copy (weak or mismatched password and demo addresses refused; roles SUPER_ADMIN + USER; argon2id hash). `terraform validate` passes. Nothing has run on AWS yet.

## Business calculators from the original website (2026-12-14)

- **Hotel Water Bottle** and **Coffee Shop Cup** calculators (`hotel-bottles`, `coffee-shop-cups` in `@eco/calculators`), carried over from the original site's Calconic calculators with the same formulas and default prices. The formulas were worked out from the old site's results and confirmed with two sets of the owner's test inputs.
- Two changes agreed with the owner: reusables are bought in whole units (the old coffee calculator showed 8 cups but charged for 7.5), and savings are shown as **first year** (includes buying the reusables) and **every year after**, plus a 5-year total.
- Layout like the original: "About your hotel/shop" → "About reusables" → savings, every price editable, the original disclaimer (EN/KM); our plastic-kg and CO₂ estimates are shown alongside. Web (`business-calculator.tsx`) and mobile (`calculator-panel.tsx`) render any calculator that declares `sections`.
- Calculator names, descriptions and display order (Coffee Shop Cup, Hotel Water Bottle, Reusable Packaging Savings, then the personal calculators) live in the calculator definitions. At start-up the API adds missing calculators (coefficient version 1) and applies the order, so a deploy needs no seed step; nothing else about existing calculators is changed.
- Tests: calculator package 11/11 (both owner test cases and the old-site defaults), API unit 27/27.

### Only the old website's two calculators are shown (2026-12-14)

The site and the app now show only **Coffee Shop** and **Hotel**. The five others (Reusable Packaging, Plastic Bottles, Coffee Cups, Plastic Bags, Waste Reduction) are moved to `RETIRED_CALCULATORS` in `packages/calculators`. Their formulas and tests are kept, and so are their database rows and past results; their pages return "not found" and they are hidden from the admin Calculators screen. To show one again, move it back into `CALCULATORS`.

## Phases 6, 7 and 8: mobile, migration, testing & security (2026-12-14)

### Completed
- **Phase 7, migration**
  - Importer bug fixed. It merged different branches because it dropped text in brackets and Khmer letters from names; it now compares the full name within the same province.
  - New repair script `repair-merged-listings` fixes an already-imported database: 6 PTT branches, 3 Tela stations and 4 duplicate battery points; one missing listing created; two left-over demo records removed. It shows the changes first and applies them only with `--commit`.
  - The migration check accepts deliberately merged records.
  - New admin tool **Listings that need an exact pin** (Migration screen): paste a Google Maps link or coordinates, or drag the pin, then save or save & publish. Recorded in the audit log.
  - Details in [old-site-import.md](database/old-site-import.md).
- **Phase 8, testing & security**
  - Accessibility: axe tests on 13 pages. Fixed low-contrast badges and labels, an invalid list role, and the 404 page's missing title (the page now has a title and `noindex`).
  - Security:
    - Content Security Policy on the web app.
    - Lockout of an account after 10 wrong passwords in 15 minutes, whatever the IP address.
    - Upload type read from the file's bytes; the `file-type` package removed.
    - `sharp` upgraded; vulnerable sub-dependencies pinned. `pnpm audit --prod` went from 13 advisories to 6; the 6 left are all in build and test tools.
  - New end-to-end tests for uploads (EXIF removed, SVG and PHP refused), Excel export, the lockout and the pin tool.
  - Load-test script: `scripts/load-test.mjs`.
  - [UAT plan](testing/uat-plan.md).
  - Details in [testing.md](testing/testing.md).
- **Phase 6, mobile**
  - The search screen has group chips (Food & Drink, Accommodation, Eco-Businesses), like the web directory.
  - Links shared from Expo Go now open the right screen on a cold start, instead of the home screen (`+native-intent.tsx`).
  - The calculators screen shows the two remaining calculators full width; an old calculator link shows "no longer available".
  - New screen tests: calculator with the owner's inputs, search groups, link handling.

### Verification
- Calculators 12/12.
- API unit 32/32 and end-to-end 40/40.
- Web Playwright 28/28.
- axe: 0 serious violations. CSP: 0 violations.
- Mobile Jest 35/35; `tsc` and ESLint clean.
- Migration check: 1,093 records, 0 errors, 0 warnings (was 28 errors).
- Load test: 25 concurrent clients, 0 errors; search p95 under 200 ms; map p95 under 100 ms.
- On the Android emulator: search groups, and opening a calculator link with the app closed.

### Not yet done / needs the owner
1. **58 listings need an exact map pin** before they can be published. Use the new admin tool; a moderator can do about 20 an hour.
2. Decide what to do with online-only listings (e.g. "(FB Group)") that have no shop to pin.
3. **App store builds:**
   - an Expo (EAS) account and project ID;
   - a Google Maps Android API key;
   - an Apple developer account (USD 99/year) for iOS.
4. People for the UAT plan, including a Khmer reader to review the Khmer text.
5. Written permission from the old site's owner for the imported content (checklist A7). The verbal permission is noted.
6. Not tested yet:
   - Lighthouse scores;
   - photo upload from the mobile app on a real phone (the server side is covered by tests);
   - a load test against the real server.
