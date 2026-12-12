# Three-minute demo

1. Open Overview and run the healthy rolling release. Inspect the actual stage outcomes and candidate replica changes.
2. Run the canary rollback preset. Show the accepted 5% sample, the failed 10% observation, and the restored revision in Events.
3. Run blue-green promotion. Point out the verified candidate and zero live traffic while the approval waits. Confirm approval and inspect the final full-traffic step.
4. Run security gate rejection. Inspect the mandatory rule, remediation, and skipped Deploy stage.
5. Open Infrastructure → GitOps. Inject configuration drift, inspect the proposed diff, and apply synchronization.
6. Open Operations to show incident events and recovery. Open Pipelines to show the linked engineering CI evidence.
7. Close with the local k3d transcript and the portfolio case study. Clarify that only the local lab used Kubernetes, and cloud IaC was validated without provisioning.

Use the [social preview](../../public/social-preview.png) for the launch post.
