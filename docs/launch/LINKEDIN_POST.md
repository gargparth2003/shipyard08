I built Shipyard / 08 to explore a question that comes up after CI goes green. How do you decide whether a release is ready for real traffic, and what happens when that decision is wrong?

The project is a small release engineering control plane. Its TypeScript engine moves a versioned artifact through validation, tests, a security gate, deployment, and health verification. Rolling delivery replaces replicas in batches. Canary delivery increases traffic in steps and restores the previous version when a health gate fails. Blue-green delivery holds traffic on the active slot until the candidate is healthy and approved.

I added a GitOps view to compare desired and observed configuration field by field. An operator can inspect drift before synchronizing it. The operations view connects failed gates and recovery decisions to an incident timeline, including a rollback failure that needs operator recovery.

The public demo uses browser simulation for workloads and telemetry. Separately, I ran the sample API on Docker and a dedicated local k3d cluster. A healthy v2 rollout took 2.291 seconds. The intentionally unhealthy version returned HTTP 503 on readiness, and Kubernetes restored v2 in 487 ms. Those measurements apply to that local run with the images already loaded.

The biggest lesson for me was to make recovery an explicit part of the release lifecycle. It is easier to reason about approvals, retries, and rollback when the transitions and previous healthy revision are visible.

Source and verification evidence
https://github.com/gargparth2003/shipyard08
