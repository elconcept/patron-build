#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
out=build-output
tag=$(cat "$out/tag")
if [[ -f "$out/already-current" ]]; then exit 0; fi
: "${DOCKERHUB_USERNAME:?missing registry namespace}"
repo=${SOURCE_REPOSITORY:-elconcept/patron-build}
# Public corresponding source must be available before the public images.
if ! gh release view "$tag" --repo "$repo" >/dev/null 2>&1; then
  gh release create "$tag" "$out/corresponding-source.tar.gz" "$out/sources.lock" --repo "$repo" --target "$(git rev-parse HEAD)" --title "Patron build $tag" --notes "Unofficial build from the public upstream revisions in sources.lock."
fi
for image in patron-backend patron-frontend; do
  docker push "$DOCKERHUB_USERNAME/$image:$tag"
done
for image in patron-backend patron-frontend; do
  docker tag "$DOCKERHUB_USERNAME/$image:$tag" "$DOCKERHUB_USERNAME/$image:latest"
  docker push "$DOCKERHUB_USERNAME/$image:latest"
done
echo "Published both images: $tag"
