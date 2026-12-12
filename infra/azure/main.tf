# REFERENCE ARCHITECTURE — NOT DEPLOYED.
terraform {
  required_version = ">= 1.9.0"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.0"
    }
  }
}

variable "location" {
  type    = string
  default = "Central India"
}
variable "name_suffix" {
  type = string
  validation {
    condition     = can(regex("^[a-z0-9]{5,8}$", var.name_suffix))
    error_message = "Use five to eight lowercase letters or digits."
  }
}
variable "image_digest" {
  type = string
  validation {
    condition     = can(regex("^sha256:[a-f0-9]{64}$", var.image_digest))
    error_message = "Use an immutable image digest."
  }
}
variable "key_vault_secret_url" {
  type        = string
  description = "Existing Key Vault secret URI. Input contains the URI only."
}
variable "key_vault_scope" {
  type        = string
  description = "Resource ID of the existing secret used by the sample app."
}

provider "azurerm" {
  features {}
}

resource "azurerm_resource_group" "main" {
  name     = "rg-shipyard08-reference"
  location = var.location
}

resource "azurerm_virtual_network" "main" {
  name                = "vnet-shipyard08"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  address_space       = ["10.50.0.0/16"]
}

resource "azurerm_subnet" "apps" {
  name                 = "apps"
  resource_group_name  = azurerm_resource_group.main.name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = ["10.50.0.0/23"]
  delegation {
    name = "container-apps"
    service_delegation {
      name    = "Microsoft.App/environments"
      actions = ["Microsoft.Network/virtualNetworks/subnets/join/action"]
    }
  }
}

resource "azurerm_container_registry" "sample" {
  name                = "shipyard08${var.name_suffix}"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  sku                 = "Basic"
  admin_enabled       = false
}

resource "azurerm_user_assigned_identity" "sample" {
  name                = "shipyard08-sample-api"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
}

resource "azurerm_role_assignment" "pull" {
  scope                = azurerm_container_registry.sample.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_user_assigned_identity.sample.principal_id
}

resource "azurerm_role_assignment" "secret" {
  scope                = var.key_vault_scope
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.sample.principal_id
}

resource "azurerm_log_analytics_workspace" "main" {
  name                = "log-shipyard08-${var.name_suffix}"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  sku                 = "PerGB2018"
  retention_in_days   = 30
}

resource "azurerm_container_app_environment" "main" {
  name                           = "shipyard08-reference"
  location                       = azurerm_resource_group.main.location
  resource_group_name            = azurerm_resource_group.main.name
  infrastructure_subnet_id       = azurerm_subnet.apps.id
  log_analytics_workspace_id     = azurerm_log_analytics_workspace.main.id
  internal_load_balancer_enabled = true
  workload_profile {
    name                  = "Consumption"
    workload_profile_type = "Consumption"
  }
}

resource "azurerm_container_app" "sample" {
  name                         = "sample-api"
  resource_group_name          = azurerm_resource_group.main.name
  container_app_environment_id = azurerm_container_app_environment.main.id
  revision_mode                = "Single"
  workload_profile_name        = "Consumption"
  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.sample.id]
  }
  registry {
    server   = azurerm_container_registry.sample.login_server
    identity = azurerm_user_assigned_identity.sample.id
  }
  secret {
    name                = "reference-secret"
    identity            = azurerm_user_assigned_identity.sample.id
    key_vault_secret_id = var.key_vault_secret_url
  }
  ingress {
    external_enabled           = false
    allow_insecure_connections = false
    target_port                = 8080
    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }
  template {
    min_replicas = 1
    max_replicas = 3
    container {
      name   = "sample-api"
      image  = "${azurerm_container_registry.sample.login_server}/sample-api@${var.image_digest}"
      cpu    = 0.25
      memory = "0.5Gi"
      env {
        name        = "REFERENCE_SECRET"
        secret_name = "reference-secret"
      }
      readiness_probe {
        transport = "HTTP"
        port      = 8080
        path      = "/readyz"
      }
      liveness_probe {
        transport = "HTTP"
        port      = 8080
        path      = "/livez"
      }
    }
  }
  depends_on = [azurerm_role_assignment.pull, azurerm_role_assignment.secret]
}
