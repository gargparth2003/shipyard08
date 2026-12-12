# Infrastructure

**Reference architectures. Undeployed.**

```mermaid
flowchart LR
  subgraph AWS
    ALB[Internal HTTPS ALB] --> ECS[Private ECS tasks]
    ECR[Encrypted ECR] --> ECS
    ECS --> CW[CloudWatch]
  end
  subgraph Azure
    VNET[Internal Container Apps environment] --> ACA[Container App]
    ACR[ACR] --> ACA
    KV[Key Vault] --> ACA
    ACA --> LAW[Log Analytics]
  end
  subgraph GCP
    VPC[Private VPC attachment] --> CR[Internal Cloud Run]
    AR[Artifact Registry] --> CR
    SM[Secret Manager] --> CR
    CR --> LOG[Cloud Logging]
  end
```

Terraform provider versions are locked. Local Terraform 1.17.2 completed format checks, provider initialization without a backend, and validation for all three configurations. No cloud credentials or resources were used for validation. Provider prerequisites include staged container images and secret identifiers, provider API enablement, and an ACM certificate for AWS. The chart requires locally loaded images and a dedicated namespace.
