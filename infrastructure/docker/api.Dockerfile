# syntax=docker/dockerfile:1.7
# API + worker image (same image, different command). Debian slim: prebuilt binaries for argon2, sharp and Prisma engines.
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/* \
 && corepack enable
WORKDIR /app

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json turbo.json ./
COPY packages ./packages
COPY apps/api ./apps/api
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --filter "@eco/api..." 
# Node picks a small default heap on small servers; compiling needs more (needs RAM or swap to back it).
ARG BUILD_MEMORY_MB=2048
ENV NODE_OPTIONS=--max-old-space-size=${BUILD_MEMORY_MB}
RUN pnpm --filter "@eco/api^..." build && pnpm --filter @eco/api exec prisma generate && pnpm --filter @eco/api exec nest build

FROM base AS runtime
ENV NODE_ENV=production PORT=4000
COPY --from=build --chown=node:node /app /app
COPY --chown=node:node infrastructure/docker/api-entrypoint.sh /usr/local/bin/api-entrypoint
RUN chmod +x /usr/local/bin/api-entrypoint && mkdir -p /app/apps/api/uploads && chown node:node /app/apps/api/uploads
USER node
WORKDIR /app/apps/api
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["api-entrypoint"]
CMD ["node", "dist/main.js"]
