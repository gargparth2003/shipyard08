# v1.0.0 acceptance

## Core application

| Requirement | Status | Evidence |
| --- | --- | --- |
| Original professional branding | PASSED | Original product mark, favicon, PG monogram, and screenshot-based social preview |
| Light-first interface | PASSED | Desktop and mobile screenshots |
| Five functional destinations | PASSED | Chromium route and workflow tests |
| Responsive shell | PASSED | Six viewport sizes from 360 to 1440 px and touch navigation |
| Release creation and execution | PASSED | Draft, execution, version history, and retry tests |
| Pipeline state transitions | PASSED | Runtime integration and Chromium stage inspections |
| Rolling update | PASSED | Replica-constraint tests and configured five-replica browser run |
| Blue-green deployment | PASSED | Active slot retained before approval and full traffic switched after |
| Canary deployment | PASSED | Limited traffic, per-step health checks, and terminal rollback |
| Health evaluation and automatic rollback | PASSED | Metric thresholds, rollback evidence, and restored snapshot |
| Approval and rejection | PASSED | Production approval and rejection interactions tested |
| Cancellation | PASSED | Cancelled pipeline cannot advance further |
| Environment promotion | PASSED | Same artifact identity through development, staging, and production |
| Release persistence | PASSED | Validated imports, reload, and resumable cursor |
| GitOps state comparison and drift | PASSED | Field-level comparison, four fixture types |
| Reconciliation | PASSED | Manual preview and sync, scoped auto-sync |
| Incident simulation | PASSED | Detection, acknowledgment, and operator recovery |
| Operational history | PASSED | Structured run events, incident records, and rollback history |
| Security policy decisions | PASSED | Denial, remediation, and downstream stage blocking |

## Engineering

| Requirement | Status | Evidence |
| --- | --- | --- |
| Unit and integration tests | PASSED | Vitest exercises strategy bounds, transitions, import, policy, and restoration |
| Browser journeys | PASSED | Playwright tested the expected release and recovery outcomes |
| Type checking and production build | PASSED | Strict TypeScript and Vite build |
| Accessibility checks | PASSED | Axe scanned five views and two modal workflows |
| Responsive verification | PASSED | Six requested widths |
| Lighthouse targets | PASSED | Isolated mobile lab run scored 100 performance and 100 accessibility |
| Actual dependency scan | PASSED | npm audit reported 0 findings |
| Secret scan | PASSED | Gitleaks working tree review and CI history gate |
| Image and infrastructure scanning | PASSED | Hardened image reported 0 findings. Reference residuals are tracked in DevSecOps. |
| Threat model | PASSED | [Threat model](THREAT_MODEL.md) |
| GitHub Actions configuration | PASSED | Build, tests, scan, SBOM, infra validation and release artifact workflow |
| Verified CI results | PASSED | [Application, security, and infrastructure jobs](https://github.com/gargparth2003/shipyard08/actions/runs/49023598011) |
| Terraform examples | PASSED | Three validated reference configurations |
| Kubernetes manifests and Helm chart | PASSED | Render and local install, probes, Service and rollback |
| Dockerfile and local lab | PASSED | Locally verified health and version |
| Local Kubernetes experiment | PASSED | Verified healthy rollout, HTTP 503 readiness failure, and v2 restoration |
| Reproducible benchmark | PASSED | 10, 100 and 500 versioned releases measured in a single Node process |

## Publication

| Requirement | Status | Evidence |
| --- | --- | --- |
| Public GitHub repository and confirmed source | PASSED | [gargparth2003/shipyard08](https://github.com/gargparth2003/shipyard08) |
| Eligible free public hosting | PASSED | [Public HTTPS alias](https://shipyard08.vercel.app) on verified Hobby plan |
| Public smoke tests | PASSED | 23 Chromium checks on the public HTTPS deployment, including the five routes, releases, rollback, and mobile |
| Existing portfolio case study | PASSED | [Public case study](https://parthgarg.vercel.app/projects/shipyard08) verified on mobile and desktop |
| Actual screenshots | PASSED | [Screenshots](evidence/screenshots/) |
| LinkedIn launch post and resume bullets | PASSED | [Launch package](launch/) |
| Mandatory cost | PASSED | INR 0 infrastructure spend. Cloud references remain unapplied. |

## Scope notes

- Optional backend, dark theme, Prometheus/Grafana, and OpenTelemetry instrumentation are NOT IMPLEMENTED. The browser runtime uses an in-tab session and the local sample API uses native HTTP.
- Paid or public cloud infrastructure and LinkedIn publishing are NOT APPLICABLE to this delivery. The launch post is a draft for Parth.
- Security scans describe method and date. The initial container had vulnerable npm toolchain packages. The final runtime strips that toolchain and is rescanned.
