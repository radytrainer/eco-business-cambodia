# Alarms → SNS → email. Confirm the subscription email AWS sends to var.alarm_email once.

resource "aws_sns_topic" "alarms" {
  name = "${local.name}-alarms"
}

resource "aws_sns_topic_subscription" "email" {
  topic_arn = aws_sns_topic.alarms.arn
  protocol  = "email"
  endpoint  = var.alarm_email
}

locals {
  alb_dim = { LoadBalancer = aws_lb.main.arn_suffix }
  alarms = {
    # name                   = [namespace, metric, statistic, dimensions, comparison, threshold, periods, description]
    alb-5xx            = ["AWS/ApplicationELB", "HTTPCode_ELB_5XX_Count", "Sum", local.alb_dim, "GreaterThanThreshold", 10, 1, "Load balancer returned more than 10 errors (5xx) in 5 minutes: containers down or overloaded."]
    target-5xx         = ["AWS/ApplicationELB", "HTTPCode_Target_5XX_Count", "Sum", local.alb_dim, "GreaterThanThreshold", 25, 1, "The api or web containers returned more than 25 server errors in 5 minutes."]
    api-unhealthy      = ["AWS/ApplicationELB", "UnHealthyHostCount", "Maximum", merge(local.alb_dim, { TargetGroup = aws_lb_target_group.api.arn_suffix }), "GreaterThanThreshold", 0, 2, "An API container fails its health check (/api/v1/health checks the database and Redis)."]
    web-unhealthy      = ["AWS/ApplicationELB", "UnHealthyHostCount", "Maximum", merge(local.alb_dim, { TargetGroup = aws_lb_target_group.web.arn_suffix }), "GreaterThanThreshold", 0, 2, "A website container fails its health check."]
    db-cpu             = ["AWS/RDS", "CPUUtilization", "Average", { DBInstanceIdentifier = aws_db_instance.main.identifier }, "GreaterThanThreshold", 80, 3, "Database CPU above 80% for 15 minutes."]
    db-storage         = ["AWS/RDS", "FreeStorageSpace", "Minimum", { DBInstanceIdentifier = aws_db_instance.main.identifier }, "LessThanThreshold", 2147483648, 1, "Less than 2 GB of database storage left."]
    db-connections     = ["AWS/RDS", "DatabaseConnections", "Maximum", { DBInstanceIdentifier = aws_db_instance.main.identifier }, "GreaterThanThreshold", 120, 2, "Unusually many database connections."]
    redis-memory       = ["AWS/ElastiCache", "DatabaseMemoryUsagePercentage", "Maximum", { ReplicationGroupId = aws_elasticache_replication_group.main.id }, "GreaterThanThreshold", 80, 2, "Redis above 80% memory. It never evicts (queues need that), so writes fail when it is full."]
    worker-not-running = ["ECS/ContainerInsights", "RunningTaskCount", "Minimum", { ClusterName = aws_ecs_cluster.main.name, ServiceName = "${local.name}-worker" }, "LessThanThreshold", 1, 2, "The background worker (emails, push notifications, clean-up) is not running."]
  }
}

resource "aws_cloudwatch_metric_alarm" "this" {
  for_each            = toset(keys(local.alarms))
  alarm_name          = "${local.name}-${each.key}"
  alarm_description   = local.alarms[each.key][7]
  namespace           = local.alarms[each.key][0]
  metric_name         = local.alarms[each.key][1]
  statistic           = local.alarms[each.key][2]
  dimensions          = local.alarms[each.key][3]
  comparison_operator = local.alarms[each.key][4]
  threshold           = local.alarms[each.key][5]
  evaluation_periods  = local.alarms[each.key][6]
  period              = 300
  treat_missing_data  = each.key == "worker-not-running" ? "breaching" : "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  ok_actions          = [aws_sns_topic.alarms.arn]
}

# p95 response time needs extended_statistic instead of statistic.
resource "aws_cloudwatch_metric_alarm" "latency_p95" {
  alarm_name          = "${local.name}-latency-p95"
  alarm_description   = "95% of requests take longer than 2 seconds (15 minutes)."
  namespace           = "AWS/ApplicationELB"
  metric_name         = "TargetResponseTime"
  extended_statistic  = "p95"
  dimensions          = local.alb_dim
  comparison_operator = "GreaterThanThreshold"
  threshold           = 2
  evaluation_periods  = 3
  period              = 300
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  ok_actions          = [aws_sns_topic.alarms.arn]
}

# ---- Email sending (SES). Add the DKIM CNAMEs from the `ses_dkim_records` output in Cloudflare,
# then request SES production access once (new accounts can only email verified addresses).

resource "aws_sesv2_email_identity" "mail" {
  email_identity = var.mail_domain
}
