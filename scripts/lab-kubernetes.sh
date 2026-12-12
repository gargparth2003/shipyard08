#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
cluster=shipyard08-lab
namespace=shipyard08-lab
work="$(mktemp -d)"
export KUBECONFIG="$work/kubeconfig"
created=0
forward_pid=
cleanup() {
  if [ -n "$forward_pid" ]; then kill "$forward_pid" 2>/dev/null || true; fi
  if [ "$created" -eq 1 ]; then k3d cluster delete "$cluster"; fi
  rm -f "$work/kubeconfig" "$work/forward.log"
  rmdir "$work"
}
trap cleanup EXIT
if k3d cluster list -o json | jq -e --arg name "$cluster" '.[] | select(.name == $name)' >/dev/null; then
  echo "Dedicated cluster already exists. Resolve ownership before running this lab." >&2
  exit 1
fi
for version in v1 v2 unhealthy; do docker image inspect "shipyard08/sample-api:$version" >/dev/null; done
api_port="$(node -e 'const server = require("node:net").createServer(); server.listen(0, "127.0.0.1", () => { console.log(server.address().port); server.close() })')"
k3d cluster create "$cluster" --servers 1 --agents 0 --no-lb --api-port "127.0.0.1:$api_port" --kubeconfig-update-default=false --kubeconfig-switch-context=false --wait --timeout 100s --k3s-arg '--disable=traefik,servicelb@server:0'
created=1
k3d kubeconfig get "$cluster" > "$KUBECONFIG"
[ "$(kubectl config current-context)" = "k3d-$cluster" ]
case "$(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}')" in
  https://127.0.0.1:*) ;;
  *) echo "Unexpected API bind address." >&2; exit 1 ;;
esac
kubectl cluster-info
kubectl create namespace "$namespace"
k3d image import -c "$cluster" shipyard08/sample-api:v1 shipyard08/sample-api:v2 shipyard08/sample-api:unhealthy
helm lint infra/helm/sample-api
helm upgrade --install sample-api infra/helm/sample-api -n "$namespace" --wait --timeout 100s
k() { kubectl -n "$namespace" "$@"; }
probe() {
  forward_pid=
  : > "$work/forward.log"
  k port-forward --address 127.0.0.1 service/sample-api :8080 > "$work/forward.log" 2>&1 &
  forward_pid=$!
  local port=''
  for _ in {1..40}; do
    port="$(awk '/Forwarding from 127.0.0.1/{split($3, a, ":"); print a[2]; exit}' "$work/forward.log")"
    [ -z "$port" ] || break
    sleep .2
  done
  [ -n "$port" ]
  local health
  health="$(curl -fsS --max-time 5 "http://127.0.0.1:$port/readyz")"
  printf '%s\n' "$health"
  printf '%s\n' "$health" | jq -e --arg version "$1" '.version == $version and .status == "ready"' >/dev/null
  kill "$forward_pid"
  wait "$forward_pid" 2>/dev/null || true
  forward_pid=
}
epoch_ms() { node -e 'console.log(Date.now())'; }
probe v1
started="$(epoch_ms)"
k set image deployment/sample-api sample-api=shipyard08/sample-api:v2
k rollout status deployment/sample-api --timeout=90s
echo "Healthy v2 rollout ms: $(( $(epoch_ms) - started ))"
probe v2
k set image deployment/sample-api sample-api=shipyard08/sample-api:unhealthy
if k rollout status deployment/sample-api --timeout=18s; then
  echo 'Unhealthy image unexpectedly passed readiness' >&2
  exit 1
fi
k get events --field-selector reason=Unhealthy
k get pods -o wide
started="$(epoch_ms)"
k rollout undo deployment/sample-api
k rollout status deployment/sample-api --timeout=90s
echo "Rollback to v2 ms: $(( $(epoch_ms) - started ))"
probe v2
k get deployment sample-api
for path in gitops/environments/*; do kubectl kustomize "$path" >/dev/null; done
echo 'Kubernetes lab verified v1, v2, unhealthy readiness, and restored v2.'
