# Deployment, Services, and Routes for the Microservices on OpenShift

# ==================== Product Service ====================
resource "kubernetes_deployment" "product_service" {
  metadata {
    name      = "product-service"
    namespace = var.namespace
    labels = { app = "product-service" }
  }
  spec {
    replicas = 1
    selector { match_labels = { app = "product-service" } }
    template {
      metadata { labels = { app = "product-service" } }
      spec {
        container {
          name  = "product-service"
          image = "image-registry.openshift-image-registry.svc:5000/${var.namespace}/product-service:latest"
          
          env {
            name  = "SPRING_DATASOURCE_URL"
            value = "jdbc:postgresql://postgres:5432/product_db"
          }
          env {
            name  = "SPRING_DATASOURCE_USERNAME"
            value = var.postgres_user
          }
          env {
            name  = "SPRING_DATASOURCE_PASSWORD"
            value = var.postgres_password
          }
          env {
            name  = "JAVA_OPTS"
            value = "-Xmx256m -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/tmp"
          }

          port { container_port = 8083 }
        }
      }
    }
  }
}

resource "kubernetes_service" "product_service" {
  metadata {
    name      = "product-service"
    namespace = var.namespace
  }
  spec {
    selector = { app = "product-service" }
    port {
      port        = 8083
      target_port = 8083
    }
  }
}

resource "kubernetes_manifest" "product_service_route" {
  manifest = {
    apiVersion = "route.openshift.io/v1"
    kind       = "Route"
    metadata = {
      name      = "product-service"
      namespace = var.namespace
    }
    spec = {
      to = {
        kind = "Service"
        name = "product-service"
      }
      port = { targetPort = 8083 }
    }
  }
}

# ==================== Payment Service ====================
resource "kubernetes_deployment" "payment_service" {
  metadata {
    name      = "payment-service"
    namespace = var.namespace
    labels = { app = "payment-service" }
  }
  spec {
    replicas = 1
    selector { match_labels = { app = "payment-service" } }
    template {
      metadata { labels = { app = "payment-service" } }
      spec {
        container {
          name  = "payment-service"
          image = "image-registry.openshift-image-registry.svc:5000/${var.namespace}/payment-service:latest"

          env {
            name  = "PAYPAL_CLIENT_ID"
            value = var.paypal_client_id
          }
          env {
            name  = "PAYPAL_CLIENT_SECRET"
            value = var.paypal_client_secret
          }
          env {
            name  = "JAVA_OPTS"
            value = "-Xmx256m"
          }

          port { container_port = 8082 }
        }
      }
    }
  }
}

resource "kubernetes_service" "payment_service" {
  metadata {
    name      = "payment-service"
    namespace = var.namespace
  }
  spec {
    selector = { app = "payment-service" }
    port {
      port        = 8082
      target_port = 8082
    }
  }
}

resource "kubernetes_manifest" "payment_service_route" {
  manifest = {
    apiVersion = "route.openshift.io/v1"
    kind       = "Route"
    metadata = {
      name      = "payment-service"
      namespace = var.namespace
    }
    spec = {
      to = {
        kind = "Service"
        name = "payment-service"
      }
      port = { targetPort = 8082 }
    }
  }
}

# ==================== Order Service ====================
resource "kubernetes_deployment" "order_service" {
  metadata {
    name      = "order-service"
    namespace = var.namespace
    labels = { app = "order-service" }
  }
  spec {
    replicas = 1
    selector { match_labels = { app = "order-service" } }
    template {
      metadata { labels = { app = "order-service" } }
      spec {
        container {
          name  = "order-service"
          image = "image-registry.openshift-image-registry.svc:5000/${var.namespace}/order-service:latest"

          env {
            name  = "SPRING_DATASOURCE_URL"
            value = "jdbc:postgresql://postgres:5432/order_db"
          }
          env {
            name  = "SPRING_DATASOURCE_USERNAME"
            value = var.postgres_user
          }
          env {
            name  = "SPRING_DATASOURCE_PASSWORD"
            value = var.postgres_password
          }
          env {
            name  = "SPRING_KAFKA_BOOTSTRAP_SERVERS"
            value = "kafka:9092"
          }
          env {
            name  = "PAYMENT_SERVICE_URL"
            value = "http://payment-service:8082"
          }
          env {
            name  = "PRODUCT_SERVICE_URL"
            value = "http://product-service:8083"
          }
          env {
            name  = "JAVA_OPTS"
            value = "-Xmx256m -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/tmp"
          }

          port { container_port = 8081 }
        }
      }
    }
  }
}

