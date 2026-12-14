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

## Provision with Terraform

The whole environment is code in [infrastructure/terraform](../../infrastructure/terraform): network, database, cache, media storage + CDN, container registry, ECS services, load balancer + HTTPS certificate, secrets, IAM (including the GitHub deploy role), backups, alarms and SES. One state per environment; settings in `environments/<env>.tfvars`.

| File | What it creates |
|---|---|
| `network.tf` | VPC, 2 public + 2 private subnets, NAT gateway(s), S3 endpoint, security groups (internet → ALB → containers → database/cache) |
| `data.tf` | RDS PostgreSQL 16 (encrypted, forced TLS, automated backups + point-in-time recovery), ElastiCache Redis 7 (`noeviction`, TLS, auth token), AWS Backup plan (daily 35 days, monthly 3–12 months) |
| `storage.tf` | Private, versioned media bucket behind CloudFront (OAC); ECR repositories `-api` and `-web` |
| `security.tf` | Generated secrets in Secrets Manager (`DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`), ECS execution and task roles, GitHub OIDC deploy role |
| `alb.tf` | ACM certificate (DNS validation), ALB with HTTP→HTTPS redirect, `/api/*` and `/uploads/*` → api, everything else → web |
| `ecs.tf` | Cluster (Container Insights), task definitions api / worker / web / migrate, services with automatic rollback, CPU autoscaling, private DNS `api.<env>.internal` for server-side rendering |
| `monitoring.tf` | Alarms by email (5xx, unhealthy containers, p95 latency, database CPU/storage/connections, Redis memory, worker not running), SES domain identity |

### First time (per AWS account)

1. Install Terraform ≥ 1.6 and the AWS CLI, and sign in with an administrator profile (`aws configure sso`).
2. Create the state bucket and lock table once (names must match `environments/*.backend.hcl`):
   ```bash
   aws s3api create-bucket --bucket <state-bucket> --region ap-southeast-1 --create-bucket-configuration LocationConstraint=ap-southeast-1
   aws s3api put-bucket-versioning --bucket <state-bucket> --versioning-configuration Status=Enabled
   aws dynamodb create-table --table-name <lock-table> --attribute-definitions AttributeName=LockID,AttributeType=S \
     --key-schema AttributeName=LockID,KeyType=HASH --billing-mode PAY_PER_REQUEST --region ap-southeast-1
   ```
3. Fill in the `TODO` values in `environments/staging.tfvars` and `environments/staging.backend.hcl` (domain, mail domain, alarm email, GitHub repository).

### Create an environment (staging first)

```bash
cd infrastructure/terraform
terraform init -backend-config=environments/staging.backend.hcl
terraform apply -var-file=environments/staging.tfvars -target=aws_acm_certificate.site   # 1. certificate only
terraform output certificate_validation_records                                         # 2. add the CNAME in Cloudflare (DNS only)
terraform apply -var-file=environments/staging.tfvars                                   # 3. everything else (waits for the certificate)
```

Then:

