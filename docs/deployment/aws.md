# Deploying on AWS

This guide sets up a production deployment of Eco Business Cambodia on AWS (decision D4). The same Docker images also run locally with `docker compose --profile app up --build`.

## Target architecture

```mermaid
flowchart LR
  U[Users / mobile app] --> CF[Cloudflare DNS + WAF<br/>or CloudFront]
  CF --> ALB[Application Load Balancer<br/>HTTPS, ACM certificate]
  ALB -- "/api/*" --> API[ECS Fargate: api<br/>2+ tasks]
  ALB -- "/*" --> WEB[ECS Fargate: web<br/>2+ tasks]
  WEB -- API_INTERNAL_URL --> API
  API --> RDS[(RDS PostgreSQL 16<br/>+ PostGIS, Multi-AZ)]
  API --> EC[(ElastiCache Redis 7<br/>noeviction)]
  WK[ECS Fargate: worker] --> EC
  WK --> RDS
  WK --> SES[Amazon SES]
  WK --> EXPO[Expo push]
  API --> S3[(S3 media bucket)]
  S3 --> CDN[CloudFront<br/>media CDN]
  API --> SM[Secrets Manager]
```

| Component | Service | Recommended start size (ap-southeast-1, Singapore) |
|---|---|---|
| api | ECS Fargate | 0.5 vCPU / 1 GB × 2 tasks, autoscale on CPU 60% |
| web | ECS Fargate | 0.5 vCPU / 1 GB × 2 tasks |
| worker | ECS Fargate | 0.25 vCPU / 0.5 GB × 1 task |
| Database | RDS PostgreSQL 16 | db.t4g.small, Multi-AZ, 20 GB gp3, automated backups 7–14 days, PITR |
| Cache/queues | ElastiCache Redis 7 | cache.t4g.micro, `maxmemory-policy noeviction`, encryption in transit |
| Media | S3 + CloudFront | private bucket with Origin Access Control; versioning on |
| Email | SES | verified domain with DKIM; request production access |
| Images | ECR | two repositories: `eco-api` and `eco-web` |

## One-time setup

1. **Network.** Create a VPC with 2 public subnets (ALB) and 2 private subnets (ECS, RDS, ElastiCache), and a NAT gateway or VPC endpoints for ECR, S3, Secrets Manager and CloudWatch Logs.
2. **RDS.** Create PostgreSQL 16, then connect once and run `CREATE EXTENSION postgis; CREATE EXTENSION pg_trgm; CREATE EXTENSION citext;`. The first migration also creates them if the user has permission.
3. **ElastiCache.** Create Redis 7 with parameter group `maxmemory-policy=noeviction`. BullMQ requires it.
4. **S3.** Create a private bucket for media, plus a CloudFront distribution with OAC in front of it. `S3_PUBLIC_BASE_URL` = the CloudFront URL.
5. **Secrets Manager.** Store `DATABASE_URL`, `REDIS_URL` and `JWT_ACCESS_SECRET` (64+ random characters, e.g. `openssl rand -base64 48`). Inject them into the task definitions as `secrets`. Never bake them into images or commit them.
6. **IAM.**
   - Task role for api/worker: `s3:PutObject`/`DeleteObject` on the media bucket and `ses:SendEmail`.
   - Execution role: pull from ECR, read the secrets.
   - A GitHub OIDC deploy role (`token.actions.githubusercontent.com`), limited to the repository, with ECR push, `ecs:RegisterTaskDefinition`/`UpdateService`/`RunTask`/`Describe*`, and `iam:PassRole` for the two task roles.
7. **ECS.** Create one cluster and four task definitions:
   - `api`, using the `eco-api` image with its default command;
   - `worker`, using the `eco-api` image with command `node dist/worker.js`;
   - `web`, using the `eco-web` image;
   - `migrate`, the `api` definition, used by the deploy workflow as a one-off task.

   Create three services (api, worker, web) behind the ALB. Target group health checks: `/api/v1/health` (api) and `/robots.txt` (web).
