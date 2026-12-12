#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
docker info --format 'Docker server {{.ServerVersion}} ({{.Architecture}})'
for version in v1 v2 unhealthy; do
  fixture=healthy
  [ "$version" != unhealthy ] || fixture=unhealthy
  docker build --progress=plain --build-arg "APP_VERSION=$version" --build-arg "FIXTURE=$fixture" -t "shipyard08/sample-api:$version" .
done
name="shipyard08-docker-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$name" --read-only --cap-drop ALL --security-opt no-new-privileges --memory 128m --cpus .25 -p 127.0.0.1::8080 shipyard08/sample-api:v1
port="$(docker port "$name" 8080/tcp | awk -F: 'NR==1{print $NF}')"
url="http://127.0.0.1:$port"
curl -fsS --retry 10 --retry-all-errors --retry-delay 1 --max-time 3 "$url/readyz"
version_response="$(curl -fsS --max-time 3 "$url/")"
printf '%s\n' "$version_response"
printf '%s\n' "$version_response" | jq -e '.version == "v1"' >/dev/null
docker exec "$name" id -u | awk '$1 == 10001 { print "Non-root runtime UID: " $1; verified=1 } END {exit !verified}'
docker image inspect shipyard08/sample-api:v1 --format 'Image ID {{.Id}}, size {{.Size}} bytes'
