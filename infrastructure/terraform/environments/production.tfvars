# Production: Multi-AZ database, two NAT gateways, two tasks per public service — about USD 190/month.
environment       = "production"
domain_name       = "example.com"        # TODO: the real site host name
mail_domain       = "example.com"        # TODO
alarm_email       = "alerts@example.com" # TODO
github_repository = "OWNER/REPO"         # TODO

# Same AWS account as staging? The GitHub OIDC provider is account-wide: create it in one environment only.
create_github_oidc_provider = false

vpc_cidr                 = "10.50.0.0/16"
nat_gateway_count        = 2
db_instance_class        = "db.t4g.small"
db_multi_az              = true
db_backup_retention_days = 14
redis_node_type          = "cache.t4g.micro"
api                      = { cpu = 512, memory = 1024, desired = 2, max = 6 }
web                      = { cpu = 512, memory = 1024, desired = 2, max = 6 }
worker                   = { cpu = 256, memory = 512, desired = 1 }
allow_indexing           = true
log_retention_days       = 90
