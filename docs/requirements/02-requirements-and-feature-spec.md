# 02 — Requirements and Feature Specification

**Project:** Eco Business Cambodia, full platform rebuild
**Phase:** 1, Discovery and requirements
**Status:** Draft for review and approval
**Source documents:** [readme.md](../../readme.md), [01-existing-site-analysis.md](01-existing-site-analysis.md)

---

## 1. Purpose

The platform connects people in Cambodia with environmentally responsible businesses, recycling and repair services, refill points, eco organisations and educational content. It is available on the web and as Android and iOS apps, in English and Khmer.

## 2. Scope

**In scope:** public website, business directory, business-owner dashboard, admin dashboard, REST API, Android and iOS apps (Expo), map and location services, environmental calculators, registration and verification workflow, CMS for educational content, and migration of authorised legacy data.

**Out of scope for version 1 (proposed):** payments or paid listings, reviews and star ratings, chat between users and businesses, and third-party integrations beyond maps, email and push notifications.

## 3. Stakeholders and roles

| Role | Main goals |
|---|---|
| Guest | Find eco businesses and services nearby, read guides, use calculators |
| Registered user | Save favourites, report wrong information, suggest updates and new businesses |
| Business owner | Claim or create a listing, keep it up to date, see statistics |
| Moderator | Review submissions, changes and reports |
| Administrator | Manage content, taxonomy, users and locations; view analytics |
| Super administrator | Configure the system, manage roles and admins, view audit logs, manage IP/attribution settings |
| Original IP owner (Only One Planet) | Keep their attribution; review migrated content |

The backend enforces every permission. The frontend only hides controls for convenience. The full permission matrix is in §7.

## 4. Functional requirements

IDs use the form `FR-<area>-<n>`. Priority: **M** = must have for launch, **S** = should have, **C** = could have.

### 4.1 Public website (WEB)

| ID | Requirement | Pri |
|---|---|---|
| FR-WEB-1 | Homepage with hero search, category explorer, featured and recently added businesses, map preview, initiatives, statistics, popular recyclers and repair shops, "Join as a business" CTA, latest articles, and a footer with configurable copyright | M |
| FR-WEB-2 | English and Khmer switcher. The locale is part of the URL (`/en/...`, `/km/...`) and the page has `hreflang` tags | M |
| FR-WEB-3 | About page that keeps the original owner's story and attribution | M |
| FR-WEB-4 | Contact / feedback form, with spam protection | M |
| FR-WEB-5 | Partner/sponsor section, managed by admins, shown only for partners whose logo rights are confirmed | S |
| FR-WEB-6 | Events listing (carried over from the current site) | S |

### 4.2 Business directory (DIR)

