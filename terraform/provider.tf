terraform {
  required_version = ">= 1.2.0"
  required_providers {
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.12.0"
    }
  }
}

provider "kubernetes" {
  # Automatically uses ~/.kube/config or KUBERNETES_SERVICE_HOST environment variables
}
