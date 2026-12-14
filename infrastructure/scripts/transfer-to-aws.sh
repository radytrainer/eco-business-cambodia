#!/usr/bin/env bash
# Copies the local data to a freshly provisioned AWS environment: photos and PDFs to the media bucket,
# then the database into RDS through the one-off "restore" ECS task (RDS is private; this machine
# never connects to it directly).
#
# Run AFTER `terraform apply` and BEFORE the first Deploy workflow run. The restored database already
# contains the migration history, so the Deploy workflow's migrate step then has nothing to do.
#
# Usage (from the repository root, with AWS credentials for the target account):
#   bash infrastructure/scripts/transfer-to-aws.sh <staging|production> [dump-file]
# Without a dump file it runs export-local-data.sh first.
# Options (environment): KEEP_DEMO_USERS=true leaves the demo sign-ins active (staging only),
#                        FORCE_RESTORE=yes-replace-everything overwrites a database that already has data.
# Needs: aws CLI v2, terraform, docker (for the export).
set -euo pipefail
cd "$(dirname "$0")/../.."
ENV=${1:?Usage: transfer-to-aws.sh <staging|production> [dump-file]}
DUMP=${2:-}
TF=infrastructure/terraform
UPLOADS=apps/api/uploads

if [ "$ENV" = production ] && [ "${KEEP_DEMO_USERS:-}" = true ]; then
  echo "KEEP_DEMO_USERS is not allowed in production: the demo password is public." >&2; exit 1
fi

out() { terraform -chdir="$TF" output -raw "$1"; }
echo "== Reading Terraform outputs ($ENV)"
terraform -chdir="$TF" init -reconfigure -backend-config="environments/$ENV.backend.hcl" > /dev/null
REGION=$(out region)
CLUSTER=$(out ecs_cluster)
NETWORK=$(out ecs_network_config)
RESTORE_FAMILY=$(out restore_task_family)
MEDIA_BUCKET=$(out media_bucket)
TRANSFER_BUCKET=$(out transfer_bucket)
export AWS_REGION=$REGION

if [ -z "$DUMP" ]; then
  DUMP=infrastructure/transfer/eco-business-$ENV-$(date +%Y%m%d-%H%M%S).dump
  bash infrastructure/scripts/export-local-data.sh "$DUMP"
fi
[ -f "$DUMP" ] || { echo "No such dump: $DUMP" >&2; exit 1; }

# 1. Media first, so no restored record ever points at a missing file. Content types are set
#    explicitly (some aws CLI builds do not know .webp); objects never change, so they cache for a year.
echo "== Uploading media to s3://$MEDIA_BUCKET"
CACHE="public, max-age=31536000, immutable"
aws s3 sync "$UPLOADS" "s3://$MEDIA_BUCKET/" --only-show-errors --exclude "*" --include "*.webp" --content-type image/webp --cache-control "$CACHE"
aws s3 sync "$UPLOADS" "s3://$MEDIA_BUCKET/" --only-show-errors --exclude "*" --include "*.pdf" --content-type application/pdf --cache-control "$CACHE"
aws s3 sync "$UPLOADS" "s3://$MEDIA_BUCKET/" --only-show-errors --exclude "*.webp" --exclude "*.pdf" --exclude ".*" --cache-control "$CACHE"
LOCAL_COUNT=$(find "$UPLOADS" -type f ! -name ".*" | wc -l | tr -d ' ')
REMOTE_COUNT=$(aws s3 ls "s3://$MEDIA_BUCKET/" --recursive | wc -l | tr -d ' ')
echo "   local files: $LOCAL_COUNT, objects in bucket: $REMOTE_COUNT"

# 2. Dump to the private transfer bucket (deleted automatically after 3 days, and by this script on success).
KEY="restore/$(basename "$DUMP")"
echo "== Uploading the database dump"
aws s3 cp "$DUMP" "s3://$TRANSFER_BUCKET/$KEY" --only-show-errors
URL=$(aws s3 presign "s3://$TRANSFER_BUCKET/$KEY" --expires-in 3600)

SUSPEND=true; [ "${KEEP_DEMO_USERS:-}" = true ] && SUSPEND=false
OVERRIDES=$(cat <<JSON
{"containerOverrides":[{"name":"restore","environment":[
  {"name":"DUMP_URL","value":"$URL"},
  {"name":"SUSPEND_DEMO_USERS","value":"$SUSPEND"},
  {"name":"FORCE_RESTORE","value":"${FORCE_RESTORE:-}"}]}]}
JSON
)

# 3. Restore inside the VPC.
echo "== Starting the restore task"
TASK=$(aws ecs run-task --cluster "$CLUSTER" --launch-type FARGATE --task-definition "$RESTORE_FAMILY" \
  --network-configuration "$NETWORK" --overrides "$OVERRIDES" --query 'tasks[0].taskArn' --output text)
echo "   $TASK (logs: CloudWatch /ecs/$CLUSTER/restore)"
aws ecs wait tasks-stopped --cluster "$CLUSTER" --tasks "$TASK"
CODE=$(aws ecs describe-tasks --cluster "$CLUSTER" --tasks "$TASK" --query 'tasks[0].containers[0].exitCode' --output text)
aws logs tail "/ecs/$CLUSTER/restore" --log-stream-names "restore/restore/${TASK##*/}" --format short 2>/dev/null | tail -n 20 || true

if [ "$CODE" != "0" ]; then
  echo "Restore FAILED (exit code $CODE). Nothing was changed in the database (single transaction). See the log above." >&2
  exit 1
fi
aws s3 rm "s3://$TRANSFER_BUCKET/$KEY" --only-show-errors
echo "== Done. Next: run the Deploy workflow for '$ENV' in GitHub Actions."
