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

# If both current registry tags are already identical to this pair, avoid a daily rebuild.
if [[ ${PUBLISH_IMAGES:-} == true ]]; then
  same_tag() {
    local image=$1 a b
    a=$(docker manifest inspect "$namespace/patron:$image-$tag" 2>/dev/null) || return 1
    b=$(docker manifest inspect "$namespace/patron:$image-latest" 2>/dev/null) || return 1
    [[ "$a" == "$b" ]]
  }
  if same_tag backend && same_tag frontend; then
    echo "Both registry images already current: $tag"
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
# Patch only the temporary web checkout; fail before expensive Docker builds on drift.
node "$root/scripts/configure-web-origin.mjs" "$work/patron"
node --experimental-vm-modules "$root/scripts/verify-web-origin.mjs" "$work/patron"
node "$root/scripts/configure-web-auth.mjs" "$work/patron"
node --experimental-vm-modules "$root/scripts/verify-web-auth.mjs" "$work/patron"
node "$root/scripts/configure-model-catalog.mjs" "$work/patron"
node --experimental-vm-modules "$root/scripts/verify-model-catalog.mjs" "$work/patron"
node "$root/scripts/configure-ocr.mjs" "$work/patron"
node "$root/scripts/configure-storage.mjs" "$work/patron"
node "$root/scripts/configure-server-retrieval.mjs" "$work/patron"
node "$root/scripts/configure-audit-timestamps.mjs" "$work/patron"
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
# Apply the explicitly scoped, runtime provider URL compatibility patch.
node "$root/scripts/configure-provider-urls.mjs" "$work/patron"
node "$root/scripts/configure-provider-compat.mjs" "$work/patron"
node --experimental-vm-modules "$root/scripts/verify-provider-routing.mjs" "$work/patron"
# Include upstream notices in the images.
for repo in "${repos[@]:1}"; do
  short=${repo#mcp-}
  for license in LICENSE LICENSE.md NOTICE; do
    if [[ -f "$work/$repo/$license" ]]; then
      cp "$work/$repo/$license" "$work/patron/backend/mcp-bundled/$short/$license"
    fi
  done
done
bash "$root/scripts/prepare-dockerfiles.sh" "$work/patron"
node "$root/scripts/configure-ocr-runtime.mjs" "$work/patron"
labels=(--label "org.opencontainers.image.source=https://github.com/matematicsolutions/patron" --label "org.opencontainers.image.revision=$patron_sha" --label "org.opencontainers.image.version=$tag" --label "org.opencontainers.image.licenses=AGPL-3.0-only" --label "org.opencontainers.image.url=$source_url")
docker build --platform linux/amd64 "${labels[@]}" -f "$work/patron/backend/Dockerfile.build" -t "$backend" "$work/patron/backend"
docker build --platform linux/amd64 "${labels[@]}" -f "$work/patron/frontend/Dockerfile.build" --build-arg "NEXT_PUBLIC_API_BASE_URL=$api" --build-arg "NEXT_PUBLIC_SUPABASE_URL=$supabase" --build-arg "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY=$anon" -t "$frontend" "$work/patron"
# Verify runtime entry points, bundled connector manifests and Node's SQLite support.
docker run --rm --entrypoint node "$backend" -e 'const fs=require("node:fs");const m=require("./mcp-servers.json");if(m.length!==7||!fs.existsSync("dist/index.js")||m.some(x=>!fs.existsSync(x.args[0])))process.exit(1);require("node:sqlite")'
docker run --rm --mount "type=bind,src=$root/scripts/smoke-ocr.mjs,dst=/tmp/smoke-ocr.mjs,readonly" --entrypoint node "$backend" /tmp/smoke-ocr.mjs /app
docker run --rm --entrypoint node "$frontend" -e 'const f=require("node:fs");if(!f.existsSync("server.js")||!f.existsSync(".next/static"))process.exit(1)'
echo "Built both images: $tag"
