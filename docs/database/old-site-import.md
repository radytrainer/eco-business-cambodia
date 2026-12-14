# Importing the old eco-business-cambodia.com site

The old site is built with Softr on top of Airtable. Its public pages load their data from Softr's own endpoints, so the import works in two steps:

1. **Snapshot**: save everything the public site shows (lists, business detail records, images, the Google My Maps layer) into `data/legacy-snapshot/`.
2. **Import**: load the snapshot into the new database with `import:old-site`. The importer is idempotent: each record is keyed by its Airtable record id, so you can re-run it after a new snapshot and only new records are added.

**Rights.** The project lead confirmed on 2026-12-12 that the owner gave permission to migrate the content (see the [IP checklist](../copyright/ip-and-content-migration-checklist.md), item A7). Every imported record and image is stored with `permissionStatus = LICENSED` and that licence note, and every business shows "Originally listed on Eco-Business Cambodia". Ask the owner for the written agreement and attach it to the checklist.

## 1. Make a snapshot

Run these from the repo root. They need the web app's Playwright install.

```bash
node scripts/legacy-harvest/crawl.cjs eco-businesses-f-b eco-businesses-accom eco-businesses articles videos infographics recyclers eco-organisations diy repair-shops eco-events
node scripts/legacy-harvest/harvest.cjs       # every list, all pages
node scripts/legacy-harvest/harvest2.cjs      # videos + full business detail records
node scripts/legacy-harvest/media.cjs         # downloads all images (do this right away: image links expire after a few hours)
curl -L -o data/legacy-snapshot/raw/map.kml "https://www.google.com/maps/d/kml?mid=1alEzU40EP2g2m2m5sXku5ANcCVGkxg0Y&forcekml=1"
node scripts/legacy-harvest/resolve-links.cjs # Google Maps short links → coordinates
```

The snapshot is git-ignored (about 300 MB with images). Internal Airtable fields are removed when the snapshot is saved: contact names, roles and emails, admin notes, form comments, invite status, next steps.

## 2. Import

```bash
pnpm --filter @eco/api import:old-site --actor admin@example.org                 # dry run: prints a report, writes nothing
pnpm --filter @eco/api import:old-site --actor admin@example.org --commit        # write
```

| Option | Meaning |
|---|---|
| `--actor` | Active ADMIN or SUPER_ADMIN, recorded as the person who migrated the data (required) |
| `--commit` | Write to the database (otherwise dry run) |
| `--only` | Comma list: `businesses,resources,articles,videos,infographics,diy,organisations` |
| `--permission`, `--license` | Defaults `LICENSED` and the 2026-12-12 permission note |
| `--no-images` | Skip images |
| `--dir` | Snapshot folder (default `data/legacy-snapshot`) |
| `--report` | Write the report as JSON |

## What goes where

| Old site | New site |
|---|---|
| Eco-Biz Directory: Food & drink, Accommodation, Eco-businesses | Businesses in *Sustainable Restaurants and Cafes*, *Sustainable Accommodation*, and an eco-business category picked from the type and pitch. A *Water refill station* eco-action also adds *Water Refill Stations* |
| Eco-actions (English and Khmer) | Eco-actions. Wording that matches an existing one is reused (e.g. "We Recycle our Glass" → *We recycle glass*); the rest are added with their Khmer names. Amenities (pool, spa…) are not eco-actions and are skipped |
| Recyclers, Repair shops | Businesses in *Recyclers* / *Recycling Collection Points* / *Repair Shops* |
| Battery drop-off points (Google map only) | Businesses in *Recycling Collection Points* |
| Articles & publications | Learn → Articles (title, synopsis, link to the source, cover image). The 55 old topics are folded into 7 categories |
| Videos | Learn → Videos (new type `VIDEO`, embedded from YouTube/Vimeo/Facebook) |
| Infographics | Learn → Infographics (new type `INFOGRAPHIC`; PDFs become downloads) |
| DIY eco-projects | Learn → DIY & guides |
| Eco-organisations | Learn → Eco-organisations |
| Logos, cover photos | Media files (WebP, max 1600 px) with source, licence and permission |

