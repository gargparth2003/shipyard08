# Architecture

Shipyard is a static web application with a shared TypeScript runtime. React renders five views. The controller dispatches validated commands and advances eligible pipelines every 150 ms. A native browser dialog shows release, policy, or incident evidence. Asset requests and CI evidence use the deployed origin.

```mermaid
flowchart TD
    React --> Commands
    Commands --> Engine
    Engine --> Policies
    Engine --> Strategies
    Engine --> Reconciliation
    Strategies --> Health
    Reconciliation --> Workloads
    Engine --> Events
    Events --> Session
    Workloads --> Session
    Session --> React
```

`src/engine/model.ts` defines bounded schemas. `runtime.ts` joins the lifecycle, reconciliation, and incident actions. `strategies.ts` builds rollout steps and evaluates health. `policy.ts` validates synthetic workloads and calculates deterministic artifact identities. `storage.ts` owns versioned session input and metrics.

The real sample API is a separate Node HTTP process with liveness and readiness routes. Helm renders its local Kubernetes Deployment and Service. The reference cloud directories use the same sample API contract.
