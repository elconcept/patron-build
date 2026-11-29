#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
out=build-output
tag=$(cat "$out/tag")
if [[ -f "$out/already-current" ]]; then exit 0; fi
: "${DOCKERHUB_USERNAME:?missing registry namespace}"
: "${DOCKERHUB_TOKEN:?missing registry token}"
image="$DOCKERHUB_USERNAME/patron"
# Private use only: do not publish to an implicitly created or public repository.
token=$(jq -n --arg identifier "$DOCKERHUB_USERNAME" --arg secret "$DOCKERHUB_TOKEN" '{identifier:$identifier,secret:$secret}' |
  curl -fsS -H 'Content-Type: application/json' --data-binary @- https://hub.docker.com/v2/auth/token | jq -er .access_token)
meta="https://hub.docker.com/v2/namespaces/$DOCKERHUB_USERNAME/repositories/patron"
curl -fsS -H "Authorization: Bearer $token" "$meta" | jq -e '.is_private == true' >/dev/null || {
  echo "Create the private Docker Hub repository $image before publishing. Refusing public upload." >&2
  exit 1
}
for unit in backend frontend; do
  docker push "$image:$unit-$tag"
done
for unit in backend frontend; do
  docker tag "$image:$unit-$tag" "$image:$unit-latest"
  docker push "$image:$unit-latest"
done
# This file stays inside the runner; only selected public provenance enters pair.json.
docker image inspect "$image:backend-$tag" "$image:frontend-$tag" > "$out/published-images.json"
node overlay/docker/publish-state.mjs prepare "$out"
echo "Published private image pair: $tag"
