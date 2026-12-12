# Local Kubernetes lab

Use Docker Desktop, k3d, Helm, kubectl, Node.js, curl, and jq. Plan for three local images and one single-node cluster. The scripts use loopback port bindings and preserve unrelated contexts.

```sh
npm run lab:docker
npm run lab:kubernetes
```

The Docker script builds v1, v2, and an unhealthy fixture and probes the v1 readiness and version endpoints. The Kubernetes script creates `shipyard08-lab` with a temporary kubeconfig, installs Helm chart resources in the matching namespace, imports the images, and port-forwards the Service for version checks. It switches to v2, attempts an unhealthy update, captures the failed readiness probe, rolls back, and checks the restored version. The temporary cluster is deleted on exit.

| Check | Observed result |
| --- | --- |
| Container health | `ready`, v1 |
| Runtime user | UID 10001 |
| Helm lint and install | Passed |
| Healthy rollout | v2, 2,291 ms |
| Unhealthy readiness | HTTP 503, new pod unready, two old pods ready |
| Rollback | v2, 487 ms |
| Final availability | 2 of 2 ready |

The measured durations span image-update or undo commands through rollout completion, with images already loaded. See the [Docker](evidence/docker-lab.txt) and [Kubernetes](evidence/kubernetes-lab.txt) transcripts.
