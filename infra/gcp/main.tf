# REFERENCE ARCHITECTURE — NOT DEPLOYED.
terraform {
  required_version = ">= 1.9.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.0"
    }
  }
}

variable "project_id" {
  type = string
}
variable "region" {
  type    = string
  default = "asia-south1"
}
variable "image_digest" {
  type = string
  validation {
    condition     = can(regex("^sha256:[a-f0-9]{64}$", var.image_digest))
    error_message = "Use an immutable image digest."
  }
}
variable "secret_id" {
  type        = string
  description = "Identifier for an existing Secret Manager secret."
}
variable "secret_version" {
  type = string
  validation {
    condition     = can(regex("^[0-9]+$", var.secret_version))
    error_message = "Pin a numbered secret version."
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

resource "google_compute_network" "main" {
  name                    = "shipyard08-reference"
  auto_create_subnetworks = false
}

resource "google_compute_subnetwork" "apps" {
  name                     = "shipyard08-apps"
  region                   = var.region
  ip_cidr_range            = "10.60.0.0/24"
  network                  = google_compute_network.main.id
  private_ip_google_access = true
  log_config {
    aggregation_interval = "INTERVAL_5_SEC"
    flow_sampling        = 0.5
    metadata             = "INCLUDE_ALL_METADATA"
  }
}

resource "google_artifact_registry_repository" "sample" {
  location      = var.region
  repository_id = "shipyard08"
  description   = "Shipyard / 08 reference images"
  format        = "DOCKER"
  docker_config {
    immutable_tags = true
  }
}

resource "google_service_account" "sample" {
  account_id   = "shipyard08-sample-api"
  display_name = "Shipyard / 08 Cloud Run workload"
}

resource "google_secret_manager_secret_iam_member" "access" {
  secret_id = var.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.sample.email}"
}

resource "google_cloud_run_v2_service" "sample" {
  name                = "shipyard08-sample-api"
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_INTERNAL_ONLY"
  deletion_protection = true

  template {
    service_account = google_service_account.sample.email
    scaling {
      min_instance_count = 0
      max_instance_count = 3
    }
    vpc_access {
      egress = "PRIVATE_RANGES_ONLY"
      network_interfaces {
        network    = google_compute_network.main.name
        subnetwork = google_compute_subnetwork.apps.name
      }
    }
    containers {
      image = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.sample.repository_id}/sample-api@${var.image_digest}"
      ports {
        container_port = 8080
      }
      resources {
        limits = { cpu = "1", memory = "256Mi" }
      }
      env {
        name = "REFERENCE_SECRET"
        value_source {
          secret_key_ref {
            secret  = var.secret_id
            version = var.secret_version
          }
        }
      }
      startup_probe {
        http_get {
          path = "/readyz"
          port = 8080
        }
      }
      liveness_probe {
        http_get {
          path = "/livez"
          port = 8080
        }
      }
    }
  }
  depends_on = [google_secret_manager_secret_iam_member.access]
}

resource "google_logging_metric" "server_errors" {
  name   = "shipyard08_server_errors"
  filter = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"${google_cloud_run_v2_service.sample.name}\" AND httpRequest.status>=500"
  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
  }
}
