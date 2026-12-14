#!/usr/bin/env bash
# Registers a new task-definition revision with a new image and updates the ECS service.
# Usage: ecs-deploy.sh <cluster> <service> <image>
set -euo pipefail
CLUSTER=$1 SERVICE=$2 IMAGE=$3
TD_ARN=$(aws ecs describe-services --cluster "$CLUSTER" --services "$SERVICE" --query 'services[0].taskDefinition' --output text)
aws ecs describe-task-definition --task-definition "$TD_ARN" --query 'taskDefinition' > td.json
jq --arg IMG "$IMAGE" '.containerDefinitions[0].image = $IMG
  | del(.taskDefinitionArn,.revision,.status,.requiresAttributes,.compatibilities,.registeredAt,.registeredBy)' td.json > td-new.json
NEW_TD=$(aws ecs register-task-definition --cli-input-json file://td-new.json --query 'taskDefinition.taskDefinitionArn' --output text)
aws ecs update-service --cluster "$CLUSTER" --service "$SERVICE" --task-definition "$NEW_TD" > /dev/null
aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE"
echo "Deployed $SERVICE → $NEW_TD"
