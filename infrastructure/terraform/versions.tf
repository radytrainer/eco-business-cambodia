# Eco Business Cambodia — AWS environment (Phase 9). One state per environment (staging, production).
# Usage: see docs/deployment/aws.md ("Provision with Terraform").

terraform {
  required_version = ">= 1.6"
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 5.80" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }

  # Remote state: S3 bucket + DynamoDB lock table, created once by hand (see the guide).
  # Values come from environments/<env>.backend.hcl:  terraform init -backend-config=environments/staging.backend.hcl
  backend "s3" {}
}

provider "aws" {
  region = var.region
  default_tags {
    tags = {
      Project     = var.project
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

data "aws_caller_identity" "current" {}
data "aws_availability_zones" "available" { state = "available" }

locals {
  name       = "${var.project}-${var.environment}"
  azs        = slice(data.aws_availability_zones.available.names, 0, 2)
  origin     = "https://${var.domain_name}"
  is_prod    = var.environment == "production"
  account_id = data.aws_caller_identity.current.account_id
}
