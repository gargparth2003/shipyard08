# Operations runbook

1. Open the affected release or incident and note its release and pipeline IDs.
2. Inspect the first failed stage. A security denial requires a compliant configuration and a new run. A health failure provides measured synthetic samples and rollback evidence.
3. If the rollout restored a healthy revision, verify the environment’s active revision and ready replicas. Review the structured recovery event.
4. If the rollback fixture leaves the environment degraded, acknowledge the incident and use **Verify recovery** to restore the previous snapshot. If a configuration incident is open, the same action reconciles the approved desired state.
5. Review release and incident histories. Export the session before resetting it.

The default dataset includes six engine-generated sample runs. Operations aggregates sample and session runs together. The error chart uses observations for the selected environment and recent executions.