resource "kubernetes_service" "order_service" {
  metadata {
    name      = "order-service"
    namespace = var.namespace
  }
  spec {
    selector = { app = "order-service" }
    port {
      port        = 8081
      target_port = 8081
    }
  }
}

resource "kubernetes_manifest" "order_service_route" {
  manifest = {
    apiVersion = "route.openshift.io/v1"
    kind       = "Route"
    metadata = {
      name      = "order-service"
      namespace = var.namespace
    }
    spec {
      to = {
        kind = "Service"
        name = "order-service"
      }
      port = { targetPort = 8081 }
    }
  }
}

# ==================== Notification Service ====================
resource "kubernetes_deployment" "notification_service" {
  metadata {
    name      = "notification-service"
    namespace = var.namespace
    labels = { app = "notification-service" }
  }
  spec {
    replicas = 1
    selector { match_labels = { app = "notification-service" } }
    template {
      metadata { labels = { app = "notification-service" } }
      spec {
        container {
          name  = "notification-service"
          image = "image-registry.openshift-image-registry.svc:5000/${var.namespace}/notification-service:latest"

          env {
            name  = "SPRING_KAFKA_BOOTSTRAP_SERVERS"
            value = "kafka:9092"
          }
          env {
            name  = "JAVA_OPTS"
            value = "-Xmx256m"
          }

          port { container_port = 8084 }
        }
      }
    }
  }
}

resource "kubernetes_service" "notification_service" {
  metadata {
    name      = "notification-service"
    namespace = var.namespace
  }
  spec {
    selector = { app = "notification-service" }
    port {
      port        = 8084
      target_port = 8084
    }
  }
}

resource "kubernetes_manifest" "notification_service_route" {
  manifest = {
    apiVersion = "route.openshift.io/v1"
    kind       = "Route"
    metadata = {
      name      = "notification-service"
      namespace = var.namespace
    }
    spec {
      to = {
        kind = "Service"
        name = "notification-service"
      }
      port = { targetPort = 8084 }
    }
  }
}

# ==================== Frontend Website ====================
resource "kubernetes_deployment" "frontend_website" {
  metadata {
    name      = "frontend-website"
    namespace = var.namespace
    labels = { app = "frontend-website" }
  }
  spec {
    replicas = 1
    selector { match_labels = { app = "frontend-website" } }
    template {
      metadata { labels = { app = "frontend-website" } }
      spec {
        container {
          name  = "frontend-website"
          image = "image-registry.openshift-image-registry.svc:5000/${var.namespace}/frontend-website:latest"
          port { container_port = 8080 }
        }
      }
    }
  }
}

resource "kubernetes_service" "frontend_website" {
  metadata {
    name      = "frontend-website"
    namespace = var.namespace
  }
  spec {
    selector = { app = "frontend-website" }
    port {
      port        = 8080
      target_port = 8080
    }
  }
}

resource "kubernetes_manifest" "frontend_website_route" {
  manifest = {
    apiVersion = "route.openshift.io/v1"
    kind       = "Route"
    metadata = {
      name      = "frontend-website"
      namespace = var.namespace
    }
    spec = {
      to = {
        kind = "Service"
        name = "frontend-website"
      }
      port = { targetPort = 8080 }
    }
  }
}
