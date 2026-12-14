output "certificate_validation_records" {
  description = "Add these CNAME records in Cloudflare (DNS only, not proxied) so the HTTPS certificate is issued."
  value = [for o in aws_acm_certificate.site.domain_validation_options : {
    name  = o.resource_record_name
    type  = o.resource_record_type
    value = o.resource_record_value
  }]
}

output "site_dns_record" {
  description = "Point the site's host name at the load balancer (Cloudflare: CNAME, proxied, SSL mode Full (strict))."
  value       = { name = var.domain_name, type = "CNAME", value = aws_lb.main.dns_name }
}

output "ses_dkim_records" {
  description = "Add these 3 CNAME records in Cloudflare (DNS only) so email from the site is signed and delivered."
  value = [for t in aws_sesv2_email_identity.mail.dkim_signing_attributes[0].tokens : {
    name  = "${t}._domainkey.${var.mail_domain}"
    type  = "CNAME"
    value = "${t}.dkim.amazonses.com"
  }]
}

output "github_environment" {
  description = "Values for the GitHub environment used by .github/workflows/deploy.yml (Settings → Environments)."
  value = {
    variables = {
      AWS_REGION              = var.region
      ECR_API_REPOSITORY      = aws_ecr_repository.app["api"].name
      ECR_WEB_REPOSITORY      = aws_ecr_repository.app["web"].name
      ECS_CLUSTER             = aws_ecs_cluster.main.name
      ECS_SERVICE_PREFIX      = local.name
      ECS_MIGRATE_TASK_FAMILY = aws_ecs_task_definition.app["migrate"].family
      ECS_NETWORK_CONFIG      = "awsvpcConfiguration={subnets=[${join(",", aws_subnet.private[*].id)}],securityGroups=[${aws_security_group.app.id}],assignPublicIp=DISABLED}"
      PUBLIC_SITE_ORIGIN      = local.origin
      SHOW_DEMO_NOTICE        = "false"
    }
    secrets = {
      AWS_DEPLOY_ROLE_ARN = aws_iam_role.deploy.arn
    }
  }
}

output "media_cdn_url" {
  value = "https://${aws_cloudfront_distribution.media.domain_name}"
}

output "seed_reference_data_command" {
  description = "Run once after the first deploy: creates provinces, districts, categories, calculators, settings (no demo data in production)."
  value       = "aws ecs run-task --cluster ${aws_ecs_cluster.main.name} --launch-type FARGATE --task-definition ${aws_ecs_task_definition.app["migrate"].family} --network-configuration 'awsvpcConfiguration={subnets=[${join(",", aws_subnet.private[*].id)}],securityGroups=[${aws_security_group.app.id}],assignPublicIp=DISABLED}' --overrides '{\"containerOverrides\":[{\"name\":\"api\",\"command\":[\"npx\",\"prisma\",\"db\",\"seed\"]}]}'"
}

output "app_secret_arn" {
  description = "Secrets Manager secret holding DATABASE_URL, REDIS_URL and JWT_ACCESS_SECRET."
  value       = aws_secretsmanager_secret.app.arn
}

# ---- Read by infrastructure/scripts/transfer-to-aws.sh

output "region" {
  value = var.region
}

output "ecs_cluster" {
  value = aws_ecs_cluster.main.name
}

output "ecs_network_config" {
  value = "awsvpcConfiguration={subnets=[${join(",", aws_subnet.private[*].id)}],securityGroups=[${aws_security_group.app.id}],assignPublicIp=DISABLED}"
}

output "restore_task_family" {
  value = aws_ecs_task_definition.restore.family
}

output "media_bucket" {
  value = aws_s3_bucket.media.bucket
}

output "transfer_bucket" {
  value = aws_s3_bucket.transfer.bucket
}
