# Deploying on one Ubuntu server

Everything runs on one machine with Docker Compose: PostgreSQL/PostGIS, Redis, the API, the worker, the website, and **Caddy** in front. Caddy is the only service reachable from the internet (ports 80 and 443), and it gets and renews the HTTPS certificate from Let's Encrypt by itself. For the managed AWS setup instead, see [aws.md](aws.md).

Files: [docker-compose.prod.yml](../../docker-compose.prod.yml) (layered on `docker-compose.yml`) and [infrastructure/caddy/Caddyfile](../../infrastructure/caddy/Caddyfile).

## 1. Server

- Ubuntu 24.04, at least **2 vCPU / 4 GB RAM / 40 GB disk** (building the website needs the memory).
- Inbound ports: **22, 80, 443** only (cloud firewall or security group).

```bash
sudo apt update && sudo apt install -y git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker
docker compose version     # 2.24 or newer
```

## 2. DNS

Where the domain's DNS is managed (Namecheap: *Advanced DNS*; or Cloudflare: *DNS → Records*), add:

| Type | Host | Value |
|---|---|---|
| A | `@` | the server's public IP |
| A | `www` | the server's public IP |

On Cloudflare, set both to **DNS only (grey cloud)** so Let's Encrypt can reach the server. Remove any other `@`/`www` records (Namecheap's default *parking page* CNAME/URL redirect). Check with `nslookup quizkh.store`: it must show the server IP before step 5.

## 3. Code and settings

```bash
git clone https://github.com/radytrainer/eco-business-cambodia.git
cd eco-business-cambodia
cp .env.example .env
openssl rand -hex 24    # → POSTGRES_PASSWORD (and in DATABASE_URL)
openssl rand -hex 48    # → JWT_ACCESS_SECRET
nano .env
```

| Variable | Value |
|---|---|
| `POSTGRES_PASSWORD` | first random value |
| `DATABASE_URL` | `postgresql://eco:<same password>@postgres:5432/eco_business?schema=public` |
| `REDIS_URL` | `redis://redis:6379` |
| `NODE_ENV` | `production` |
| `JWT_ACCESS_SECRET` | second random value |
| `CORS_ORIGINS`, `PUBLIC_API_URL`, `PUBLIC_WEB_URL` | `https://quizkh.store` |
| `API_INTERNAL_URL` | `http://api:4000/api/v1` |
| `STORAGE_DRIVER` / `MAIL_DRIVER` | `local` / `console` |
| `ALLOW_INDEXING` | `false` for a test domain |
| `NEXT_PUBLIC_SHOW_DEMO_NOTICE` | `false` |
| `NEXT_PUBLIC_GA_ID`, `GA_PROPERTY_ID`, `GA_SERVICE_ACCOUNT_KEY_BASE64` | optional, for visitor numbers: see [Google Analytics](google-analytics.md) |
| `PUBLIC_SITE_ORIGIN` | `https://quizkh.store` |
| `SITE_DOMAIN` | `quizkh.store` |

`.env` stays on the server; never commit it. The database password only takes effect when the database volume is first created.

Shortcut used below:

```bash
echo "alias dc='docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile app'" >> ~/.bashrc && source ~/.bashrc
```

## 4. Data (before the API starts for the first time)

On the computer that has the local data (Git Bash, Docker running):

```bash
pnpm --filter @eco/api create-admin you@example.com "Your Name"
bash infrastructure/scripts/export-local-data.sh eco.dump
tar -czf uploads.tgz -C apps/api/uploads .
scp eco.dump uploads.tgz <user>@<server-ip>:~/
```

On the server:

```bash
dc up -d postgres redis
dc cp ~/eco.dump postgres:/tmp/eco.dump
dc exec postgres sh -c 'pg_restore -l /tmp/eco.dump | grep -vE " (tiger|topology|fuzzystrmatch|postgis_tiger_geocoder|postgis_topology) " > /tmp/list &&
  pg_restore -U eco -d eco_business --no-owner --no-privileges --exit-on-error --single-transaction -L /tmp/list /tmp/eco.dump'

dc exec -T postgres psql -U eco eco_business <<'SQL'
UPDATE media_files SET url = 'https://quizkh.store/uploads/' || "storageKey" WHERE url LIKE 'http://localhost:4000/uploads/%';
UPDATE article_translations SET body = replace(body, 'http://localhost:4000/uploads/', 'https://quizkh.store/uploads/') WHERE body LIKE '%localhost:4000/uploads/%';
UPDATE users SET status = 'SUSPENDED' WHERE email LIKE '%@demo.eco-business.local';
SELECT count(*) AS businesses FROM businesses;
SQL

docker run --rm -v eco-business_uploads:/u -v ~/:/in alpine sh -c "tar -xzf /in/uploads.tgz -C /u && chown -R 1000:1000 /u"
```

The `grep` leaves out PostGIS extras that the new database already has. The SQL points images at the site and suspends the demo accounts (their password is published in this repository). Expect `301` businesses.

## 5. Start

```bash
dc up -d --build      # first build: about 5–10 minutes
dc ps                 # everything running / healthy
dc logs caddy | grep -i certificate   # "certificate obtained successfully"
```

Check `https://quizkh.store`, `https://quizkh.store/api/v1/health`, and sign in at `/en/dashboard`.

## Updating

```bash
cd ~/eco-business-cambodia && git pull && dc up -d --build
```

Migrations run when the API starts.

## Backups

```bash
mkdir -p ~/backups && crontab -e
```

```
30 2 * * * cd ~/eco-business-cambodia && docker compose exec -T postgres pg_dump -U eco -Fc eco_business > ~/backups/eco-$(date +\%F).dump && find ~/backups -name '*.dump' -mtime +14 -delete
```

Copy `~/backups` and the `eco-business_uploads` volume off the server regularly.

## Troubleshooting

| Symptom | Cause |
|---|---|
| Caddy log: `challenge failed` / no certificate | DNS does not point at the server yet, or ports 80/443 are closed in the cloud firewall |
| Site loads but shows no data | `PUBLIC_SITE_ORIGIN` missing or wrong when the website was built: fix `.env`, then `dc up -d --build web` |
| `password authentication failed` in the api log | `.env` password changed after the database volume was created |
| Password-reset emails never arrive | `MAIL_DRIVER=console` writes them to the api log (`dc logs api`) |
