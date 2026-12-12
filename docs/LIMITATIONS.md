# Limitations

- The static application simulates environment mutations and health. Pipeline artifacts are deterministic fixture identifiers. Real container images are built in the lab or CI.
- Browser session persistence is bounded to 100 releases and 800 structured events. Refresh resumes eligible runs, and closing the browser session may remove state. Export preserves the session for re-import.
- The single sample application demonstrates policies and recovery. Multi-user permissions, signed provenance, admission enforcement, out-of-band reconciliation, and durable operator audit would require a trusted control plane.
- The Kubernetes lab exercises one local node and the rolling strategy. Canary and blue-green routing are demonstrated in the browser engine.
- AWS, Azure, and GCP references were structurally validated. They have no measured cloud availability, security posture, runtime behavior, or operational cost.
- Browser testing covers Chromium. Automated axe coverage and Lighthouse are snapshots of the tested routes and dialogs.