| ID | Requirement | Pri |
|---|---|---|
| FR-DIR-1 | Categories: the 10 from the readme, plus **Sustainable Accommodation** and **Water Refill Stations**, pending your approval (see §11). A business can belong to several categories, with one marked primary | M |
| FR-DIR-2 | Full-text search on name, description and services, in both languages | M |
| FR-DIR-3 | Filters: category, province, district, verified status, services, accepted materials, "open now" | M |
| FR-DIR-4 | Search near a location (radius from the user's position or a chosen point) | M |
| FR-DIR-5 | List and map views of the same results; the view state is kept in the URL | M |
| FR-DIR-6 | Sort by relevance, distance, newest, recently updated, or name | M |
| FR-DIR-7 | Server-side pagination | M |
| FR-DIR-8 | Category landing pages that search engines can index (e.g. `/en/recyclers`, `/en/repair-shops`) | M |

### 4.3 Business profile (PRO)

| ID | Requirement | Pri |
|---|---|---|
| FR-PRO-1 | Fields: name (EN/KM), logo, cover, description (EN/KM), categories, phone, email, website, Facebook, Telegram, address, province, district, GPS, opening hours (including special closures), services, accepted materials, photo gallery, verification status, map, last-updated date | M |
| FR-PRO-2 | Each profile has its own indexable URL with a slug (`/en/business/{slug}`), JSON-LD `LocalBusiness` data and Open Graph tags | M |
| FR-PRO-3 | Actions: call, email, Telegram, directions (Google Maps, Apple Maps or OSM deep link), share, save to favourites | M |
| FR-PRO-4 | "Report incorrect information" and "Suggest an update" forms. Guests can submit with spam protection; signed-in users' reports are linked to their account | M |
| FR-PRO-5 | Attribution block for migrated listings, where the source requires it (e.g. "Originally listed by Eco-Business Cambodia / Only One Planet") | M |
| FR-PRO-6 | Page-view and contact-click counters for owner statistics | S |

### 4.4 Interactive map (MAP)

| ID | Requirement | Pri |
|---|---|---|
| FR-MAP-1 | Leaflet with OpenStreetMap tiles and correct OSM attribution | M |
| FR-MAP-2 | Category-specific markers (colour and icon) and marker clustering | M |
| FR-MAP-3 | Popups with name, category, verified badge and a link to the profile | M |
| FR-MAP-4 | Results limited to the visible map area, with category filters | M |
| FR-MAP-5 | "Use my location" asks for permission and handles a refusal | M |
| FR-MAP-6 | Usable with touch on mobile web | M |
| FR-MAP-7 | Production tile source: we need a provider or self-hosted tiles, because the public OSM tile servers do not allow heavy production use | M |

### 4.5 Registration and verification (REG)

| ID | Requirement | Pri |
|---|---|---|
| FR-REG-1 | Sign up with email and password, plus email verification. Login with Google is a could-have | M |
| FR-REG-2 | Multi-step "Add your business" wizard: details, categories and services, location (map pin), hours, photos, review and submit | M |
| FR-REG-3 | Owners can **claim** an existing, possibly migrated, listing. A moderator approves the claim using evidence | M |
| FR-REG-4 | Status flow: `draft → submitted → in_review → approved/published → verified` or `rejected` (with a reason). Edits to a published listing create a **pending change**, which a moderator reviews before it goes live | M |
| FR-REG-5 | Verification is separate from publishing. It needs moderator checks and is recorded with who verified it and when | M |
| FR-REG-6 | Owner dashboard: my businesses, statuses, edit, photos, statistics (views and contact clicks), notifications | M |
| FR-REG-7 | Guests can nominate a business they do not own, as the current site allows | S |

### 4.6 Environmental calculators (CALC)

| ID | Requirement | Pri |
|---|---|---|
| FR-CALC-1 | Calculators: plastic bottles, single-use coffee cups, plastic bags, waste reduction, reusable packaging savings. Grouped "For Individuals" and "For Businesses", like the current site | M |
| FR-CALC-2 | Each calculator shows inputs, the estimated waste avoided (count and kg), money saved (KHR/USD) and the environmental impact (e.g. CO₂e), with a chart | M |
| FR-CALC-3 | A **methodology panel** for each calculator: the formula, each assumption with its source and date, and the notice "Estimates only, not independently verified measurements" | M |
| FR-CALC-4 | Admins edit coefficients (unit weight, price, CO₂ factor) with version history. Saved results record which coefficient version they used | M |
| FR-CALC-5 | Shareable results via a URL with parameters and an OG image. Saving results requires login | S |
| FR-CALC-6 | Calculations run in a shared package, so the web, mobile and API produce the same results | M |

### 4.7 Educational content / CMS (CMS)

| ID | Requirement | Pri |
|---|---|---|
| FR-CMS-1 | Content types: Article, Guide (recycling / waste reduction), News, Business Story, Campaign, Resource (publication file, video, infographic, DIY) and Event | M |
| FR-CMS-2 | EN/KM versions of each item, linked to each other. Publishing one language does not require the other | M |
| FR-CMS-3 | Rich-text editor, cover image, tags, categories, author, draft/scheduled/published states, SEO fields | M |
| FR-CMS-4 | **Source and licence fields** on every content item and media file (author, original source URL, licence, permission status, attribution text). External content cannot be published until its permission status is cleared | M |
| FR-CMS-5 | Embedded videos are links or embeds of third-party platforms; we do not re-host them | M |

### 4.8 Admin dashboard (ADM)

| ID | Requirement | Pri |
|---|---|---|
| FR-ADM-1 | Overview: business totals by status, category and province; users; recent registrations and updates; open reports; activity chart | M |
| FR-ADM-2 | Modules: businesses, verification queue, change requests, users, roles and permissions, categories, provinces and districts, services, materials, content, media, reports, calculators, partners, settings, audit logs, IP and migration checklist | M |
| FR-ADM-3 | Tables with search, filters, sorting, pagination and bulk actions | M |
| FR-ADM-4 | CSV and XLSX export, run as background jobs for large exports | M |
| FR-ADM-5 | Footer copyright text and attribution lines can be changed only by a super administrator, and every change is audited | M |

### 4.9 Mobile apps (MOB)

| ID | Requirement | Pri |
|---|---|---|
| FR-MOB-1 | Expo apps for Android and iOS. Bottom tabs: Explore, Map, Learn, Saved, Account | M |
| FR-MOB-2 | Search, filter, map with clustering, directions deep links, business details, favourites | M |
| FR-MOB-3 | Sign up and log in, with tokens stored in SecureStore | M |
| FR-MOB-4 | Submit a business or report, with camera or gallery upload and GPS pin | M |
| FR-MOB-5 | Calculators (shared package), tips and articles | M |
| FR-MOB-6 | Push notifications (Expo push): status of my submissions, new content | S |
| FR-MOB-7 | Recently viewed listings and favourites stay available offline | C |

### 4.10 Notifications (NOT)

Email and in-app notifications for: submission status, claim decisions, report outcomes, moderator queue alerts. Push notifications on mobile. Users can choose which notifications they receive. Sending runs through BullMQ background jobs.

## 5. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | Public pages: LCP < 2.5 s on a mid-range Android over 4G. API p95 < 300 ms for directory searches on a cache hit and < 800 ms on a miss |
| Scalability | Stateless API behind a load balancer. PostgreSQL is the source of truth. Redis is used only for cache, queues, rate limits and sessions |
| Availability | 99.5% monthly target. Daily database backups kept for 30 days, plus point-in-time recovery. Restore tested every quarter |
| Security | Argon2id password hashing. JWT access tokens (short-lived) plus rotating refresh tokens with reuse detection. RBAC in the backend. Validation with Zod and class-validator. Prisma parameterised queries. Sanitised HTML (CMS). CSRF protection for cookie-based web sessions. Strict CORS. Rate limits. Upload type and size checks with images re-encoded. Secrets only in environment variables or a secret manager |
| Privacy | Personal data is limited to accounts and reports. Reporter identity is visible only to moderators. Account deletion is supported. Follows Cambodian law and GDPR-style good practice |
| Accessibility | WCAG 2.2 AA on the web. Screen-reader labels in the apps |
| i18n | Unicode Khmer rendering with Noto Sans Khmer / Kantumruy Pro. No layout that assumes Latin text length. Numbers and dates formatted per locale. Prices in KHR and USD |
| SEO | SSR or ISR for public pages, sitemap index (businesses, categories, articles, per locale), robots.txt, canonical URLs, JSON-LD, OG tags, optimised images |
| Observability | Structured logs, error tracking, uptime checks, web vitals |
| Auditability | Every create, update and delete on businesses, users, roles, settings, content and attribution writes an audit log entry (actor, action, entity, before and after, IP, time) |

## 6. Main data entities (for Phase 2)

These are the readme's entities with the following proposed changes, to be finalised in the Phase 2 ERD:

- **Merge** `business_locations` into `businesses`. Each listing has one physical location, stored as a PostGIS `geography(Point)` column. Branches become separate listings.
- **Translations:** use translation tables for each entity (`business_translations`, `article_translations`, `category_translations`) instead of one generic `translations` table. This keeps foreign keys and indexes intact.
- **Submissions:** replace `business_submissions` and `business_verifications` with `business_change_requests` (a proposed JSON diff, with status and reviewer) and `business_verifications` (the verification evidence and outcome).
- **Add:** `business_claims`, `refresh_tokens`, `calculator_coefficients` (versioned), `content_sources` / attribution fields, `partners`, `events`, `migration_records` (legacy ID → new ID, source, permission status), `settings`.
- Soft deletion (`deleted_at`) on businesses, users, content and media. Audit logs are never deleted.

## 7. Permission matrix (summary)

| Capability | Guest | User | Owner | Moderator | Admin | Super admin |
|---|---|---|---|---|---|---|
| Browse, search, map, calculators | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Favourites, saved calculator results | | ✓ | ✓ | ✓ | ✓ | ✓ |
| Report or suggest a change | ✓* | ✓ | ✓ | ✓ | ✓ | ✓ |
| Create or claim a business, edit own | | | ✓ | | ✓ | ✓ |
| Review submissions, claims, reports; verify | | | | ✓ | ✓ | ✓ |
| Manage taxonomy, locations, content, users | | | | | ✓ | ✓ |
| Manage roles, admins, settings, attribution; view audit log | | | | | | ✓ |

\* Guests submit with spam protection and an email address.

Under the hood, permissions are fine-grained (e.g. `business.update.own`, `business.verify`). Roles are groups of permissions, so the matrix can be changed later without code changes.

## 8. Intellectual property and migration requirements

- The original attribution is kept. Its footer text is configurable, with only super administrators able to change it.
- Every migrated record carries its `source`, `original_id`, `original_author`, `licence` / `permission_status` and `migrated_at`.
- Nothing is imported unless it is on the **approved** list in the [IP and Content Migration Checklist](../copyright/ip-and-content-migration-checklist.md).
- Softr/Airtable configuration and the old site's code or assets are **not** copied. Only data and content transferred under the acquisition agreement are migrated.
- New software is kept separate from the original business IP: a separate repository licence, and an `ATTRIBUTION.md` listing the inherited assets.

## 9. Success criteria for launch

1. All approved legacy listings are migrated, validated and published, with attribution.
2. Business profiles and category pages are indexed (Search Console coverage).
3. The registration → review → publish → verify flow works end to end on the web and mobile.
4. EN and KM versions exist for all fixed interface text. At launch, at least 80% of listings have a KM name.
5. The security checklist passes (OWASP ASVS L1) and a backup restore has been tested.

## 10. Assumptions

- The acquisition gives us the rights to the domain, the business listings data and the owner-created content. Third-party content needs its own clearance.
- Hosting is OVHcloud (Singapore region) or AWS ap-southeast-1, behind Cloudflare. **To be chosen in Phase 2.**
- Initial scale is under 5,000 listings and 50k monthly visitors. The design should handle 10 times that.

## 10a. Decisions (2026-12-11)

| # | Decision |
|---|---|
| D1 | Extra categories **approved**: Sustainable Accommodation, Water Refill Stations, plus the Events content type |
| D2 | No access to Airtable or Softr yet. Build with **clearly labelled demo data**; the legacy importer comes in Phase 7 once access is granted |
| D3 | The original owner's logo and copyright **stay** in the footer. The footer holds a managed **list of attribution logos** (owner first and locked; more can be added later by super admins) |
| D4 | Hosting: **AWS** (ECS Fargate, RDS PostgreSQL + PostGIS, ElastiCache Redis, S3 + CloudFront, Cloudflare DNS/WAF in front) |

## 11. Open questions for the owner

1. **Data access:** can we get read access to, or a CSV export of, the Airtable base (all tables) and the Softr admin? This is needed to finish the field mapping and the listing counts.
2. **Rights transferred:** which of these are covered by the agreement: domain, brand name "Eco-Business Cambodia", logo, listings data, articles, photos, Google My Maps data, social accounts?
3. **Attribution wording:** what exact copyright/attribution text must appear (e.g. "© Only One Planet" or "Eco-business")?
4. **Partners:** who are the partners and sponsors in the logo blocks (SHE Investments and others)? Are they still partners, and do we have permission to use their logos?
5. **Taxonomy:** approve the extra categories (Sustainable Accommodation, Water Refill Stations) and the Events content type?
6. **Calculators:** what formulas and sources do the current calculators use? Are they owner-created or third-party?
7. **Hosting choice:** OVHcloud or AWS? Is there an existing Cloudflare account?
8. **Owner projects** (Glass Recycling, Monthly Meet Ups, Products): should these appear on the new platform?
9. **Branding:** keep the current colours and name, or create a new identity?
10. **Moderation staffing:** who moderates, and what is the target time to review submissions?
