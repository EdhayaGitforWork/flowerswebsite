variable "namespace" {
  type        = string
  description = "The target OpenShift project/namespace"
  default     = "flowers-sandbox"
}

variable "git_repo_url" {
  type        = string
  description = "The Git repository URL of the project for OpenShift S2I builds"
  default     = "https://github.com/your-username/FlowersWebsite.git"
}

variable "git_branch" {
  type        = string
  description = "The Git branch to pull from for S2I builds"
  default     = "main"
}

variable "postgres_user" {
  type    = string
  default = "admin"
}

variable "postgres_password" {
  type      = string
  sensitive = true
  default   = "adminpassword"
}

variable "paypal_client_id" {
  type    = string
  default = "your_paypal_client_id"
}

variable "paypal_client_secret" {
  type      = string
  sensitive = true
  default   = "your_paypal_client_secret"
}
