# Staging: single-AZ, one task per service — about USD 70–90/month (see docs/deployment/aws.md).
environment       = "staging"
domain_name       = "quizkh.store"       # test domain for the first deploy (site served at the root)
mail_domain       = "quizkh.store"       # emails come from no-reply@quizkh.store
alarm_email       = "alerts@example.com" # TODO: who receives alarms
github_repository = "radytrainer/eco-business-cambodia"

nat_gateway_count        = 1
db_instance_class        = "db.t4g.micro"
db_multi_az              = false
db_backup_retention_days = 7
redis_node_type          = "cache.t4g.micro"
api                      = { cpu = 512, memory = 1024, desired = 1, max = 2 }
web                      = { cpu = 512, memory = 1024, desired = 1, max = 2 }
worker                   = { cpu = 256, memory = 512, desired = 1 }
allow_indexing           = false
log_retention_days       = 14
