<img src="public/shipyard.svg" width="52" alt="Shipyard logo">

# Shipyard / 08

**Build. Deploy. Observe. Recover.**

A cloud-native release engineering control plane by Parth Garg. Shipyard exercises the decisions between a Git commit and a healthy workload. Run a release, inspect the policy and health decisions, and see how the previous revision is restored when a candidate fails.

[Live demo](https://shipyard08.vercel.app) · [Portfolio case study](https://parthgarg.vercel.app/projects/shipyard08) · [Repository automation](https://github.com/gargparth2003/shipyard08/actions) · [Architecture](docs/ARCHITECTURE.md) · [Local lab](docs/LOCAL_KUBERNETES_LAB.md) · [Acceptance ledger](docs/ACCEPTANCE.md)

![The Shipyard overview showing environment readiness and session-derived release history](docs/evidence/screenshots/overview.png)

## Run

Use Node.js 22.12 or newer. CI uses Node.js 24.

```sh
npm ci
npm run dev
```

Run `npx playwright install chromium` once, then `npm run verify` to lint, test, build and exercise the production bundle in Chromium. `npm run build` outputs `dist/`. See [deployment instructions](docs/DEPLOYMENT.md) for hosting and evidence capture.

## What to try

| Scenario | Observe |
| --- | --- |
| Healthy rolling release | Bounded replica replacements followed by a completed pipeline |
| Canary rollback | A 5% traffic step passes, the 10% step fails, and the prior revision is restored |
| Blue-green promotion | Candidate verification and explicit approval before full traffic switches |
| Security gate rejection | Mandatory policy denial, remediation, and skipped downstream steps |
| GitOps drift | Field-level replica, image, resource, or configuration drift and controlled reconciliation |

[Release form](docs/evidence/screenshots/release-creation.png) · [Rolling rollout](docs/evidence/screenshots/rolling-execution.png) · [Canary rollback](docs/evidence/screenshots/canary-rollback.png) · [Blue-green approval](docs/evidence/screenshots/blue-green-promotion.png) · [GitOps diff](docs/evidence/screenshots/gitops-drift.png) · [Incident timeline](docs/evidence/screenshots/incident-timeline.png) · [Pipelines](docs/evidence/screenshots/pipelines.png) · [Mobile](docs/evidence/screenshots/mobile.png)

```mermaid
flowchart LR
  UI[Five console views] --> Engine[Release engine]
  Engine --> Gates[Policy and health gates]
  Engine --> Workload[Simulated workload revisions]
  Workload --> GitOps[Desired state reconciliation]
  Gates --> Events[Run and incident events]
  GitOps --> Events
  Events --> Session[Browser session storage]
  Lab[Docker and k3d lab] --> Sample[Real sample-api]
```

## Engineering evidence

- The k3d lab measured a **3.885 s** healthy v2 rollout and **302 ms** rollback after an unhealthy fixture returned HTTP 503. Service checks verified v1, v2, and the restored v2. [Command transcript](docs/evidence/kubernetes-lab.txt)
- Docker built the three fixture images. The running v1 container passed readiness and version checks and ran as UID 10001. [Docker evidence](docs/evidence/docker-lab.txt)
- Terraform formatting and validation passed for AWS, Azure, and GCP reference configurations. Helm and Kubernetes behavior were exercised in the local lab. [Terraform evidence](docs/evidence/terraform-validation.txt)
- The verification workflow runs builds, tests, browser and accessibility coverage, security scans, and infrastructure checks. The verified run passed all three jobs. [Hosted run](https://github.com/gargparth2003/shipyard08/actions/runs/49023598011) · [Workflow](.github/workflows/verification.yml)
- The pure-engine benchmark ran 10, 100, and 500 releases. [Benchmark conditions and measurements](docs/BENCHMARKS.md)

## Boundaries

The public console simulates pipeline stages, Kubernetes state, artifact identities, and request samples. Browser session telemetry reports the simulation dataset. The Docker and Kubernetes lab runs real workloads locally. AWS, Azure, and GCP configurations are reference-only. See [limitations](docs/LIMITATIONS.md), [security](SECURITY.md), and the [threat model](docs/THREAT_MODEL.md).

Designed & engineered by Parth Garg with AI-assisted implementation and verification. [GitHub](https://github.com/gargparth2003) · [Portfolio](https://parthgarg.vercel.app)

MIT licensed.
