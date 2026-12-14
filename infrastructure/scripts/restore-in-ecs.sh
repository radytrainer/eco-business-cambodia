#!/usr/bin/env bash
# Runs INSIDE AWS as the one-off "restore" ECS task (postgres:16 image), started by transfer-to-aws.sh.
# Loads the exported local database into RDS, then points media URLs at the CDN.
#
# Environment: DATABASE_URL (from Secrets Manager), MEDIA_BASE_URL (CloudFront, set by Terraform),
#              DUMP_URL (short-lived presigned S3 link, passed by transfer-to-aws.sh),
#              FORCE_RESTORE=yes-replace-everything to overwrite a database that already has tables,
#              SUSPEND_DEMO_USERS=true|false (default true).
set -euo pipefail
: "${DATABASE_URL:?}" "${MEDIA_BASE_URL:?}" "${DUMP_URL:?}"

echo "== Installing curl"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq && apt-get install -y -qq --no-install-recommends curl ca-certificates > /dev/null

echo "== Downloading the dump"
curl -fsS --retry 3 -o /tmp/data.dump "$DUMP_URL"
pg_restore -l /tmp/data.dump > /tmp/full.list

tables=$(psql "$DATABASE_URL" -Atc "select count(*) from pg_tables where schemaname = 'public' and tablename <> 'spatial_ref_sys'")
if [ "$tables" != "0" ]; then
  if [ "${FORCE_RESTORE:-}" != "yes-replace-everything" ]; then
    echo "The database already has $tables tables. Refusing to overwrite it (set FORCE_RESTORE=yes-replace-everything)." >&2
    exit 2
  fi
  echo "== FORCE_RESTORE: dropping the existing public schema"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c 'drop schema public cascade; create schema public;'
fi

# The local PostGIS image ships extensions the app does not use (topology, tiger geocoder, fuzzystrmatch).
# Leave them, their schemas and their config rows out.
grep -vE ' (tiger|topology|fuzzystrmatch|postgis_tiger_geocoder|postgis_topology) ' /tmp/full.list > /tmp/restore.list

echo "== Restoring (one transaction: all or nothing)"
pg_restore --no-owner --no-privileges --exit-on-error --single-transaction -L /tmp/restore.list -d "$DATABASE_URL" /tmp/data.dump

echo "== Pointing media at the CDN and tidying accounts"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v media="${MEDIA_BASE_URL%/}" -v suspend="${SUSPEND_DEMO_USERS:-true}" <<'SQL'
BEGIN;
UPDATE media_files SET url = :'media' || '/' || "storageKey" WHERE url LIKE 'http://localhost:4000/uploads/%';
UPDATE article_translations SET body = replace(body, 'http://localhost:4000/uploads/', :'media' || '/')
  WHERE body LIKE '%http://localhost:4000/uploads/%';
-- Demo sign-ins have a password published in the repository: never leave them usable on a public site.
UPDATE users SET status = 'SUSPENDED' WHERE :'suspend' = 'true' AND email LIKE '%@demo.eco-business.local';
DELETE FROM refresh_tokens; DELETE FROM password_reset_tokens; DELETE FROM push_tokens;
COMMIT;
SQL

echo "== Result"
psql "$DATABASE_URL" -At <<'SQL'
SELECT 'businesses      ' || count(*) FROM businesses;
SELECT 'articles        ' || count(*) FROM articles;
SELECT 'media files     ' || count(*) FROM media_files;
SELECT 'districts       ' || count(*) FROM districts;
SELECT 'migrations      ' || count(*) FROM _prisma_migrations;
SELECT 'localhost links ' || (SELECT count(*) FROM media_files WHERE url LIKE '%localhost%')
                           + (SELECT count(*) FROM article_translations WHERE body LIKE '%localhost:4000%');
SELECT 'active users    ' || coalesce(string_agg(email, ', '), '(none: create one with pnpm create-admin before exporting)') FROM users WHERE status = 'ACTIVE';
SQL
echo "== Restore finished"