4. **DNS.** In Cloudflare, add the record from `terraform output site_dns_record` (CNAME to the load balancer, proxied) and set SSL/TLS to **Full (strict)**.
5. **Email.** Add the 3 DKIM records from `terraform output ses_dkim_records`, then request **SES production access** in the AWS console (until then SES only sends to verified addresses).
6. **Alarms.** Confirm the subscription email AWS sends to `alarm_email`.
7. **GitHub.** Create the GitHub environment `staging` and copy `terraform output github_environment` into its variables and secret.
8. **Data.** Copy the local data to AWS: see [Moving the local data to AWS](#moving-the-local-data-to-aws). Do this before the first deploy. (For an empty environment instead, deploy first and then run `terraform output seed_reference_data_command` once: provinces, districts, categories, calculators and settings, with no demo data.)
9. **Deploy.** Run the **Deploy** workflow (below). The services were created with a placeholder image tag and start once the first images are pushed. Its migration step finds the restored migration history and has nothing to do.

Production is the same with `production.tfvars` / `production.backend.hcl`. If it shares the AWS account with staging, keep `create_github_oidc_provider = false` there (the provider is account-wide). Protect the `production` GitHub environment with required reviewers.

### Environment variables (set by Terraform)

Terraform writes these into the task definitions; this table is for reference.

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

- **Do not run the demo seed in production.** The seed skips demo data when `NODE_ENV=production`; reference data is still created (step 9 above).
- Import the real listings with the old-site importer (see [old-site import](../database/old-site-import.md)). Every imported row keeps its source and a `migration_records` entry.

### Moving the local data to AWS

The local database already holds the imported old-site data (301 businesses, 770 articles, 1,194 images and 3 PDFs, the 210 official districts, partners and settings). It is moved as a whole, migration history included, so AWS starts from exactly what was reviewed locally.

**What is copied:** every table, plus `apps/api/uploads` to the media bucket. **What is not:** sign-in sessions, password-reset links and phone push tokens. **What changes on the way:** media links `http://localhost:4000/uploads/…` become CloudFront links (in `media_files.url` and in article bodies), and the demo accounts (`*@demo.eco-business.local`, whose password is published in this repository) are suspended.

1. **Create a real admin locally**, so it travels with the data (the password is typed at a hidden prompt and stored only as an argon2id hash):
   ```bash
   pnpm --filter @eco/api create-admin you@your-domain "Your Name"
   ```
2. **Transfer** (needs AWS CLI v2, Terraform and Docker, with credentials for the target account; run from the repository root after `terraform apply`):
   ```bash
   bash infrastructure/scripts/transfer-to-aws.sh staging
   ```
   It exports the local database (`infrastructure/scripts/export-local-data.sh`, into the git-ignored `infrastructure/transfer/`), uploads the media, puts the dump in the private transfer bucket (deleted after 3 days at most), and starts the one-off `restore` ECS task inside the VPC (RDS is never opened to the internet). That task (`infrastructure/scripts/restore-in-ecs.sh`) restores in a single transaction, so a failure leaves the database empty, and it prints the counts at the end. The full log is in CloudWatch, in the log group `/ecs/<name>/restore`.
3. **Check** the printed counts: 0 `localhost links`, and your admin as the only active user.

Safety: the restore refuses to run on a database that already has tables. To deliberately replace one (for example to refresh staging), stop the services and run with `FORCE_RESTORE=yes-replace-everything`. `KEEP_DEMO_USERS=true` keeps the demo sign-ins active, and is allowed on staging only.

After the transfer, changes made on AWS are the real data: do not transfer again over production. Further old-site corrections go through the importer or the admin screens.

## Backups and restore

| What | How | Kept |
|---|---|---|
| Database | RDS automated backups + point-in-time recovery (any second in the window) | 7 days staging, 14 days production |
| Database | AWS Backup: daily and monthly snapshots in vault `<env>` | daily 35 days; monthly 90 days staging, 365 days production |
| Media | S3 versioning: overwritten or deleted photos can be restored | 90 days |
| Production database deletion | deletion protection on + final snapshot | until removed by hand |

**Restore a database** (do it on staging every quarter): RDS → *Automated backups* → *Restore to point in time* (or AWS Backup → recovery point → *Restore*) into a **new** instance, check it, then point `DATABASE_URL` in the `<env>/app` secret at it and redeploy. Never restore over the live instance.

## Monitoring

- Container logs go to CloudWatch Logs (`/ecs/<env>/api|web|worker|migrate`). The API writes structured JSON (pino) with a request ID; tokens and passwords are not logged.
- CloudWatch alarms (by email, `monitoring.tf`): load balancer 5xx, container 5xx, unhealthy api/web containers, p95 response time > 2 s, database CPU / free storage / connections, Redis memory (it never evicts, so a full Redis breaks queues), worker not running. Each alarm also emails when it recovers.
- `/api/v1/health` reports database and Redis status; the load balancer uses it. An external uptime check (any provider) on `https://<domain>/api/v1/health` is recommended in addition.
- Container Insights shows CPU and memory per service.

## Cost estimate (rough, before free tier, USD/month)

Fargate (5 small tasks) about 60, RDS Multi-AZ t4g.small about 60, ElastiCache t4g.micro about 15, ALB about 20, NAT gateway about 35 (or use VPC endpoints), S3/CloudFront/SES a few dollars. **Total about 190.** A single-AZ staging environment costs about 70.
