variable "project" {
  description = "Short name used in every resource name."
  type        = string
  default     = "eco"
}

variable "environment" {
  description = "staging or production."
  type        = string
  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be staging or production."
  }
}

variable "region" {
  description = "AWS region (Singapore is closest to Cambodia)."
  type        = string
  default     = "ap-southeast-1"
}

variable "domain_name" {
  description = "Public host name of this environment, e.g. staging.eco-business-cambodia.com. DNS is managed outside AWS (Cloudflare)."
  type        = string
}

variable "mail_domain" {
  description = "Domain verified in SES for outgoing email (MAIL_FROM is no-reply@<mail_domain>)."
  type        = string
}

variable "alarm_email" {
  description = "Address that receives CloudWatch alarm emails (confirm the subscription email once)."
  type        = string
}

variable "github_repository" {
  description = "owner/repo allowed to deploy through GitHub OIDC."
  type        = string
}

variable "create_github_oidc_provider" {
  description = "Create the account-wide GitHub OIDC provider. Set false in the second environment of the same AWS account."
  type        = bool
  default     = true
}

# ---- network
variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

variable "nat_gateway_count" {
  description = "1 for staging (cheaper), 2 for production (one per AZ)."
  type        = number
  default     = 1
}

# ---- database
variable "db_instance_class" {
  type    = string
  default = "db.t4g.small"
}

variable "db_allocated_storage_gb" {
  type    = number
  default = 20
}

variable "db_max_allocated_storage_gb" {
  description = "Storage autoscaling ceiling."
  type        = number
  default     = 100
}

variable "db_multi_az" {
  type    = bool
  default = false
}

variable "db_backup_retention_days" {
  description = "RDS automated backups + point-in-time recovery window (1–35)."
  type        = number
  default     = 7
}

# ---- cache
variable "redis_node_type" {
  type    = string
  default = "cache.t4g.micro"
}

# ---- containers (Fargate CPU units / MiB)
variable "api" {
  type    = object({ cpu = number, memory = number, desired = number, max = number })
  default = { cpu = 512, memory = 1024, desired = 1, max = 4 }
}

variable "web" {
  type    = object({ cpu = number, memory = number, desired = number, max = number })
  default = { cpu = 512, memory = 1024, desired = 1, max = 4 }
}

variable "worker" {
  type    = object({ cpu = number, memory = number, desired = number })
  default = { cpu = 256, memory = 512, desired = 1 }
}

variable "initial_image_tag" {
  description = "Tag used when the services are first created. The Deploy workflow replaces it with the commit SHA."
  type        = string
  default     = "bootstrap"
}

variable "allow_indexing" {
  description = "Let search engines index the site (false on staging)."
  type        = bool
  default     = false
}

variable "log_retention_days" {
  type    = number
  default = 30
}
