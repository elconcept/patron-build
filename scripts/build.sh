#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
out="$root/build-output"
mkdir -p "$out"
: > "$out/sources.lock"
repos=(patron mcp-saos mcp-nsa mcp-isap mcp-krs mcp-eu-sparql mcp-eu-compliance mcp-eureka)
namespace=${DOCKERHUB_USERNAME:-patron-local}
api=${NEXT_PUBLIC_API_BASE_URL:-https://patron.invalid/backend}
supabase=${NEXT_PUBLIC_SUPABASE_URL:-https://patron.invalid}
anon=${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY:-sb_publishable_build_placeholder}
source_repo=${SOURCE_REPOSITORY:-elconcept/patron-build}
export SOURCE_REPOSITORY="$source_repo"
recipe=$(git rev-parse HEAD)
printf 'recipe %s\n' "$recipe" >> "$out/sources.lock"
for repo in "${repos[@]}"; do
  url="https://github.com/matematicsolutions/$repo.git"
  sha=$(git ls-remote "$url" HEAD | awk '{print $1}')
  [[ $sha =~ ^[0-9a-f]{40}$ ]]
  printf '%s %s\n' "$repo" "$sha" >> "$out/sources.lock"
done
# No raw browser configuration or credentials in the lock or source archive.
config_hash=$(printf '%s\0%s\0%s\0' "$api" "$supabase" "$anon" | sha256sum | cut -d' ' -f1)
printf 'public-frontend-config-sha256 %s\n' "$config_hash" >> "$out/sources.lock"
tag="sha-$(sha256sum "$out/sources.lock" | cut -c1-20)"
printf '%s\n' "$tag" > "$out/tag"
patron_sha=$(awk '$1=="patron"{print $2}' "$out/sources.lock")
backend="$namespace/patron:backend-$tag"
frontend="$namespace/patron:frontend-$tag"
source_url="https://github.com/$source_repo"

# If both current registry tags are already identical to this pair, avoid a rebuild.
if [[ ${PUBLISH_IMAGES:-} == true ]]; then
  same_tag() {
    local image=$1 a b
    a=$(docker manifest inspect "$namespace/patron:$image-$tag" 2>/dev/null) || return 1
    b=$(docker manifest inspect "$namespace/patron:$image-latest" 2>/dev/null) || return 1
    [[ "$a" == "$b" ]]
  }
  if same_tag backend && same_tag frontend; then
    echo "Both registry images already current: $tag"
    # A failed state publication after successful image pushes must be recoverable.
    # Usually the tiny public state can be reused; only a missing/stale state pulls images.
    if ! node "$root/overlay/docker/publish-state.mjs" reuse "$out"; then
      docker pull "$backend"
      docker pull "$frontend"
      docker image inspect "$backend" "$frontend" > "$out/published-images.json"
      probe=$(docker create --entrypoint /bin/true "$backend")
      if ! docker cp "$probe:/app/overlay-status.json" "$out/overlays.json"; then
        docker rm "$probe" >/dev/null
        exit 1
      fi
      docker rm "$probe" >/dev/null
      node "$root/overlay/docker/publish-state.mjs" prepare "$out"
    fi
    touch "$out/already-current"
    exit 0
  fi
fi
rm -f "$out/already-current"
for repo in "${repos[@]}"; do
  sha=$(awk -v r="$repo" '$1==r{print $2}' "$out/sources.lock")
  git init -q "$work/$repo"
  git -C "$work/$repo" remote add origin "https://github.com/matematicsolutions/$repo.git"
  git -C "$work/$repo" fetch -q --depth=1 origin "$sha"
  git -C "$work/$repo" checkout -q --detach FETCH_HEAD
done
# Optional source overlays are transactional and never pin the upstream revision.
node "$root/overlay/docker/apply-overlays.mjs" "$work/patron" "$out/source-overlays.json"
# Build native modules on the same Node major and Debian family as the runtime.
docker run --rm --platform linux/amd64 --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$work:/work" -w /work node:22-bookworm bash -ec '
  for repo in mcp-saos mcp-nsa mcp-isap mcp-krs mcp-eu-sparql mcp-eu-compliance mcp-eureka; do
    cd "/work/$repo"
    npm ci --no-audit --no-fund
    npm run build
    if [ "$repo" = mcp-eu-compliance ] && [ ! -s data/regulations.db ]; then
      npm run fetch-corpus
    fi
  done
  cd /work/patron
  node scripts/bundle-mcp.cjs --check
  node scripts/bundle-mcp.cjs
'
# Include upstream notices in the images.
for repo in "${repos[@]:1}"; do
  short=${repo#mcp-}
  for license in LICENSE LICENSE.md NOTICE; do
    if [[ -f "$work/$repo/$license" ]]; then
      cp "$work/$repo/$license" "$work/patron/backend/mcp-bundled/$short/$license"
    fi
  done
done
# These public build arguments remain outside the source lock except for their hash.
export NEXT_PUBLIC_API_BASE_URL="$api"
export NEXT_PUBLIC_SUPABASE_URL="$supabase"
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY="$anon"
export SOURCE_REPOSITORY="$source_repo"
if ! bash "$root/overlay/docker/build-pair.sh" "$work/patron" "$root" "$out" "$namespace" "$tag" "$patron_sha" overlays; then
  echo "::warning::Candidate build failed; retrying the same upstream revision without optional source overlays."
  # Only the disposable checkout is reset. Runtime data and repositories are untouched.
  git -C "$work/patron" reset --hard "$patron_sha"
  git -C "$work/patron" clean -fdx
  node --input-type=module - "$root" "$out" <<'JS'
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [root,out]=process.argv.slice(2);
const {sourceOverlays}=await import(pathToFileURL(path.join(root,'overlay/docker/overlays.mjs')));
fs.writeFileSync(path.join(out,'source-overlays.json'),JSON.stringify({schemaVersion:1,mode:'upstream-fallback',overlays:sourceOverlays.map(x=>({id:x.id,status:'skipped',reason:'candidate_build_failed',changedFiles:[]}))},null,2)+'\n');
JS
  docker run --rm --platform linux/amd64 --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$work:/work" -w /work/patron node:22-bookworm node scripts/bundle-mcp.cjs
  for repo in "${repos[@]:1}"; do
    short=${repo#mcp-}
    for license in LICENSE LICENSE.md NOTICE; do
      if [[ -f "$work/$repo/$license" ]]; then
        cp "$work/$repo/$license" "$work/patron/backend/mcp-bundled/$short/$license"
      fi
    done
  done
  bash "$root/overlay/docker/build-pair.sh" "$work/patron" "$root" "$out" "$namespace" "$tag" "$patron_sha" upstream-fallback
fi
echo "Built both images: $tag"
