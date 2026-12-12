# Release engine

Create a draft to reserve the version, source, strategy, environment, and policy. Validate and execute explicitly or create and execute in one step. The transition map in `runtime.ts` records every state change. The stage cursor acts as a resumable checkpoint. Only one active release can hold an environment, so cancellation and rollback cannot race another rollout in that environment.

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Validating
    Validating --> Building
    Building --> Testing
    Testing --> Scanning
    Scanning --> Deploying
    Scanning --> Failed
    Deploying --> Verifying
    Deploying --> RollingBack
    Verifying --> AwaitingApproval
    AwaitingApproval --> Promoting
    AwaitingApproval --> Cancelled
    Verifying --> Promoting
    Promoting --> Completed
    RollingBack --> RolledBack
    RollingBack --> Failed
```

Each stage has status, dependency, input, output, and elapsed execution time. A denial skips pending downstream stages. Rejection or cancellation retains previous traffic. A retry creates a separately identified draft, with at most three attempts.

Promotion reuses the original version, commit, and digest. Production requires a completed staging release with the same artifact and explicit approval. Manual rollback is available for the active completed release with a healthy predecessor.
