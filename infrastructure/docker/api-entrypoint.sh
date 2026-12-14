#!/bin/sh
set -e
# Run migrations only when explicitly asked (e.g. a one-off ECS task or the first compose start).
if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
  echo "Applying database migrations…"
  ./node_modules/.bin/prisma migrate deploy
fi
exec "$@"
