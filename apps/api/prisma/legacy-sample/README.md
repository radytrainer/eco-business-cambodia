# Legacy import sample

`businesses.csv` contains **fictional** records only (every name ends in "(DEMO)"). Use it to try the
importer; never import it into production. Rows 4–9 are deliberately invalid or questionable, to show
the validation report: coordinates outside Cambodia, uncleared rights, an unknown category, a row that
imports with warnings (unknown district, extra category and hours), a bad email and a duplicate record id.

```bash
# dry run (validates, writes nothing)
pnpm --filter @eco/api import:legacy --file prisma/legacy-sample/businesses.csv --actor superadmin@demo.eco-business.local

# import the valid rows into the moderation queue
pnpm --filter @eco/api import:legacy --file prisma/legacy-sample/businesses.csv --actor superadmin@demo.eco-business.local --source-system sample --demo --commit
```

To use your own export, copy `mapping.example.json`, change the right-hand side to your column
headers and pass `--mapping your-mapping.json`. See docs/database/legacy-import.md.
