# Shipyard / 08 interview guide

Read `src/engine/model.ts`, `runtime.ts`, `strategies.ts`, and `policy.ts` first. Then trace the Kubernetes experiment through `scripts/lab-kubernetes.sh`, the Helm workload template, and the saved transcript. Be ready to explain the environment lock, approval position, stage cursor, and rollback eligibility in your own words.

1. **What does Shipyard demonstrate?** A release pipeline takes a versioned source fixture through validation, workload policy, deployment strategy, verification, and promotion or rollback.
2. **What is CI?** Continuous integration validates changes early. In this repository GitHub Actions installs the lockfile, checks types, lints, runs tests, and builds the static artifact.
3. **What is CD?** Continuous delivery keeps validated changes releasable. Continuous deployment pushes passing changes automatically. Shipyard production adds an explicit approval gate.
4. **Why promote an artifact?** A staging verification applies to the exact digest. Rebuilding could produce an artifact with different inputs or transitive dependencies.
5. **What makes an image immutable?** A digest identifies content. Registry tags are names and can be movable unless configured otherwise. The simulated digest is a fixture identity.
6. **What does a Deployment do?** It declares replica and rollout intent. The controller creates or scales ReplicaSets while coordinating readiness and availability.
7. **What does a ReplicaSet do?** It maintains a number of matching Pods. During a Deployment rollout, old and new ReplicaSets may coexist.
8. **What is a Pod?** A schedulable unit that shares networking and may contain multiple containers. The local lab has one sample API container per Pod.
9. **What does a Service do?** It gives clients a stable endpoint and targets Pods matching its selector. The lab probes the Service through a local port-forward.
10. **How do readiness and liveness differ?** Readiness controls traffic eligibility. Liveness can restart unhealthy containers. The bad fixture remains live while returning 503 from readiness.
11. **How does rolling replacement work?** Add ready candidates within surge capacity and drain previous replicas while preserving minimum availability. The plan is checked across supported replica counts.
12. **How does blue-green work?** Verify the inactive candidate slot while the active slot holds traffic. Once approved, mark the candidate slot active and retain the predecessor for rollback.
13. **How does canary work?** Route a limited share to the candidate and evaluate each step. The default failure fixture passes 5% then fails 10%.
14. **How do you select a strategy?** Rolling has a smaller capacity premium, blue-green simplifies switching, and canary yields incremental exposure at the cost of routing and metric complexity.
15. **What is GitOps?** Declarative desired configuration is versioned and compared with observed state. A reconciler applies authorized differences.
16. **What is desired state?** It records version, image, replicas, resources, runtime configuration, and deployment strategy for an environment.
17. **What is drift?** A field differs in desired and observed state. The view identifies exactly which fields and can preview their correction.
18. **When is reconciliation safe?** The environment must be unlocked and healthy, and the desired configuration must pass policy. Production requires an operator-triggered sync.
19. **What does Argo CD add?** A real controller watches a Git source and reconciles a Kubernetes destination. Shipyard includes an Application reference and runs a separate custom browser reconciler.
20. **Why Helm?** A chart packages Kubernetes resources and configurable values. The lab installs the same Deployment, Service, probes, policies, and disruption budget that Helm renders locally.
21. **Why Kustomize as well?** Its overlays demonstrate the GitOps representation of a common manifest with per-environment namespace and replica settings.
22. **What does Terraform state do?** It maps configuration to remote objects and records their known attributes. A real deployment would need protected, locked remote state.
23. **What was done with IaC?** Format and validate each reference without applying it. Schema checks do not prove availability, IAM behavior, or successful image pulls.
24. **How is least privilege expressed?** Registry pull, log, and secret permissions are scoped where the provider supports it. The local Pod has no mounted service-account token.
25. **What is workload identity?** A runtime gets a short-lived identity tied to its workload. The Azure reference uses a user-assigned identity and GCP uses a dedicated Cloud Run service account.
26. **How are secrets handled?** Cloud references accept identifiers, leaving secret values in provider stores. The static demo needs no secrets. Browser exports are suitable only for non-sensitive fixtures.
27. **How is the image hardened?** The runtime contains Node and the sample app, runs unprivileged, and the workload runs with a read-only root filesystem, dropped capabilities and seccomp.
28. **What is an SBOM?** A machine-readable inventory of package components. The build produces CycloneDX JSON for the runtime web dependencies.
29. **What is SAST?** Static analysis evaluates source or configuration without executing a deployed system. Shipyard uses ESLint and Trivy configuration scanning alongside dynamic tests.
30. **How do you secure the software supply chain?** Use locks and immutable references, run dependency and secret scans, validate configuration, record a source-linked artifact checksum, and document coverage gaps.
31. **What is an SLO?** A measurable reliability target for a defined window. The simulation tests error rate, p95 latency, availability, readiness, and resource pressure.
32. **What is an error budget?** An SLO leaves an allowed quantity of bad events. Shipyard gates on observations, and does not implement a long-window burn-rate system.
33. **How does incident handling work?** Detection creates a record with the symptoms and recovery action. An operator can acknowledge it, verify a recovery, and review the timeline.
34. **What does automatic rollback restore?** The previous observed workload snapshot, including version, readiness, and slot. The failed rollback fixture requires operator recovery.
35. **What did the real rollback prove?** The bad Pod failed readiness with HTTP 503. Kubernetes kept two prior replicas ready and restored v2 after undo in 487 ms in that lab run.
36. **What do the DORA-style metrics cover?** Frequency, change lead time, change failure rate, and recovery use session records. They do not represent a production team’s delivery performance.
37. **How are state transitions enforced?** Each release action uses the transition map in `runtime.ts` and emits an event. Terminal states remain immutable; retries use fresh IDs.
38. **How is idempotency handled?** Duplicate starts on an active release return safely and repeated cancellation stops immediately. A manual rollback requires the targeted release to still be active.
39. **How are concurrent operations handled?** The runtime allows one active release per environment and locks reconciliation against it. Different environments can advance independently.
40. **How does restart recovery work?** The browser persists a versioned stage cursor and validates active state before resuming. Approval stays paused and cancelled runs stay terminal.
41. **What is the portability trade-off?** The HTTP workload contract is portable. Cloud identity, ingress, and logging require provider-specific configuration.
42. **How would you deploy multi-region?** Add independent health-gated region rollouts, a global routing decision, and shared artifact replication. The reference configs model single-region workloads.
43. **How would you handle disaster recovery?** Back up authoritative state and artifact metadata and test recovery independently of deployment. Shipyard’s browser export is an operational demo, not a service backup.
44. **What are RTO and RPO?** RTO is the targeted time to recover service. RPO is the maximum acceptable data loss window. The lab measured rollback time only.
45. **Where are the scale limits?** This runtime bounds releases, events, replicas and retry attempts. A production implementation needs persistent transactions, workers, and tenant-aware controls.
46. **What did the benchmark measure?** CPU-time-scale engine calls and wall time in one Node process with independent sessions. Browser pacing and real k3d timings are separate experiments.
47. **Why is browser approval not a security boundary?** The person controlling the browser can alter local state. Production needs backend identity, authorization, and review logs.
48. **What would you change for production?** Use verified artifact attestations and signed provenance, a trusted controller and persistence, pluggable metrics windows, role-based approval, and deployment admission policies.
