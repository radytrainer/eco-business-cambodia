# Graph Report - eco_business_cambodia  (2026-12-12)

## Corpus Check
- 232 files · ~89,209 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 16 file(s) not represented in the graph (top: (none) 6, .example 2, .Dockerfile 2)

## Summary
- 2300 nodes · 6198 edges · 141 communities (118 shown, 23 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 213 edges (avg confidence: 0.86)
- Token cost: 319,893 input · 0 output

## Community Hubs (Navigation)
- Public Web Pages
- Admin Web Pages
- Business API & Web Data Flow
- API Module Wiring
- Admin & Static Pages
- Mobile App Config & Deps
- Admin API Controller
- Legacy Import CLI
- Admin Module & Permissions
- Spec: Platform Features
- Businesses Controller
- API Dev Dependencies
- Account & Owner Pages
- Auth Service
- AWS Deploy Workflow
- API Runtime Dependencies
- Injectable Core Services
- Taxonomy & RBAC Decorators
- Mobile Add-Business Flow
- Auth Controller
- DB Init Migration & Audit Trigger
- Web Dev Dependencies
- Web Layout & Directory Filters
- Monorepo Root Tooling
- Web Runtime Dependencies
- Health & Contact API
- Notifications Worker (BullMQ)
- api-client Package
- validation Package
- Demo Seed Data
- Moderation API
- API TS Config
- Calculators API
- Web TS Config
- Business Tables (SQL)
- Admin Overview Charts
- Calculator Engine
- Claims/Reports/Changes Tables
- Business DTO Mapper
- Web Root Layout & i18n
- shared-types Package
- Settings API
- API Overview Docs
- pnpm Workspace
- Media Upload API
- API Scripts
- Content (Articles/Events) API
- Mobile Business & Notifications
- Mobile Calculators & Tabs
- calculators Package
- Turbo Pipeline
- Mobile Root Layout & i18n
- Expo Agent Rules
- Add Business & Moderation Docs
- Attribution & Partners Model
- Base TS Config
- Testing & Quality Docs
- Sitemap & API Client Core
- ERD: Business Entities
- Favorites API
- Web Map Clustering
- Docker Compose Services
- Migration & Deployment Docs
- Media/Events/Partners Tables
- Me (User) API
- Security & Audit Docs
- Mobile Tips & HTML
- Location Picker (Leaflet)
- Compose Healthchecks
- Spec: Architecture & RBAC
- Architecture Components
- IP & Content Checklist
- Legacy Import Docs
- CI Docker Job
- Article Tables (SQL)
- Category & Service Tables
- Compose Dependencies
- Compose Postgres
- AWS Target Architecture
- Admin & Moderator Guide
- User Guide Features
- CI Build Cache
- Calculator Tables (SQL)
- API e2e TS Config
- Web Docker Build Args
- CI Workflow
- CI Env Vars
- CI Postgres Service
- CI Redis Service
- Nest CLI Config
- HTML Sanitize & CSV
- Expo Placeholder Icons
- Mobile Scripts
- Mobile TS Config
- Getting Started & Security
- Architecture Doc Links
- api-client TS Config
- calculators TS Config
- shared-types TS Config
- validation TS Config
- Legacy Sample Data
- Province/District Tables
- Next.js Config
- Web Scripts
- Compose Env
- Compose Nginx
- API Endpoints & Email
- Directory Search & Geo
- Demo Data & IP Decisions
- Legacy Site Analysis
- OpenGraph Image
- Compose Web Service
- Auth Tables & Audit
- Calculator Data Model
- Progress & Decisions
- Package Scripts
- Config Package
- Small: "business_materials"
- Small: 20261212100000_password_reset/
- Small: tsconfig.build.json
- Small: site.spec.ts
- Small: Original Owner Placeholder Log
- Small: on
- Small: jest.config.js
- Small: argon2@^0.44.0
- Small: ioredis@^5.6.1
- Small: prisma
- Small: jest-e2e.config.js
- Small: @eco/api-client@workspace:*
- Small: @eco/validation@workspace:*
- Small: @radix-ui/react-dialog@^1.1.14
- Small: @tanstack/react-query@^5.108.7
- Small: zod@^4.6.7
- Small: api-entrypoint.sh
- Small: ecs-deploy.sh

## God Nodes (most connected - your core abstractions)
1. `RequestContext` - 88 edges
2. `RequirePermissions()` - 68 edges
3. `AuthUser` - 67 edges
4. `ReqCtx` - 64 edges
5. `Button` - 59 edges
6. `ZBody()` - 57 edges
7. `cn()` - 57 edges
8. `next-intl` - 53 edges
9. `Link` - 52 edges
10. `CurrentUser` - 48 edges

## Surprising Connections (you probably didn't know these)
- `Add a Business from Phone` --semantically_similar_to--> `Add Business Screen (/business/new)`  [INFERRED] [semantically similar]
  docs/guides/user-guide.md → apps/mobile/README.md
- `Original Owner Placeholder Logo (Eco-business, Original platform Cambodia)` --conceptually_related_to--> `Locked Original Owner Attribution`  [INFERRED]
  apps/web/public/attribution/original-owner-logo.svg → docs/guides/admin-guide.md
- `Photo Upload with EXIF Removal` --semantically_similar_to--> `/media Upload Endpoint (re-encode, strip EXIF/GPS)`  [INFERRED] [semantically similar]
  docs/guides/user-guide.md → apps/mobile/README.md
- `AuthUser` --references--> `PermissionKey`  [EXTRACTED]
  apps/api/src/common/request-context.ts → packages/shared-types/src/index.ts
- `AuthUser` --references--> `RoleKey`  [EXTRACTED]
  apps/api/src/common/request-context.ts → packages/shared-types/src/index.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **One backend API serving web and mobile** — readme_rest_api_backend, readme_nextjs, readme_mobile_application, readme_shared_types_validation [EXTRACTED 1.00]
- **Business registration, moderation and verification flow** — readme_business_registration, readme_business_verification, readme_role_moderator, readme_role_business_owner, readme_admin_dashboard [INFERRED 0.85]
- **IP and attribution preservation during migration** — readme_copyright_ip_policy, readme_ip_content_migration_checklist, readme_legacy_data_migration, readme_footer_copyright [EXTRACTED 1.00]
- **Listing submission, claim, change-request and verification workflow** — docs_requirements_02_requirements_and_feature_spec_listing_status_flow, docs_database_erd_business_change_requests, docs_database_erd_business_claims, docs_database_erd_business_verifications, docs_requirements_02_requirements_and_feature_spec_registration_and_verification [INFERRED 0.85]
- **Original owner attribution protection (D3)** — docs_requirements_02_requirements_and_feature_spec_decision_d3_attribution_logos, docs_architecture_architecture_attribution_model, docs_database_erd_partners, docs_database_erd_audit_logs, docs_requirements_01_existing_site_analysis_only_one_planet [INFERRED 0.85]
- **Shared, versioned environmental calculators** — docs_requirements_02_requirements_and_feature_spec_environmental_calculators, docs_architecture_architecture_packages_calculators, docs_database_erd_calculator_coefficient_sets, docs_database_erd_calculator_results [INFERRED 0.85]
- **Rights-controlled legacy import flow** — docs_copyright_ip_and_content_migration_checklist_ip_checklist, docs_database_legacy_import_permission_gating, docs_database_legacy_import_dry_run, docs_database_legacy_import_import_legacy_cli, docs_database_legacy_import_migration_records, docs_database_legacy_import_audit_log_migration_import [EXTRACTED 1.00]
- **AWS deploy pipeline (OIDC, ECR, migrate task, rolling update)** — docs_deployment_aws_deploy_workflow, docs_deployment_aws_github_oidc_deploy_role, docs_deployment_aws_ecs_fargate, docs_deployment_aws_rollback_expand_contract [EXTRACTED 1.00]
- **Original owner heritage and attribution preservation** — docs_progress_decisions_d1_d4, docs_getting_started_heritage_attribution, docs_copyright_ip_and_content_migration_checklist_only_one_planet, docs_copyright_ip_and_content_migration_checklist_attribution_md, docs_deployment_aws_production_seed_policy [INFERRED 0.85]
- **Business listing submission and moderation flow** — docs_guides_user_guide_add_business_wizard, apps_mobile_readme_add_business_screen, docs_guides_admin_guide_listing_moderation_queue, docs_guides_admin_guide_change_requests, docs_testing_testing_business_lifecycle [INFERRED 0.85]
- **Protected original-owner attribution** — docs_guides_admin_guide_locked_owner_attribution, docs_testing_testing_attribution_manage_permission, apps_web_public_attribution_original_owner_logo_placeholder_logo [INFERRED 0.85]
- **Shared packages between web and mobile** — apps_mobile_readme_eco_api_client, apps_mobile_readme_eco_shared_types, apps_mobile_readme_eco_calculators, apps_mobile_readme_shared_zod_schema [EXTRACTED 1.00]
- **Android adaptive icon layer set** — apps_mobile_assets_android_icon_background_adaptive_icon_background, apps_mobile_assets_android_icon_foreground_adaptive_icon_foreground, apps_mobile_assets_android_icon_monochrome_monochrome_icon [INFERRED 0.95]

## Communities (141 total, 23 thin omitted)

### Community 0 - "Public Web Pages"
Cohesion: 0.07
Nodes (59): AboutPage(), BusinessPage(), generateMetadata(), load(), Params, CalculatorsPage(), CalculatorPage(), generateMetadata() (+51 more)

### Community 1 - "Admin Web Pages"
Cohesion: 0.08
Nodes (73): Page(), Page(), Page(), Page(), Page(), Page(), Page(), Page() (+65 more)

### Community 2 - "Business API & Web Data Flow"
Cohesion: 0.03
Nodes (78): localeQuery, reportWithBusinessSchema, trackSchema, FilterData, EcoMapProps, routing, config, ApiClient (+70 more)

### Community 3 - "API Module Wiring"
Cohesion: 0.04
Nodes (35): nestjs-pino@^4.4.0, AdminModule, AppModule, AuditModule, AuthModule, ttlToSeconds(), configureApp(), AllExceptionsFilter (+27 more)

### Community 4 - "Admin & Static Pages"
Cohesion: 0.09
Nodes (55): Page(), Page(), Page(), ContactPage(), ErrorPage(), Page(), Page(), AccountView() (+47 more)

### Community 5 - "Mobile App Config & Deps"
Cohesion: 0.04
Nodes (66): config, dependencies, @eco/api-client@workspace:*, @eco/calculators@workspace:*, @eco/shared-types@workspace:*, @eco/validation@workspace:*, expo@~58.1.3, expo-constants@~58.0.16 (+58 more)

### Community 6 - "Admin API Controller"
Cohesion: 0.08
Nodes (13): AdminController, paged(), ApiZodQuery(), jsonSchema(), ZodValidationPipe, ZQuery(), ContentController, publishedWhere() (+5 more)

### Community 7 - "Legacy Import CLI"
Cohesion: 0.07
Nodes (42): reflect-metadata@^0.2.2, slugify(), Args, fail(), importOne(), main(), parseArgs(), printReport() (+34 more)

### Community 8 - "Admin Module & Permissions"
Cohesion: 0.11
Nodes (31): exportQuery, migrationQuery, PRIVILEGED, AuditEntry, json(), UserAccess, BusinessesModule, IS_PUBLIC (+23 more)

### Community 9 - "Spec: Platform Features"
Cohesion: 0.06
Nodes (42): Admin Dashboard, Audit Logs, BullMQ Background Jobs, Business Directory, Business Profile, Business Registration, Cloudflare, Directory Categories (Recyclers, Repair Shops, etc.) (+34 more)

### Community 10 - "Businesses Controller"
Cohesion: 0.13
Nodes (5): BusinessesController, BusinessesService, CurrentUser, AuthUser, BusinessUpsert

### Community 11 - "API Dev Dependencies"
Cohesion: 0.06
Nodes (44): devDependencies, dotenv-cli@^8.0.0, @eco/config@workspace:*, @faker-js/faker@^9.9.0, jest@^30.0.4, @nestjs/cli@^11.0.7, @nestjs/schematics@^11.0.5, @nestjs/testing@^11.1.0 (+36 more)

### Community 12 - "Account & Owner Pages"
Cohesion: 0.08
Nodes (31): AccountPage(), Page(), Page(), Page(), Loading(), BusinessForm(), BusinessFormValues, CategoriesStep() (+23 more)

### Community 13 - "Auth Service"
Cohesion: 0.12
Nodes (4): AuthService, sha256(), RequestContext, ModerationService

### Community 14 - "AWS Deploy Workflow"
Cohesion: 0.05
Nodes (36): env, environment, runs-on, steps, timeout-minutes, AWS_REGION, ECR_API, ECR_WEB (+28 more)

### Community 15 - "API Runtime Dependencies"
Cohesion: 0.06
Nodes (36): dependencies, @aws-sdk/client-s3@^3.700.0, cookie-parser@^1.4.7, @eco/calculators@workspace:*, @eco/shared-types@workspace:*, @eco/validation@workspace:*, exceljs@^4.4.0, file-type@^16.5.4 (+28 more)

### Community 16 - "Injectable Core Services"
Cohesion: 0.10
Nodes (6): AuditService, PermissionService, AuthGuard, NotificationsService, PrismaService, RedisService

### Community 17 - "Taxonomy & RBAC Decorators"
Cohesion: 0.21
Nodes (8): ReqCtx, RequirePermissions(), ZBody(), TaxonomyController, categoryUpsertSchema, districtUpsertSchema, provinceUpsertSchema, taxonomyItemUpsertSchema

### Community 18 - "Mobile Add-Business Flow"
Cohesion: 0.15
Nodes (24): inCambodia(), NewBusiness(), locate(), submit(), Photo, uploadPhoto(), Account(), AuthForm() (+16 more)

### Community 19 - "Auth Controller"
Cohesion: 0.17
Nodes (9): AuthController, AppRequest, AuthTokensDto, changePasswordSchema, forgotPasswordSchema, loginSchema, refreshSchema, registerSchema (+1 more)

### Community 20 - "DB Init Migration & Audit Trigger"
Cohesion: 0.13
Nodes (25): "audit_logs", audit_logs_actorId_idx, audit_logs_createdAt_idx, audit_logs_entityType_entityId_idx, audit_logs_no_update, "business_translations", business_translations_businessId_locale_key, business_translations_name_trgm_idx (+17 more)

### Community 21 - "Web Dev Dependencies"
Cohesion: 0.11
Nodes (24): devDependencies, @eco/config@workspace:*, server-only@^0.0.1, tailwindcss@^4.3.5, @tailwindcss/postcss@^4.3.5, @types/leaflet@^1.9.20, @types/node@^22.15.0, @types/react@^19.1.10 (+16 more)

### Community 22 - "Web Layout & Directory Filters"
Cohesion: 0.19
Nodes (18): AdminLayout(), metadata, AdminShell(), DesktopPanelPortal(), DirectoryFilters(), Header(), LanguageSwitcher(), NAV (+10 more)

### Community 23 - "Monorepo Root Tooling"
Cohesion: 0.09
Nodes (24): devDependencies, prettier@^3.6.2, tsup@^8.5.0, turbo@^2.11.14, typescript@~5.9.3, engines, node, typescript (+16 more)

### Community 24 - "Web Runtime Dependencies"
Cohesion: 0.09
Nodes (23): dependencies, class-variance-authority@^0.7.1, clsx@^2.1.1, @eco/calculators@workspace:*, @eco/shared-types@workspace:*, @hookform/resolvers@^5.2.0, lucide-react@^0.540.0, next@^16.5.1 (+15 more)

### Community 25 - "Health & Contact API"
Cohesion: 0.16
Nodes (4): Public(), HealthController, PublicSettingsDto, contactSchema

### Community 26 - "Notifications Worker (BullMQ)"
Cohesion: 0.11
Nodes (18): @aws-sdk/client-sesv2@^3.1189.0, bullmq@^5.56.0, pino@^9.7.0, isEmailJob(), NOTIFICATION_QUEUE, NotificationQueueJob, redisConnection(), e (+10 more)

### Community 27 - "api-client Package"
Cohesion: 0.11
Nodes (20): dependencies, @eco/shared-types@workspace:*, @eco/validation@workspace:*, devDependencies, @eco/config@workspace:*, exports, files, @eco/config (+12 more)

### Community 28 - "validation Package"
Cohesion: 0.11
Nodes (20): dependencies, @eco/shared-types@workspace:*, zod@^4.6.7, devDependencies, @eco/config@workspace:*, exports, files, @eco/config (+12 more)

### Community 29 - "Demo Seed Data"
Cohesion: 0.14
Nodes (19): CALC_META, CATEGORIES, DESC, DESC_KM, DISTRICTS, main(), MATERIAL_CATS, MATERIALS (+11 more)

### Community 30 - "Moderation API"
Cohesion: 0.19
Nodes (4): ApiZodBody(), ModerationController, reportUpdateSchema, verifySchema

### Community 31 - "API TS Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, incremental (+11 more)

### Community 32 - "Calculators API"
Cohesion: 0.16
Nodes (8): CalculatorsController, CalculatorsModule, localeQ, CalculatorDto, Locale, calculatorCoefficientsSchema, calculatorComputeSchema, calculatorMetaUpdateSchema

### Community 33 - "Web TS Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 34 - "Business Tables (SQL)"
Cohesion: 0.11
Nodes (18): "business_daily_stats", "business_opening_hours", business_opening_hours_businessId_dayOfWeek_idx, "business_verifications", business_verifications_businessId_createdAt_idx, "businesses", businesses_createdAt_idx, businesses_geog_idx (+10 more)

### Community 35 - "Admin Overview Charts"
Cohesion: 0.29
Nodes (14): Page(), AdminOverview(), BarList(), ChartFrame(), ColumnChart(), compact(), LineChart(), niceMax() (+6 more)

### Community 36 - "Calculator Engine"
Cohesion: 0.12
Nodes (13): Audience, CalculationResult, CalculatorDefinition, CALCULATORS, CoefficientSpec, coffeeCups, finalize(), InputSpec (+5 more)

### Community 37 - "Claims/Reports/Changes Tables"
Cohesion: 0.12
Nodes (17): "business_change_requests", business_change_requests_businessId_idx, business_change_requests_status_createdAt_idx, "business_claims", business_claims_businessId_idx, business_claims_status_createdAt_idx, "business_reports", business_reports_businessId_idx (+9 more)

### Community 38 - "Business DTO Mapper"
Cohesion: 0.21
Nodes (14): cardInclude, CardRow, categoryDto(), detailInclude, DetailRow, pickTranslation(), shorten(), toCard() (+6 more)

### Community 39 - "Web Root Layout & i18n"
Cohesion: 0.18
Nodes (12): AuthState, inter, khmer, LocaleLayout(), viewport, AuthContext, AuthProvider(), AuthState (+4 more)

### Community 40 - "shared-types Package"
Cohesion: 0.12
Nodes (16): dependencies, devDependencies, @eco/config@workspace:*, exports, files, @eco/config, main, module (+8 more)

### Community 42 - "API Overview Docs"
Cohesion: 0.15
Nodes (15): packages/api-client (typed client SDK), API overview (/api/v1), Auth: 15-min access JWT + refresh token (cookie or X-Client mobile), OpenAPI docs at /api/docs (from Zod schemas), Response envelope (success/data/meta, error code), Signed-in user endpoints (favorites, media, businesses, claims), Zod validation (strip unknown, Cambodia bounds), apps/api (NestJS 11, Prisma 6, PostgreSQL+PostGIS, Redis, BullMQ) (+7 more)

### Community 43 - "pnpm Workspace"
Cohesion: 0.12
Nodes (15): allowBuilds, argon2, esbuild, msgpackr-extract, @nestjs/core, @parcel/watcher, prisma, @prisma/client (+7 more)

### Community 45 - "API Scripts"
Cohesion: 0.13
Nodes (15): scripts, build, dev, import:legacy, prisma:generate, prisma:migrate, prisma:migrate:dev, prisma:reset (+7 more)

### Community 46 - "Content (Articles/Events) API"
Cohesion: 0.17
Nodes (13): articleInclude, ArticleInput, ArticleRow, ContentModule, EventInput, pick(), toCard(), toDetail() (+5 more)

### Community 47 - "Mobile Business & Notifications"
Cohesion: 0.24
Nodes (11): Action(), BusinessScreen(), DAYS_EN, DAYS_KM, NotificationRow, Notifications(), api, API_URL (+3 more)

### Community 48 - "Mobile Calculators & Tabs"
Cohesion: 0.33
Nodes (9): CalculatorScreen(), styles, colors, radius, getCalculator(), runCalculator(), expo-router, @expo/vector-icons (+1 more)

### Community 49 - "calculators Package"
Cohesion: 0.15
Nodes (14): dependencies, devDependencies, @eco/config@workspace:*, vitest@^3.2.4, exports, files, @eco/config, main (+6 more)

### Community 50 - "Turbo Pipeline"
Cohesion: 0.13
Nodes (14): dependsOn, outputs, cache, dependsOn, persistent, $schema, tasks, build (+6 more)

### Community 51 - "Mobile Root Layout & i18n"
Cohesion: 0.19
Nodes (10): RootLayout(), unstable_settings, AuthProvider(), Ctx, Dict, dictionaries, en, I18nProvider() (+2 more)

### Community 52 - "Expo Agent Rules"
Cohesion: 0.17
Nodes (11): Mobile AGENTS.md (Expo agent instructions), Development Build (vs Expo Go), EAS Build/Submit/Update, npx expo install (SDK-compatible versions), Expo Router (src/app routes), @eco/api-client, @eco/shared-types, expo-maps (requires development build) (+3 more)

### Community 53 - "Add Business & Moderation Docs"
Cohesion: 0.18
Nodes (13): Add Business Screen (/business/new), expo-image-picker, expo-location, /media Upload Endpoint (re-encode, strip EXIF/GPS), Shared Zod Validation Schema, Listing Moderation Queue (SUBMITTED -> Approve/Reject), Six-step Add Business Form, Business Owner Guide (+5 more)

### Community 54 - "Attribution & Partners Model"
Cohesion: 0.18
Nodes (12): Attribution model (partners.kind, locked rows), articles / article_translations, partners table, Provenance fields (source, license, permissionStatus), 01 Existing Website Analysis, Only One Planet (original owner), SHE Investments (partner), Third-party curated content (needs source/licence) (+4 more)

### Community 55 - "Base TS Config"
Cohesion: 0.15
Nodes (12): compilerOptions, declaration, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, module, moduleResolution, noUncheckedIndexedAccess (+4 more)

### Community 56 - "Testing & Quality Docs"
Cohesion: 0.17
Nodes (12): @eco/calculators, Savings Calculators (waste, money, CO2 over 5 years), EN / Khmer Language Switch, Jest API Unit Tests (security helpers), JSON-LD on Business Detail, Lighthouse Targets (Perf>=85, A11y>=95, SEO>=95), Manual Release Checks, Noto Sans Khmer Font (+4 more)

### Community 57 - "Sitemap & API Client Core"
Cohesion: 0.20
Nodes (9): api, entry(), LOCALES, revalidate, sitemap(), createApiClient(), raw(), refresh() (+1 more)

### Community 58 - "ERD: Business Entities"
Cohesion: 0.20
Nodes (10): business_change_requests (pending edits), business_claims (ownership claims), business_daily_stats (views/clicks), business_translations (en/km), business_verifications (verification history), businesses table, Generated geog geography(Point,4326) column, pg_trgm text search (+2 more)

### Community 60 - "Web Map Clustering"
Cohesion: 0.29
Nodes (10): iconFor(), BboxLoader(), clusterIcon(), Clusters(), EcoMap(), Feature, iconCache, LocateControl() (+2 more)

### Community 61 - "Docker Compose Services"
Cohesion: 0.18
Nodes (10): name, services, worker, volumes, pgdata, uploads, command, depends_on (+2 more)

### Community 62 - "Migration & Deployment Docs"
Cohesion: 0.22
Nodes (11): ATTRIBUTION.md (inherited assets and licences), E. Migration process controls, Final sign-off table, Legacy data import (Phase 7), migration_records table (idempotency and provenance), AWS cost estimate (~190 USD/month prod, ~70 staging), Deploying on AWS, Environment variables (api/worker/web, NEXT_PUBLIC build args) (+3 more)

### Community 63 - "Media/Events/Partners Tables"
Cohesion: 0.20
Nodes (10): "business_images", business_images_businessId_mediaId_key, "events", events_slug_key, events_status_startsAt_idx, "media_files", media_files_storageKey_key, media_files_uploadedById_idx (+2 more)

### Community 65 - "Security & Audit Docs"
Cohesion: 0.20
Nodes (8): Audit Log (immutable), CSV/Excel Exports (audited, personal data), Role Hierarchy (User > Business owner > Moderator > Admin > Super admin), Role Permissions (fine-grained), API End-to-End Suite (Jest + Supertest), Append-only Audit Log DB Trigger, eco_business_test Database, Standard Error Envelope

### Community 66 - "Mobile Tips & HTML"
Cohesion: 0.31
Nodes (7): safeUrl(), Tip(), SITE_URL, Block, decode(), ENTITIES, htmlToBlocks()

### Community 67 - "Location Picker (Leaflet)"
Cohesion: 0.24
Nodes (9): leaflet@^1.9.4, react-leaflet@^5.0.0, CAMBODIA_CENTER, ClickToSet(), LocationPicker(), pin, Recenter(), leaflet (+1 more)

### Community 68 - "Compose Healthchecks"
Cohesion: 0.24
Nodes (10): interval, retries, test, healthcheck, command, healthcheck, image, ports (+2 more)

### Community 69 - "Spec: Architecture & RBAC"
Cohesion: 0.22
Nodes (10): BullMQ background jobs (notifications, exports, maintenance), PermissionsGuard + @RequirePermissions, ElastiCache Redis (cache, queues, rate limits), Admin dashboard (FR-ADM), Non-functional requirements, Notifications (NOT), Permission matrix (RBAC), Public website (FR-WEB) (+2 more)

### Community 70 - "Architecture Components"
Cohesion: 0.31
Nodes (10): Cloudflare (DNS, WAF, CDN), apps/mobile Expo app, pnpm + Turborepo monorepo, apps/api NestJS REST API (/api/v1), apps/web Next.js 16 (SSR/ISR, next-intl), packages/api-client (typed fetch client), packages/validation (shared Zod schemas), API response envelope and conventions (+2 more)

### Community 71 - "IP & Content Checklist"
Cohesion: 0.24
Nodes (8): C. Content (articles, publications, videos, calculators, partner logos), B. Data (Airtable export, survey, My Maps, photos), IP and Content Migration Checklist, Only One Planet (current operator), A. Ownership and agreements, Owner's Airtable export, Exposed Google Maps API key on old site, Outstanding issues (real data, rights, Khmer review, coefficients, device testing)

### Community 72 - "Legacy Import Docs"
Cohesion: 0.20
Nodes (9): Permission status values (Unconfirmed, Transferred, Licensed, Permission needed, Do not migrate), Audit log entry migration.import, Dry run (default; --commit to write), import-legacy CLI (apps/api/src/cli/import-legacy.ts), legacy-import.ts mapping and validation rules, Opening hours format parser, Provenance fields (sourceSystem, sourceId, attributionText), Sample CSV and mapping.example.json (legacy-sample) (+1 more)

### Community 73 - "CI Docker Job"
Cohesion: 0.22
Nodes (10): needs, runs-on, steps, timeout-minutes, docker, name, run, uses (+2 more)

### Community 74 - "Article Tables (SQL)"
Cohesion: 0.22
Nodes (9): "article_categories", article_categories_slug_key, "article_translations", article_translations_articleId_locale_key, article_translations_title_trgm_idx, "articles", articles_slug_key, articles_status_publishedAt_idx (+1 more)

### Community 75 - "Category & Service Tables"
Cohesion: 0.22
Nodes (9): "business_categories", business_categories_categoryId_idx, "business_services", business_services_serviceId_idx, "categories", categories_isActive_sortOrder_idx, categories_slug_key, "services" (+1 more)

### Community 77 - "Compose Dependencies"
Cohesion: 0.22
Nodes (9): depends_on, env_file, profiles, volumes, postgres, redis, condition, condition (+1 more)

### Community 78 - "Compose Postgres"
Cohesion: 0.22
Nodes (9): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, environment, image, ports, restart, volumes (+1 more)

### Community 79 - "AWS Target Architecture"
Cohesion: 0.22
Nodes (7): Rate limits (Redis counters), Deploy workflow (.github/workflows/deploy.yml), ECS Fargate services (api, worker, web) and migrate task, GitHub OIDC deploy role and IAM roles, RDS PostgreSQL 16 + PostGIS (pg_trgm, citext), S3 media bucket + CloudFront (OAC), AWS target architecture (ALB, ECS Fargate, RDS, ElastiCache, S3/CloudFront, SES)

### Community 80 - "Admin & Moderator Guide"
Cohesion: 0.22
Nodes (9): Admin & Moderator Guide, Calculator Coefficient Versioning, Owner Edit Change Requests, Article HTML Sanitization, Ownership Claims, Partner/Sponsor Attribution Logos, User Suspension (session revocation), Claim This Listing (+1 more)

### Community 81 - "User Guide Features"
Cohesion: 0.22
Nodes (9): Reports Moderation, Verified Business Badge, Account Deletion, Directory Search & Filters, Map with Clusters, Near Me (client-side location, never stored), Report Incorrect Information (no account needed), Saved Businesses (+1 more)

### Community 82 - "CI Build Cache"
Cohesion: 0.22
Nodes (9): with, build-args, cache, cache-from, cache-to, context, file, node-version (+1 more)

### Community 83 - "Calculator Tables (SQL)"
Cohesion: 0.29
Nodes (8): "calculator_coefficient_sets", calculator_coefficient_sets_calculatorId_isActive_idx, calculator_coefficient_sets_calculatorId_version_key, "calculator_results", calculator_results_shareToken_key, calculator_results_userId_idx, "environmental_calculators", environmental_calculators_slug_key

### Community 85 - "API e2e TS Config"
Cohesion: 0.25
Nodes (7): compilerOptions, allowJs, incremental, isolatedModules, extends, include, ../tsconfig.json

### Community 86 - "Web Docker Build Args"
Cohesion: 0.32
Nodes (8): build, NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SITE_URL, args, context, dockerfile, build, build

### Community 87 - "CI Workflow"
Cohesion: 0.25
Nodes (7): concurrency, cancel-in-progress, group, jobs, name, permissions, contents

### Community 88 - "CI Env Vars"
Cohesion: 0.25
Nodes (8): CORS_ORIGINS, DATABASE_URL, JWT_ACCESS_SECRET, NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SITE_URL, REDIS_URL, env, env

### Community 89 - "CI Postgres Service"
Cohesion: 0.25
Nodes (8): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, env, image, options, ports, postgres

### Community 90 - "CI Redis Service"
Cohesion: 0.25
Nodes (8): test, image, options, ports, redis, runs-on, services, timeout-minutes

### Community 91 - "Nest CLI Config"
Cohesion: 0.29
Nodes (6): collection, compilerOptions, deleteOutDir, tsConfigPath, $schema, sourceRoot

### Community 92 - "HTML Sanitize & CSV"
Cohesion: 0.38
Nodes (4): sanitize-html@^2.17.0, csvEscape(), cleanHtml(), sanitize-html

### Community 93 - "Expo Placeholder Icons"
Cohesion: 0.38
Nodes (7): Android adaptive icon background (Expo template blueprint guides), Android adaptive icon foreground (blue Expo chevron), Android monochrome icon (grey Expo chevron), Web favicon (small blue Expo chevron), App icon (blue Expo chevron on blueprint guides), Expo default template placeholder branding (not yet project-branded), Splash icon (grey grid with concentric circles placeholder)

### Community 94 - "Mobile Scripts"
Cohesion: 0.29
Nodes (7): scripts, android, doctor, ios, start, test, typecheck

### Community 95 - "Mobile TS Config"
Cohesion: 0.29
Nodes (6): compilerOptions, paths, strict, extends, include, expo/tsconfig.base

### Community 96 - "Getting Started & Security"
Cohesion: 0.29
Nodes (5): Admin endpoints (/admin/*), Admin export CSV/XLSX, AWS Secrets Manager, Eco Business Cambodia (Getting Started), Quick start (pnpm db:up, migrate, seed, dev)

### Community 97 - "Architecture Doc Links"
Cohesion: 0.29
Nodes (5): api/overview.md, deployment/aws.md, System Architecture (Phase 2), Database ERD overview, Main data entities proposal (for Phase 2)

### Community 98 - "api-client TS Config"
Cohesion: 0.29
Nodes (6): compilerOptions, outDir, rootDir, extends, include, ../config/tsconfig.base.json

### Community 99 - "calculators TS Config"
Cohesion: 0.29
Nodes (6): compilerOptions, outDir, rootDir, extends, include, ../config/tsconfig.base.json

### Community 100 - "shared-types TS Config"
Cohesion: 0.29
Nodes (6): compilerOptions, outDir, rootDir, extends, include, ../config/tsconfig.base.json

### Community 101 - "validation TS Config"
Cohesion: 0.29
Nodes (6): compilerOptions, outDir, rootDir, extends, include, ../config/tsconfig.base.json

### Community 102 - "Legacy Sample Data"
Cohesion: 0.33
Nodes (6): businesses.csv (fictional DEMO records), import:legacy Command (dry run / --commit), docs/database/legacy-import.md, Legacy Import Sample, mapping.example.json (column mapping), Content Source & Rights (Owned/Transferred/Licensed/Permission needed)

### Community 103 - "Province/District Tables"
Cohesion: 0.33
Nodes (6): "districts", districts_provinceId_code_key, districts_provinceId_slug_key, "provinces", provinces_code_key, provinces_slug_key

### Community 104 - "Next.js Config"
Cohesion: 0.33
Nodes (4): apiUrl, nextConfig, securityHeaders, withNextIntl

### Community 105 - "Web Scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, start, test:e2e, typecheck

### Community 106 - "Compose Env"
Cohesion: 0.47
Nodes (6): environment, DATABASE_URL, NODE_ENV, REDIS_URL, RUN_MIGRATIONS, environment

### Community 107 - "Compose Nginx"
Cohesion: 0.33
Nodes (6): depends_on, image, ports, profiles, volumes, nginx

### Community 108 - "API Endpoints & Email"
Cohesion: 0.33
Nodes (6): Calculators endpoints (coefficient versions, share tokens), Public endpoints (search, map, taxonomy, CMS, calculators, auth), Amazon SES email, Monitoring (CloudWatch logs/alarms, pino, health uptime check), packages/calculators (shared formulas), Password reset (hashed single-use tokens)

### Community 109 - "Directory Search & Geo"
Cohesion: 0.33
Nodes (5): RDS PostgreSQL 16 + PostGIS (source of truth), Search and geo (geog column, pg_trgm, bbox map endpoint), apps/api/prisma/schema.prisma, Legacy taxonomy to new category mapping, Business directory (FR-DIR)

### Community 110 - "Demo Data & IP Decisions"
Cohesion: 0.33
Nodes (4): Airtable base (legacy data source), Softr (no-code site builder), IP and Content Migration Checklist, IP and migration requirements

### Community 111 - "Legacy Site Analysis"
Cohesion: 0.33
Nodes (5): Google My Maps embed, Legacy page inventory (26 URLs), Quality issues to fix in rebuild, /test-features page (do not migrate), Interactive map, Leaflet + OSM (FR-MAP)

### Community 112 - "OpenGraph Image"
Cohesion: 0.40
Nodes (3): alt, contentType, size

### Community 113 - "Compose Web Service"
Cohesion: 0.40
Nodes (5): API_INTERNAL_URL, web, depends_on, environment, profiles

### Community 114 - "Auth Tables & Audit"
Cohesion: 0.40
Nodes (4): AuditService (append-only audit log), audit_logs (append-only via trigger), refresh_tokens table, users / roles / permissions tables

### Community 115 - "Calculator Data Model"
Cohesion: 0.40
Nodes (5): packages/calculators (pure formulas + default coefficients), calculator_coefficient_sets (versioned), calculator_results, Environmental calculators (FR-CALC), Calculator methodology panel

### Community 116 - "Progress & Decisions"
Cohesion: 0.40
Nodes (3): Demo data (fictional, marked (Demo), --purge-demo), Phases 2-6: Feature-complete MVP, Verification run (unit, e2e, Playwright, typecheck)

### Community 117 - "Package Scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, test, typecheck

### Community 118 - "Config Package"
Cohesion: 0.40
Nodes (4): files, name, private, version

### Community 119 - "Small: "business_materials""
Cohesion: 0.50
Nodes (4): "business_materials", business_materials_materialId_idx, "recyclable_materials", recyclable_materials_slug_key

### Community 120 - "Small: 20261212100000_password_reset/"
Cohesion: 0.83
Nodes (3): "password_reset_tokens", password_reset_tokens_tokenHash_key, password_reset_tokens_userId_idx

### Community 121 - "Small: tsconfig.build.json"
Cohesion: 0.50
Nodes (3): exclude, extends, ./tsconfig.json

### Community 124 - "Small: Original Owner Placeholder Log"
Cohesion: 0.50
Nodes (4): Original Owner Placeholder Logo (Eco-business, Original platform Cambodia), Site Favicon (green rounded square with white leaf), Locked Original Owner Attribution, attribution.manage Permission

### Community 125 - "Small: on"
Cohesion: 0.50
Nodes (4): on, pull_request, push, branches

## Knowledge Gaps
- **89 isolated node(s):** `RFC-4180`, `../tsconfig.json`, `./tsconfig.json`, `expo/tsconfig.base`, `../config/tsconfig.base.json` (+84 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 731 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `Admin Module & Permissions` to `Calculators API`, `API Module Wiring`, `Business DTO Mapper`, `Legacy Import CLI`, `API Dev Dependencies`, `Content (Articles/Events) API`, `API Runtime Dependencies`, `Notifications Worker (BullMQ)`, `Demo Seed Data`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **What connects `RFC-4180`, `../tsconfig.json`, `./tsconfig.json` to the rest of the system?**
  _89 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Public Web Pages` be split into smaller, more focused modules?**
  _Cohesion score 0.06995614035087719 - nodes in this community are weakly interconnected._
- **Why does `@nestjs/common` connect `Admin Module & Permissions` to `Calculators API`, `Business API & Web Data Flow`, `API Module Wiring`, `Business DTO Mapper`, `API Dev Dependencies`, `Content (Articles/Events) API`, `API Runtime Dependencies`, `Auth Controller`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `Admin Web Pages` be split into smaller, more focused modules?**
  _Cohesion score 0.08488241881298993 - nodes in this community are weakly interconnected._
- **Why does `next-intl` connect `Public Web Pages` to `Admin Web Pages`, `Business API & Web Data Flow`, `Admin Overview Charts`, `Admin & Static Pages`, `Web Root Layout & i18n`, `Next.js Config`, `Account & Owner Pages`, `Web Dev Dependencies`, `Web Layout & Directory Filters`, `Web Runtime Dependencies`, `Web Map Clustering`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._
- **Should `Business API & Web Data Flow` be split into smaller, more focused modules?**
  _Cohesion score 0.03153368370759675 - nodes in this community are weakly interconnected._