#!/usr/bin/env bash
# Exports the local development database (docker compose "postgres" service) for transfer to AWS.
# Sign-in sessions, password-reset links and phone push tokens are left out: they belong to this machine.
#
# Usage (from the repository root):  bash infrastructure/scripts/export-local-data.sh [output-file]
# Default output: infrastructure/transfer/eco-business-<timestamp>.dump (git-ignored)
set -euo pipefail
cd "$(dirname "$0")/../.."

OUT=${1:-infrastructure/transfer/eco-business-$(date +%Y%m%d-%H%M%S).dump}
mkdir -p "$(dirname "$OUT")"
CONTAINER=$(docker compose ps -q postgres)
[ -n "$CONTAINER" ] || { echo "The local postgres container is not running (docker compose up -d postgres)." >&2; exit 1; }

docker exec "$CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-privileges \
  --exclude-table-data=refresh_tokens --exclude-table-data=password_reset_tokens --exclude-table-data=push_tokens \
  -f /tmp/export.dump'
docker cp "$CONTAINER:/tmp/export.dump" "$OUT"
docker exec "$CONTAINER" rm -f /tmp/export.dump

echo "Exported $(du -h "$OUT" | cut -f1) to $OUT"
docker exec -i "$CONTAINER" sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At' <<'SQL'
SELECT 'businesses  ' || count(*) FROM businesses;
SELECT 'articles    ' || count(*) FROM articles;
SELECT 'media files ' || count(*) FROM media_files;
SELECT 'users       ' || string_agg(email || ' (' || status || ')', ', ') FROM users;
SQL
