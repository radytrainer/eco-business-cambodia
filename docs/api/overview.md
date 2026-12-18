# API overview (`/api/v1`)

Interactive OpenAPI docs are at **`/api/docs`** when the API is running. They are generated from the same Zod schemas that validate requests.

## Conventions

| Topic | Rule |
|---|---|
| Base path | `/api/v1`. Breaking changes go to `/api/v2`. |
| Success | `{ "success": true, "data": …, "meta"?: { page, pageSize, total, totalPages } }` |
| Error | `{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details"?: [...] } }` |
| Pagination | `?page=1&pageSize=20` (max 100) |
| Language | `?locale=en\|km` on read endpoints. Khmer falls back to English. |
| Auth | `Authorization: Bearer <access JWT>` (15 min). The refresh token is an httpOnly cookie for web, or the response body when the client sends `X-Client: mobile`. |
| Rate limits | Global 120 requests/min per IP. Stricter limits on login, register, reports, claims, contact and uploads. Counters live in Redis. |
| Validation | Zod. Unknown fields are stripped. Latitude and longitude are limited to Cambodia's bounds. |

## Endpoints

### Public
| Method | Path | Notes |
|---|---|---|
| GET | `/health` | DB and Redis status |
| GET | `/settings/public` | site name, copyright, attribution logos, partners |
| GET | `/eco-actions` | active eco-actions, ordered by group (`ENERGY`, `WATER`, `PLASTIC`, `WASTE`, `COMMUNITY`) then `sortOrder`. Business detail includes `ecoActions`; `/businesses?ecoActions=a,b` returns listings that have **all** the given slugs. Owners set them via `ecoActionIds` on create/update. |
| GET | `/businesses?group=food-drink` | `group` is one of `food-drink`, `accommodation`, `eco-businesses` (unknown values are ignored). It matches the primary category **or** any extra category in that group. Categories carry `group` (`FOOD_DRINK`, `ACCOMMODATION`, `ECO_BUSINESS`). |
| GET | `/stats/public` | listing, verified, category and province counts |
| GET | `/categories`, `/provinces`, `/locations`, `/districts?province=<slug or id>`, `/provinces/:slug/districts`, `/services`, `/materials` | taxonomy (cached for 1 hour) |
| GET | `/businesses` | search: `q, category, province, district, services, materials, verified, featured, lat, lng, radiusKm, sort, page, pageSize, locale` |
| GET | `/businesses/map` | markers inside a `bbox=minLng,minLat,maxLng,maxLat` (with category filters) |
| GET | `/recyclers`, `/repair-shops` | category shortcuts |
| GET | `/businesses/:slug` | detail |
| POST | `/businesses/:id/track` | `{kind: view\|contact}`, deduplicated per IP per hour |
| POST | `/businesses/:id/reports`, or `/reports` with `businessId` in the body | guest or user report |
| GET | `/articles`, `/articles/:slug`, `/article-categories`, `/events` | CMS |
| GET | `/calculators`, `/calculators/:slug` | calculators with the active coefficient version |
| POST | `/calculators/:slug/compute` | `{inputs, save?}`; a saved result returns a share token |
| GET | `/calculators/results/:token` | a shared result |
| POST | `/contact` | contact form (honeypot field plus rate limit) |
| POST | `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | auth |
| POST | `/auth/forgot-password` (always 204), `/auth/reset-password` (single-use token, 60 min; signs out every session) | password reset |

### Signed-in users
| Method | Path | Permission |
|---|---|---|
| GET | `/auth/me`; POST `/auth/change-password` | any user |
| PATCH/DELETE | `/users/me` | any user (delete anonymises the personal data) |
| GET/PUT/DELETE | `/favorites`, `/favorites/ids`, `/favorites/:businessId` | `favorite.manage` |
| GET | `/notifications`; POST `/notifications/:id/read`, `/notifications/read-all`, `/notifications/push-tokens` | any user |
| POST | `/media` | `media.upload`: images only, 5 MB, re-encoded to WebP, EXIF removed |
| POST | `/businesses` | `business.create` (grants the BUSINESS_OWNER role) |
| GET | `/me/businesses`, `/me/businesses/:id` | owner, or a moderator |
| PATCH | `/businesses/:id` | owner (published listings → change request) or `business.update.any` |
| POST | `/businesses/:id/submit` | owner |
| GET | `/businesses/:id/stats` | owner: daily views and contact clicks |
| POST | `/businesses/:id/claims` | any user |

### Admin (`/admin/*`)
| Area | Endpoints | Permission |
|---|---|---|
| Overview | GET `/admin/overview` | `business.review` |
| Visitors (Google Analytics) | GET `/admin/visitors` | `analytics.read` |
| Eco-actions | GET/POST `/admin/eco-actions`; PATCH/DELETE `/admin/eco-actions/:id` | `taxonomy.manage` |
| Businesses | GET `/admin/businesses`; POST `:id/review`, `:id/verify`; PATCH `:id/feature`; DELETE `:id` | `business.review`, `business.verify`, `business.feature`, `business.delete.any` |
| Moderation | GET `/admin/change-requests`, `/admin/claims`, `/admin/reports`; POST `…/:id/decision`; PATCH `/admin/reports/:id` | `business.review`, `report.moderate` |
| Users & roles | GET `/admin/users`; PATCH `/admin/users/:id`; GET `/admin/roles`, `/admin/permissions`; PUT `/admin/roles/:key/permissions` | `user.read`, `user.manage`, `role.manage` |
| Taxonomy | CRUD `/admin/categories`, `/admin/services`, `/admin/materials`, `/admin/provinces`, `/admin/districts` | `taxonomy.manage` |
| Content | CRUD `/admin/articles`, `/admin/events`; GET/PATCH `/admin/contact-messages` | `content.manage` |
| Calculators | GET `/admin/calculators`; PATCH `:slug`; POST `:slug/coefficients` (new version) | `calculator.manage` |
| Attribution | CRUD `/admin/partners`; PUT `/admin/settings` | `partner.manage` (locked rows also need `attribution.manage`), `settings.manage` |
| Contact & social media | PUT `/admin/settings/contact` | `content.manage` |
| Media | GET/PATCH `/admin/media` | `media.manage` |
| Export | GET `/admin/export/:entity?format=csv\|xlsx` (`businesses`, `users`, `reports`) | `export.data` |

Every permission is checked on the server. The web and mobile apps only hide controls for convenience.

## Client SDK

`packages/api-client` is the typed client used by web and mobile. It handles the response envelope, typed `ApiError`s, a single shared token refresh on 401, and query-string building.