**Locations.** The importer takes the pin from the old Google map (matched by Facebook page, then by name), then the listing's Google Maps link. A listing with neither gets the province centre and status **SUBMITTED**, so it waits in moderation until someone sets the exact pin. The migration record says "Location approximate".

**Duplicates.** A place listed in two old tables (an eco-business that is also a recycler) becomes one listing with both categories.

## Result of the first import (2026-12-12)

- 298 businesses (26 duplicates merged); 57 need their pin set before publishing
- 64 new eco-actions (26 matched existing ones)
- 494 articles, 107 videos, 100 infographics, 17 DIY guides, 52 eco-organisations
- 1,191 images

To undo the import in a development database, delete the businesses and articles whose migration records have `sourceSystem = 'eco-business-cambodia.com'`.

## Eco-action clean-up (2026-12-12)

`src/cli/merge-eco-actions.ts` (dry run by default, `--commit` to apply) merged duplicates from the old site and fixed wording:

| Merged | Into |
|---|---|
| Electric delivery vehicles | We use electric vehicles |
| We offer reusable delivery containers | We provide reusable delivery containers |
| Cans/cardboard given to Edjai, Cans/cardboard sold to Edjai | Cans and cardboard sent for recycling |

Merged items are hidden (not deleted), business links were moved without duplicates, and every change is in the audit log (`eco_action.merge`, `eco_action.rename`) with the business ids, so it can be reversed. The importer maps these names to the kept items. Pairs that look alike but mean different things were kept, e.g. "No straws" vs "No plastic straws" and "We discourage" vs "We do not allow single-use plastics".

### Plastic group split (2026-12-12)

The 39-item "Plastic reduction" group was split (migration `20261213170000_eco_action_plastic_split`, items moved by `merge-eco-actions.ts`, logged as `eco_action.regroup`):

| Group | Key | What goes there |
|---|---|---|
| Plastic-free policy | PLASTIC | general rules: discourage / do not allow single-use plastic, reusables for staff, no plastic water bottles |
| Take-away & delivery | TAKEAWAY | containers, bags, wraps, cutlery, reusable delivery containers, bring-your-own discounts |
| Straws & dining | DINING | straws, plates, utensils, sachets at the table, water provided on tours |
| Rooms & amenities | ROOMS | refillable toiletries, room service, bin liners, amenities on request, laundry bags |
| Products & packaging | PRODUCTS | products that replace plastic, less packaging, recycled materials, eco certifications |

The importer and the seed use the same groups.


## Repair of merged listings (2026-12-14)

The first import matched listings to each other by a simplified name: text in brackets and Khmer letters were removed. Some different branches therefore merged into one (six PTT battery points became the C7 Hanoi station; the three Tela stations became one listing called "Business"), and some battery points were created as separate listings next to the real business. The migration check reported 26 *PROVENANCE_MISMATCH* errors and 2 *ENTITY_MISSING* errors.

- The importer now matches on the full name (brackets and Khmer kept, Unicode normalised) **and** the province, so the same name in two provinces stays two listings (`nameKey`, `findTwin` in `import-old-site.ts`, with a regression test).
- `apps/api/src/cli/repair-merged-listings.ts` fixes a database that was imported before this change. It only reads the database (no network), shows what it would do, and changes nothing without `--commit`. A second run finds nothing to do.
  - recreates the 6 PTT branches at their old-site pins and links their old records to them;
  - gives the Tela and other battery listings their station names and their own records;
  - creates *Friends n' Stuff Siem Reap* (kept Submitted, location approximate);
  - merges a battery point within 100 m of a listing with the same name into that listing (categories added, the duplicate archived);
  - removes 2 left-over demo migration records;
  - writes every change to the audit log.
- The migration check now accepts records whose note starts with "Merged into", because those records point to the listing they were merged into on purpose.

Run it locally with `pnpm --filter @eco/api repair:merged-listings [--commit]`; on the server with `docker compose exec api node dist/cli/repair-merged-listings.js [--commit]`. Take a database backup first.

**Result locally:** 17 changes; migration check 1,093 records, **0 errors, 0 warnings**. 58 listings still have an approximate location and wait for an administrator to set the pin (admin guide, "Listings that need a map pin").
