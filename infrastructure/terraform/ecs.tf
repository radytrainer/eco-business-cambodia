# ECS Fargate: api, web and worker services, plus a "migrate" task definition run once per deploy.
# After the first apply, the Deploy workflow owns the image tag (task-definition revisions); Terraform ignores it.

resource "aws_ecs_cluster" "main" {
  name = local.name
  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_cloudwatch_log_group" "app" {
  for_each          = toset(["api", "web", "worker", "migrate"])
  name              = "/ecs/${local.name}/${each.key}"
  retention_in_days = var.log_retention_days
}

# Private DNS so the website's server-side rendering reaches the API inside the VPC: http://api.<namespace>:4000
resource "aws_service_discovery_private_dns_namespace" "main" {
  name = "${local.name}.internal"
  vpc  = aws_vpc.main.id
}

resource "aws_service_discovery_service" "api" {
  name = "api"
  dns_config {
    namespace_id = aws_service_discovery_private_dns_namespace.main.id
    dns_records {
      type = "A"
      ttl  = 10
    }
    routing_policy = "MULTIVALUE"
  }
  health_check_custom_config { failure_threshold = 1 }
}

locals {
  api_image = "${aws_ecr_repository.app["api"].repository_url}:${var.initial_image_tag}"
  web_image = "${aws_ecr_repository.app["web"].repository_url}:${var.initial_image_tag}"

  api_environment = [
    { name = "NODE_ENV", value = "production" },
    { name = "API_PORT", value = "4000" },
    { name = "CORS_ORIGINS", value = local.origin },
    { name = "PUBLIC_API_URL", value = local.origin },
    { name = "PUBLIC_WEB_URL", value = local.origin },
    { name = "STORAGE_DRIVER", value = "s3" },
    { name = "S3_BUCKET", value = aws_s3_bucket.media.bucket },
    { name = "S3_REGION", value = var.region },
    { name = "S3_PUBLIC_BASE_URL", value = "https://${aws_cloudfront_distribution.media.domain_name}" },
    { name = "MAIL_DRIVER", value = "ses" },
    { name = "MAIL_FROM", value = "no-reply@${var.mail_domain}" },
  ]
  api_secrets = [for k in ["DATABASE_URL", "REDIS_URL", "JWT_ACCESS_SECRET"] : { name = k, valueFrom = "${aws_secretsmanager_secret.app.arn}:${k}::" }]

  logs = { for k in ["api", "web", "worker", "migrate"] : k => {
    logDriver = "awslogs"
    options = {
      "awslogs-group"         = aws_cloudwatch_log_group.app[k].name
      "awslogs-region"        = var.region
      "awslogs-stream-prefix" = k
    }
  } }

  # One container per task definition (infrastructure/scripts/ecs-deploy.sh swaps containerDefinitions[0].image).
  containers = {
    api = {
      name                   = "api"
      image                  = local.api_image
      essential              = true
      portMappings           = [{ containerPort = 4000, protocol = "tcp" }]
      environment            = local.api_environment
      secrets                = local.api_secrets
      logConfiguration       = local.logs["api"]
      readonlyRootFilesystem = false
      healthCheck = {
        command     = ["CMD-SHELL", "node -e \"fetch('http://127.0.0.1:4000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\""]
        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 30
      }
    }
    worker = {
      name             = "worker"
      image            = local.api_image
      essential        = true
      command          = ["node", "dist/worker.js"]
      environment      = local.api_environment
      secrets          = local.api_secrets
      logConfiguration = local.logs["worker"]
    }
    web = {
      name         = "web"
      image        = local.web_image
      essential    = true
      portMappings = [{ containerPort = 3000, protocol = "tcp" }]
      environment = [
        { name = "NODE_ENV", value = "production" },
        { name = "API_INTERNAL_URL", value = "http://api.${aws_service_discovery_private_dns_namespace.main.name}:4000/api/v1" },
        { name = "NEXT_PUBLIC_API_URL", value = "${local.origin}/api/v1" },
        { name = "NEXT_PUBLIC_SITE_URL", value = local.origin },
        { name = "ALLOW_INDEXING", value = tostring(var.allow_indexing) },
      ]
      logConfiguration = local.logs["web"]
    }
    # Same image and settings as api; the Deploy workflow runs it with RUN_MIGRATIONS=true (container name must be "api").
    migrate = {
      name             = "api"
      image            = local.api_image
      essential        = true
      command          = ["node", "-e", "process.exit(0)"]
      environment      = concat(local.api_environment, [{ name = "RUN_MIGRATIONS", value = "true" }])
      secrets          = local.api_secrets
      logConfiguration = local.logs["migrate"]
    }
  }

  sizes = {
    api     = { cpu = var.api.cpu, memory = var.api.memory }
    worker  = { cpu = var.worker.cpu, memory = var.worker.memory }
    web     = { cpu = var.web.cpu, memory = var.web.memory }
    migrate = { cpu = var.api.cpu, memory = var.api.memory }
  }
}

