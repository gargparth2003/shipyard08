# Security

Please use the repository’s private vulnerability reporting feature if available, or contact the maintainer through GitHub without posting sensitive details publicly. Report the affected version, scope, and expected behavior. Keep demonstrations confined to a local copy of this project.

The demo uses a static build, same-origin resources, session-scoped synthetic data, structured imports, and constrained release operations. Shipyard’s in-browser approval and security rules demonstrate workflows. They have the trust level of the browser session. The real Kubernetes lab uses a dedicated local kubeconfig, namespace isolation, non-root workload settings, and readiness gates.

See [the threat model](docs/THREAT_MODEL.md) and [DevSecOps evidence](docs/DEVSECOPS.md).
