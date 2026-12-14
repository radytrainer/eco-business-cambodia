# Legacy data import (Phase 7)

The importer moves authorised business records from the old system (a CSV file, or an Airtable "Download CSV" export) into the new database. It keeps attribution and ownership details for every record.

Code: `apps/api/src/cli/import-legacy.ts` (CLI) and `apps/api/src/migration/legacy-import.ts` (mapping and validation rules, with unit tests).

## Before you import

1. Work through the [IP and content migration checklist](../copyright/ip-and-content-migration-checklist.md). Each record needs a documented right to use it.
2. Add a `Permission` column to the export (or pass `--permission` for the whole file). Only `OWNED`, `TRANSFERRED` or `LICENSED` rows are imported. `PERMISSION_NEEDED` and `UNKNOWN` rows are refused and listed in the report.
3. Record the agreement in a `Licence` column (or `--license`), for example "Data transfer agreement 2026-03".
4. Photos and logos are **not** imported. Third-party images need their own clearance, and owners or admins can upload them afterwards.

## Running it

```bash
# 1. Dry run: validates every row and prints a report. Nothing is written.
pnpm --filter @eco/api import:legacy --file export.csv --actor admin@example.org \
  --source-system legacy-airtable --report import-report.json

# 2. Fix the rejected rows in the export (or accept that they are skipped), then commit.
pnpm --filter @eco/api import:legacy --file export.csv --actor admin@example.org \
  --source-system legacy-airtable --commit
```

In AWS, run the compiled script as a one-off ECS task with the API image: `node dist/cli/import-legacy.js …`.

| Option | Meaning |
|---|---|
| `--file` | CSV export (required) |
| `--actor` | Email of an active ADMIN or SUPER_ADMIN, recorded as the person who migrated the data (required) |
| `--mapping` | JSON file mapping target fields to your column headers (see `apps/api/prisma/legacy-sample/mapping.example.json`) |
| `--source-system`, `--source-table` | Where the data came from. Together with the record id they make each import idempotent |
| `--permission`, `--license` | Defaults for rows that don't carry their own |
| `--attribution` | Text shown on each business page. The default is "Originally listed by <Submitted By>" when that column is filled |
| `--status` | `SUBMITTED` (default: moderators review each record) or `PUBLISHED` |
| `--demo` | Mark the records as demo data (only for the fictional sample) |
| `--commit` | Write to the database. Without it the run is a dry run |

## What gets validated

- **Required:** record id, English name, category, province, and latitude/longitude inside Cambodia.
- **Category and province** match by slug, English name or Khmer name, ignoring case. An unknown value rejects the row.
- **Optional fields** are checked: email format, website URL (`https://` is added if missing), and length limits.
- **Duplicate record ids** within the file are rejected.
- **Warnings, which still import the row:** an unknown district or extra category, or opening hours that can't be parsed. Hours are understood in the form `Mon-Fri 08:00-17:00; Sat 08:00-12:00; Sun closed`.

## What gets written for each imported row

- A business with English (and Khmer, if present) translations, categories and opening hours, plus provenance fields: `sourceSystem`, `sourceId` and `attributionText`.
- A `migration_records` row with the permission status, licence, original author and the admin who ran the import.
- An append-only audit log entry, `migration.import`.

Running the same file again skips records that are already in `migration_records`. Category counts on the public site are cached for up to 5 minutes.

## Try it with the sample

`apps/api/prisma/legacy-sample/businesses.csv` holds fictional rows, some of them deliberately invalid. See the README in that folder.
