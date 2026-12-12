# Deployment strategies

| Strategy | Step behavior | Failure behavior |
| --- | --- | --- |
| Rolling | Add ready candidates within surge capacity and drain bounded old replicas. The plan preserves a minimum of the smaller of the old and new desired capacity, less max unavailable, with at least one ready replica. | Stop at the first failed candidate sample and restore the previous snapshot. |
| Blue-green | Verify the inactive slot at zero candidate traffic. Only after verification and configured approval does the candidate become active. | Retain the previous slot and its traffic. |
| Canary | Advance through strictly increasing configured traffic steps, defaulting to 5%, 10%, 25%, 50%, and 100%. Evaluate each limited step and a projected full-load fixture. | Stop increasing traffic and restore the previous revision. |

Health samples cover error rate, p95 latency, availability, candidate readiness, and CPU and memory pressure. The browser’s request counts and thresholds are deterministic fixtures. The rolling approval case verifies an isolated candidate before any rolling traffic when approval is required.
