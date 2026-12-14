# Remote state for production (bucket and lock table are created once by hand — see docs/deployment/aws.md).
bucket         = "TODO-eco-terraform-state"
key            = "eco/production.tfstate"
region         = "ap-southeast-1"
dynamodb_table = "TODO-eco-terraform-locks"
encrypt        = true