resource "aws_ecs_task_definition" "app" {
  for_each                 = toset(["api", "worker", "web", "migrate"])
  family                   = "${local.name}-${each.key}"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = local.sizes[each.key].cpu
  memory                   = local.sizes[each.key].memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn
  container_definitions    = jsonencode([local.containers[each.key]])
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }
}

locals {
  services = {
    api    = { desired = var.api.desired, target_group = aws_lb_target_group.api.arn, port = 4000 }
    web    = { desired = var.web.desired, target_group = aws_lb_target_group.web.arn, port = 3000 }
    worker = { desired = var.worker.desired, target_group = null, port = null }
  }
}

resource "aws_ecs_service" "app" {
  for_each                          = local.services
  name                              = "${local.name}-${each.key}"
  cluster                           = aws_ecs_cluster.main.id
  task_definition                   = aws_ecs_task_definition.app[each.key].arn
  desired_count                     = each.value.desired
  launch_type                       = "FARGATE"
  enable_execute_command            = false
  health_check_grace_period_seconds = each.value.target_group == null ? null : 60
  wait_for_steady_state             = false # images only exist after the first Deploy workflow run

  network_configuration {
    subnets          = aws_subnet.private[*].id
    security_groups  = [aws_security_group.app.id]
    assign_public_ip = false
  }

  deployment_circuit_breaker {
    enable   = true
    rollback = true # a release that fails its health checks rolls back on its own
  }

  dynamic "load_balancer" {
    for_each = each.value.target_group == null ? [] : [1]
    content {
      target_group_arn = each.value.target_group
      container_name   = each.key
      container_port   = each.value.port
    }
  }

  dynamic "service_registries" {
    for_each = each.key == "api" ? [1] : []
    content { registry_arn = aws_service_discovery_service.api.arn }
  }

  lifecycle {
    ignore_changes = [task_definition, desired_count] # owned by the Deploy workflow and autoscaling
  }

  depends_on = [aws_lb_listener.https]
}

# ---- autoscaling on CPU for api and web

resource "aws_appautoscaling_target" "app" {
  for_each           = { api = var.api, web = var.web }
  service_namespace  = "ecs"
  resource_id        = "service/${aws_ecs_cluster.main.name}/${aws_ecs_service.app[each.key].name}"
  scalable_dimension = "ecs:service:DesiredCount"
  min_capacity       = each.value.desired
  max_capacity       = each.value.max
}

resource "aws_appautoscaling_policy" "cpu" {
  for_each           = aws_appautoscaling_target.app
  name               = "${local.name}-${each.key}-cpu"
  policy_type        = "TargetTrackingScaling"
  service_namespace  = each.value.service_namespace
  resource_id        = each.value.resource_id
  scalable_dimension = each.value.scalable_dimension
  target_tracking_scaling_policy_configuration {
    target_value       = 60
    scale_in_cooldown  = 300
    scale_out_cooldown = 60
    predefined_metric_specification { predefined_metric_type = "ECSServiceAverageCPUUtilization" }
  }
}

# ---- One-off "restore" task: loads a database dump into RDS (infrastructure/scripts/transfer-to-aws.sh).
# Not a service; it only runs when started by hand. The script itself lives in scripts/restore-in-ecs.sh.
resource "aws_cloudwatch_log_group" "restore" {
  name              = "/ecs/${local.name}/restore"
  retention_in_days = var.log_retention_days
}

resource "aws_ecs_task_definition" "restore" {
  family                   = "${local.name}-restore"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 1024
  memory                   = 2048
  execution_role_arn       = aws_iam_role.execution.arn
  container_definitions = jsonencode([{
    name      = "restore"
    image     = "public.ecr.aws/docker/library/postgres:16" # same major version as RDS (data.tf)
    essential = true
    command   = ["bash", "-c", file("${path.module}/../scripts/restore-in-ecs.sh")]
    environment = [
      { name = "MEDIA_BASE_URL", value = "https://${aws_cloudfront_distribution.media.domain_name}" },
      { name = "PGCONNECT_TIMEOUT", value = "15" },
    ]
    secrets = [{ name = "DATABASE_URL", valueFrom = "${aws_secretsmanager_secret.app.arn}:DATABASE_URL::" }]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        "awslogs-group"         = aws_cloudwatch_log_group.restore.name
        "awslogs-region"        = var.region
        "awslogs-stream-prefix" = "restore"
      }
    }
  }])
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }
}
