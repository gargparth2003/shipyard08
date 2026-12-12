# GitOps

The Infrastructure GitOps view compares desired and observed state field by field. Drift fixtures change replicas, image/version, resources, or runtime configuration. Preview shows each change before synchronization. Auto-sync can reconcile permitted changes in development and staging. Production requires manual synchronization.

The desired image, version, and rollout strategy originate with a completed release. Operators can edit bounded resource and replica settings. Reconciliation validates the desired configuration, respects the environment release lock, and records the fields and elapsed time.

`gitops/base` and the three environment overlays are Kustomize references. `gitops/argocd-reference.yaml` describes a manually synced Argo CD Application for a local installation with a scoped AppProject. Argo CD was not installed during the k3d rollout lab.
