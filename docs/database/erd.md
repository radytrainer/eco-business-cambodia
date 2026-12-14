# Database: entity-relationship overview

The source of truth is [apps/api/prisma/schema.prisma](../../apps/api/prisma/schema.prisma). The SQL migration in `apps/api/prisma/migrations/` also adds things Prisma cannot express:

- a generated PostGIS `geog` column on `businesses`, with a GiST index;
- `pg_trgm` GIN indexes for fuzzy name search;
- CHECK constraints (Cambodia latitude/longitude bounds, valid day of week);
- a trigger that makes `audit_logs` append-only.

PostgreSQL is the permanent store. Redis only holds caches, rate-limit counters and job queues, and everything in it can be rebuilt.

```mermaid
erDiagram
  users ||--o{ user_roles : has
  roles ||--o{ user_roles : grants
  roles ||--o{ role_permissions : bundles
  permissions ||--o{ role_permissions : in
  users ||--o{ refresh_tokens : "sessions (hashed)"
  users ||--o{ businesses : owns
  users ||--o{ favorites : saves
  users ||--o{ notifications : receives
  users ||--o{ push_tokens : registers
  users ||--o{ media_files : uploads

  provinces ||--o{ districts : contains
  provinces ||--o{ businesses : locates
  districts ||--o{ businesses : locates
  categories ||--o{ businesses : "primary category"
  businesses ||--o{ business_translations : "en / km"
  businesses ||--o{ business_categories : "extra categories"
  businesses ||--o{ business_services : offers
  businesses ||--o{ business_materials : accepts
  businesses ||--o{ business_opening_hours : opens
  businesses ||--o{ business_images : gallery
  businesses ||--o{ business_change_requests : "pending edits"
  businesses ||--o{ business_claims : "ownership claims"
  businesses ||--o{ business_verifications : "verification history"
  businesses ||--o{ business_reports : "visitor reports"
  businesses ||--o{ business_daily_stats : "views / clicks per day"
  businesses ||--o{ favorites : "saved by"
  services ||--o{ business_services : ""
  recyclable_materials ||--o{ business_materials : ""

  article_categories ||--o{ articles : groups
  articles ||--o{ article_translations : "en / km"
  environmental_calculators ||--o{ calculator_coefficient_sets : "versioned coefficients"
  calculator_coefficient_sets ||--o{ calculator_results : "computed with"

  partners }o--|| media_files : logo
  audit_logs }o--|| users : actor
```

## Key design decisions

| Topic | Decision |
|---|---|
| IDs | UUID v4 everywhere, except `audit_logs.id` (bigint identity, gives a cheap ordering) |
| Languages | Translatable text goes in `*_translations` tables (businesses, articles) or in `nameEn`/`nameKm` columns (short taxonomy labels). English is required; Khmer is optional and falls back to English. |
| Geo search | `geog geography(Point,4326)` is generated from `latitude`/`longitude`. Radius search uses `ST_DWithin`, sorting by distance uses `ST_Distance`, and map viewports use `ST_MakeEnvelope`. |
| Text search | `pg_trgm` similarity on translation names, plus `ILIKE` on descriptions and addresses. It works for Khmer without a stemmer. |
| Soft delete | `deletedAt` on users, businesses, articles, events and media. Exports and searches exclude deleted rows. |
| Moderation | Owners' edits to a published listing go to `business_change_requests` and do not touch the live row until approved. |
| Demo data | `isDemo` on businesses, articles and events. `pnpm db:seed -- --purge-demo` removes it. The seed never creates demo rows when `NODE_ENV=production`. |
| Provenance | `source`, `sourceRef` and `attributionText` on businesses; `sourceName`, `sourceUrl`, `license` and `permissionStatus` on articles and partners. Only articles marked `OWNED`, `TRANSFERRED` or `LICENSED` can be published. |
| Attribution | `partners.kind = OWNER_ATTRIBUTION` and `locked = true` protect the original owner's logo and credit. Changing them needs the `attribution.manage` permission (super admin), and every change is audited. |
| Calculators | Coefficients are versioned. A saved result points at the exact coefficient set it was computed with. |
| Audit | `audit_logs` stores the actor, action, entity, before/after JSON, IP and user agent. A database trigger blocks `UPDATE` and `DELETE`. |