8. **ALB.** HTTPS listener with an ACM certificate. Rules: path `/api/*` → api target group; default → web target group. Redirect HTTP to HTTPS.
9. **DNS.** Point the domain at the ALB through Cloudflare (proxied, Full (strict) TLS) or CloudFront.

### Environment variables

| Variable | api / worker | web | Notes |
|---|---|---|---|
| `NODE_ENV` | `production` | `production` | production disables demo seeding |
| `DATABASE_URL` | secret | – | RDS URL, include `?sslmode=require` |
| `REDIS_URL` | secret | – | `rediss://` when TLS is on |
| `JWT_ACCESS_SECRET` | secret | – | rotating it signs out every session |
| `CORS_ORIGINS` | `https://your-domain` | – | add the Expo dev origins only on staging |
| `PUBLIC_API_URL` | `https://your-domain` | – | used to build media URLs for the local driver |
| `STORAGE_DRIVER` / `S3_BUCKET` / `S3_REGION` / `S3_PUBLIC_BASE_URL` | `s3` … | – | |
| `MAIL_DRIVER` / `MAIL_FROM` | `ses` / verified sender | – | |
| `API_INTERNAL_URL` | – | `http://<internal api host>/api/v1` | server-side rendering calls the API inside the VPC |
| `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_SITE_URL` | – | **build args** | public values only; they are inlined into the browser bundle |
| `NEXT_PUBLIC_SHOW_DEMO_NOTICE` | – | build arg | `false` once real data is imported |
| `ALLOW_INDEXING` | – | `false` on staging | |

## Deploying

Run the **Deploy** workflow (`.github/workflows/deploy.yml`) from the GitHub Actions tab and choose `staging` or `production`. It:

1. builds and pushes both images, tagged with the commit SHA;
2. runs `prisma migrate deploy` as a one-off ECS task (`RUN_MIGRATIONS=true`) and stops if the migration fails;
3. registers new task-definition revisions and rolls out api, worker and web, waiting for each to become stable.

Set these in the GitHub environment:

- **Variables:** `AWS_REGION`, `ECR_API_REPOSITORY`, `ECR_WEB_REPOSITORY`, `ECS_CLUSTER`, `ECS_SERVICE_PREFIX`, `ECS_MIGRATE_TASK_FAMILY`, `ECS_NETWORK_CONFIG` (e.g. `awsvpcConfiguration={subnets=[subnet-a,subnet-b],securityGroups=[sg-x],assignPublicIp=DISABLED}`), `PUBLIC_SITE_ORIGIN`, `SHOW_DEMO_NOTICE`.
- **Secret:** `AWS_DEPLOY_ROLE_ARN`.

Protect the `production` environment with required reviewers.

**Rollback:** in ECS, update the service to the previous task-definition revision. Migrations only ever add (expand/contract), so the previous image keeps working against the new schema.

## Data

- **Do not run the demo seed in production.** The seed skips demo data when `NODE_ENV=production`. Reference data (provinces, categories, calculators, settings, the locked owner-attribution row) is still created. Run it once as a one-off ECS task using the `migrate` task definition with the command override `["npx","prisma","db","seed"]`.
- Import the real listings from the owner's Airtable export with the migration script (planned, see the IP and content checklist). Every imported row keeps `source = MIGRATION` and a `migration_records` entry.
- Backups: RDS automated snapshots plus PITR. Add an S3 bucket lifecycle and versioning policy for media. Test a restore every quarter.

## Monitoring

- Container logs go to CloudWatch Logs. The API writes structured JSON (pino) with a request ID; tokens and passwords are not logged.
- CloudWatch alarms: ALB 5xx rate, target response time p95, RDS CPU/free storage/connections, ElastiCache memory, ECS task restarts.
- Uptime check on `/api/v1/health`, which reports DB and Redis status.

## Cost estimate (rough, before free tier, USD/month)

Fargate (5 small tasks) about 60, RDS Multi-AZ t4g.small about 60, ElastiCache t4g.micro about 15, ALB about 20, NAT gateway about 35 (or use VPC endpoints), S3/CloudFront/SES a few dollars. **Total about 190.** A single-AZ staging environment costs about 70.
