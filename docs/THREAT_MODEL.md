# Threat model

| Surface | Risk | Control and residual exposure |
| --- | --- | --- |
| Session import | Invalid, oversized, inconsistent, or hostile records | 2 MB input bound, strict versioned schema, finite record limits, active-state and relationship validation. Local browser control can still alter the simulation. |
| User text | Executable markup or sensitive notes | React text rendering, size limits, common credential-pattern rejection, and CSP. Pattern detection cannot recognize every sensitive value. |
| Deployment actions | Concurrent starts, policy bypass, or unapproved production promotion | Engine transition rules, one active release per environment, mandatory manifest checks, staged artifact reuse, explicit approval. Production enforcement needs a server or admission controller. |
| Browser isolation | Unintended requests or credentials | Same-origin static assets, no service API, no deployment tokens, restricted CSP and permissions. Hosting request logs remain subject to the host’s service policies. |
| Local lab | Remote cluster access or excessive workload | Dedicated local kubeconfig and context, bounded replicas and resources, non-root image, scoped service and namespace. Docker exposes privileged daemon access to the developer running lab commands. |
| Supply chain | Dependency, base image, or CI action compromise | npm lockfile, pinned actions and image digest, audits, scan results and SBOM. A clean scan reflects its database and input at execution time. |
