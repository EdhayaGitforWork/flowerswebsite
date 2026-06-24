# ImageStreams and BuildConfigs for S2I builds on OpenShift

# --- Product Service ---
resource "kubernetes_manifest" "product_service_imagestream" {
  manifest = {
    apiVersion = "image.openshift.io/v1"
    kind       = "ImageStream"
    metadata = {
      name      = "product-service"
      namespace = var.namespace
    }
  }
}

resource "kubernetes_manifest" "product_service_buildconfig" {
  manifest = {
    apiVersion = "build.openshift.io/v1"
    kind       = "BuildConfig"
    metadata = {
      name      = "product-service"
      namespace = var.namespace
    }
    spec = {
      source = {
        type = "Git"
        git = {
          uri = var.git_repo_url
          ref = var.git_branch
        }
        contextDir = "product-service"
      }
      strategy = {
        type = "Source"
        sourceStrategy = {
          from = {
            kind = "DockerImage"
            name = "registry.access.redhat.com/ubi8/openjdk-21:latest"
          }
        }
      }
      output = {
        to = {
          kind = "ImageStreamTag"
          name = "product-service:latest"
        }
      }
      triggers = [
        { type = "ConfigChange" }
      ]
    }
  }
}

# --- Payment Service ---
resource "kubernetes_manifest" "payment_service_imagestream" {
  manifest = {
    apiVersion = "image.openshift.io/v1"
    kind       = "ImageStream"
    metadata = {
      name      = "payment-service"
      namespace = var.namespace
    }
  }
}

resource "kubernetes_manifest" "payment_service_buildconfig" {
  manifest = {
    apiVersion = "build.openshift.io/v1"
    kind       = "BuildConfig"
    metadata = {
      name      = "payment-service"
      namespace = var.namespace
    }
    spec = {
      source = {
        type = "Git"
        git = {
          uri = var.git_repo_url
          ref = var.git_branch
        }
        contextDir = "payment-service"
      }
      strategy = {
        type = "Source"
        sourceStrategy = {
          from = {
            kind = "DockerImage"
            name = "registry.access.redhat.com/ubi8/openjdk-21:latest"
          }
        }
      }
      output = {
        to = {
          kind = "ImageStreamTag"
          name = "payment-service:latest"
        }
      }
      triggers = [
        { type = "ConfigChange" }
      ]
    }
  }
}

# --- Order Service ---
resource "kubernetes_manifest" "order_service_imagestream" {
  manifest = {
    apiVersion = "image.openshift.io/v1"
    kind       = "ImageStream"
    metadata = {
      name      = "order-service"
      namespace = var.namespace
    }
  }
}

resource "kubernetes_manifest" "order_service_buildconfig" {
  manifest = {
    apiVersion = "build.openshift.io/v1"
    kind       = "BuildConfig"
    metadata = {
      name      = "order-service"
      namespace = var.namespace
    }
    spec = {
      source = {
        type = "Git"
        git = {
          uri = var.git_repo_url
          ref = var.git_branch
        }
        contextDir = "order-service"
      }
      strategy = {
        type = "Source"
        sourceStrategy = {
          from = {
            kind = "DockerImage"
            name = "registry.access.redhat.com/ubi8/openjdk-21:latest"
          }
        }
      }
      output = {
        to = {
          kind = "ImageStreamTag"
          name = "order-service:latest"
        }
      }
      triggers = [
        { type = "ConfigChange" }
      ]
    }
  }
}

# --- Notification Service ---
resource "kubernetes_manifest" "notification_service_imagestream" {
  manifest = {
    apiVersion = "image.openshift.io/v1"
    kind       = "ImageStream"
    metadata = {
      name      = "notification-service"
      namespace = var.namespace
    }
  }
}

resource "kubernetes_manifest" "notification_service_buildconfig" {
  manifest = {
    apiVersion = "build.openshift.io/v1"
    kind       = "BuildConfig"
    metadata = {
      name      = "notification-service"
      namespace = var.namespace
    }
    spec = {
      source = {
        type = "Git"
        git = {
          uri = var.git_repo_url
          ref = var.git_branch
        }
        contextDir = "notification-service"
      }
      strategy = {
        type = "Source"
        sourceStrategy = {
          from = {
            kind = "DockerImage"
            name = "registry.access.redhat.com/ubi8/openjdk-21:latest"
          }
        }
      }
      output = {
        to = {
          kind = "ImageStreamTag"
          name = "notification-service:latest"
        }
      }
      triggers = [
        { type = "ConfigChange" }
      ]
    }
  }
}

# --- Frontend Website ---
resource "kubernetes_manifest" "frontend_website_imagestream" {
  manifest = {
    apiVersion = "image.openshift.io/v1"
    kind       = "ImageStream"
    metadata = {
      name      = "frontend-website"
      namespace = var.namespace
    }
  }
}

resource "kubernetes_manifest" "frontend_website_buildconfig" {
  manifest = {
    apiVersion = "build.openshift.io/v1"
    kind       = "BuildConfig"
    metadata = {
      name      = "frontend-website"
      namespace = var.namespace
    }
    spec = {
      source = {
        type = "Git"
        git = {
          uri = var.git_repo_url
          ref = var.git_branch
        }
        contextDir = "frontend-website"
      }
      strategy = {
        type = "Source"
        sourceStrategy = {
          from = {
            kind = "DockerImage"
            name = "registry.access.redhat.com/ubi8/nodejs-20:latest"
          }
        }
      }
      output = {
        to = {
          kind = "ImageStreamTag"
          name = "frontend-website:latest"
        }
      }
      triggers = [
        { type = "ConfigChange" }
      ]
    }
  }
}
