# DevSecOps

The browser evaluates workload policy fixtures before packaging or deploying. Findings identify the rule, decision, and remediation. The security rejection demo deliberately enables privileged execution and a synthetic critical finding.

Engineering CI uses npm audit, Gitleaks history scanning, Trivy configuration and image scans, an SBOM, manifest checks, and browser tests. Configuration findings for unapplied cloud references are captured separately. The sample image and Dockerfile are checked as runnable artifacts.

See [npm audit](evidence/npm-audit.json), [SBOM](evidence/sbom.cdx.json), and the [workflow](../.github/workflows/verification.yml). Current result and residual-risk summaries are in the [acceptance ledger](ACCEPTANCE.md).

## Container and configuration scan

Trivy 0.77.0 found 22 high and six medium findings in the npm toolchain bundled into the first Node Alpine runtime. The hardened multi-stage image copies the Node executable and omits npm, reducing the image from 167.2 MB to 140.6 MB. The arm64 runtime rescan returned zero findings. The Kubernetes Pod now runs as UID and GID 10001.

The AWS reference load balancer now uses private subnets, and GCP subnet flow logging is enabled. The final configuration scan reported four medium and five low findings. Three medium results repeat the use of locally loaded images without a registry hostname across the Helm, manifest, and GitOps copies. The remaining medium result requests AWS VPC flow logs. Low findings cover the AWS reference encryption keys and the unqualified namespace in reusable manifests. The real lab installed into its dedicated namespace.

- [Initial image findings](evidence/trivy-image-initial.json)
- [Final image scan](evidence/trivy-image.json)
- [Final configuration findings](evidence/trivy-config.json)
