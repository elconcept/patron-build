#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
out="$root/build-output"
mkdir -p "$out"
rm -f "$out/already-current" "$out/pair.json" "$out/operator-image.json" "$out/published-images.json" \
  "$out/registry-images.json" "$out/staged-images.json" "$out/postgres-release.json" \
  "$out/overlays.json" "$out/source-overlays.json" "$out/runtime-overlays.json"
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
operator="$namespace/patron:operator-$tag"
build_backend=true
build_frontend=true
build_operator=true
retained_mode=

read_image_file() {
  local probe
  probe=$(docker create --entrypoint /bin/true "$1") || return 1
  if ! docker cp "$probe:$2" "$3"; then
    docker rm "$probe" >/dev/null
    return 1
  fi
  docker rm "$probe" >/dev/null
}

verify_staged() {
  local role
  for role in backend frontend; do
    read_image_file "$namespace/patron:$role-$tag" /app/overlay-status.json "$work/$role-overlays.json"
    cmp -s "$out/overlays.json" "$work/$role-overlays.json" || {
      echo "Overlay report mismatch for $role; immutable images have been preserved." >&2
      return 1
    }
  done
  docker image inspect "$backend" "$frontend" "$operator" > "$out/staged-images.json"
  node "$root/overlay/docker/publish-state.mjs" verify-staged "$out"
}

if [[ ${PUBLISH_IMAGES:-} == true ]]; then
  node "$root/overlay/docker/publish-state.mjs" scan "$out"
  same_tag() {
    local image=$1 a b
    a=$(docker manifest inspect "$namespace/patron:$image-$tag" 2>/dev/null) || return 1
    b=$(docker manifest inspect "$namespace/patron:$image-latest" 2>/dev/null) || return 1
    [[ "$a" == "$b" ]]
  }
  backend_digest=$(jq -r '.backend // empty' "$out/registry-images.json")
  frontend_digest=$(jq -r '.frontend // empty' "$out/registry-images.json")
  operator_digest=$(jq -r '.operator // empty' "$out/registry-images.json")
  aliases_current=false
  if [[ -n $backend_digest && -n $frontend_digest && -n $operator_digest ]] && same_tag backend && same_tag frontend; then
    aliases_current=true
    # Even unchanged releases must inspect both retained image reports before
    # success. The lower already-current path preserves the no-build/no-push case.
  fi
  for role in backend frontend operator; do
    digest_variable="${role}_digest"
    retained_digest=${!digest_variable}
    [[ -n $retained_digest ]] || continue
    retained_ref="$namespace/patron@$retained_digest"
    docker pull "$retained_ref"
    docker tag "$retained_ref" "$namespace/patron:$role-$tag"
    printf -v "build_$role" false
    if [[ $role == backend ]]; then
      read_image_file "$backend" /app/patron-postgres-release.json "$out/postgres-release.json"
    fi
    if [[ $role != operator && -z $retained_mode ]]; then
      read_image_file "$namespace/patron:$role-$tag" /app/overlay-status.json "$work/retained-overlays.json"
      retained_mode=$(jq -r '.mode' "$work/retained-overlays.json")
      case "$retained_mode" in complete|partial|upstream-fallback) ;; *) exit 1 ;; esac
    fi
  done
  if [[ $build_backend == false && $build_frontend == false ]]; then
    cp "$work/retained-overlays.json" "$out/overlays.json"
    if [[ $build_operator == false && $aliases_current == true ]]; then
      verify_staged
      docker image inspect "$backend" "$frontend" "$operator" > "$out/published-images.json"
      node "$root/overlay/docker/publish-state.mjs" prepare "$out"
      touch "$out/already-current"
      node "$root/overlay/docker/release-guard.mjs" "$out"
      exit 0
    fi
  fi
fi

# Use only committed recipe files as the operator image context.
if [[ $build_operator == true ]]; then
  git archive "$recipe" | BUILDX_NO_DEFAULT_ATTESTATIONS=1 docker build --platform linux/amd64 \
  --label "org.opencontainers.image.source=https://github.com/$source_repo" \
  --label "org.opencontainers.image.revision=$recipe" \
  --label "org.opencontainers.image.version=$tag" --label io.patron.image.role=operator \
  -f deployment/patrom-stack/operator.Dockerfile -t "$operator" -
  docker run --rm --entrypoint sh "$operator" -ec '
  node -e "if (process.versions.node.split(\".\")[0] !== \"22\") process.exit(1)"
  docker --version
  docker compose version
  flock --version
'
fi

if [[ $build_backend == false && $build_frontend == false ]]; then
  verify_staged
  node "$root/overlay/docker/release-guard.mjs" "$out"
  exit 0
fi
export PATRON_BUILD_BACKEND="$build_backend" PATRON_BUILD_FRONTEND="$build_frontend"

write_fallback_report() {
  node --input-type=module - "$root" "$out" <<'JS'
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [root,out]=process.argv.slice(2);
const {sourceOverlays}=await import(pathToFileURL(path.join(root,'overlay/docker/overlays.mjs')));
fs.writeFileSync(path.join(out,'source-overlays.json'),JSON.stringify({schemaVersion:1,mode:'upstream-fallback',overlays:sourceOverlays.map(x=>({id:x.id,status:'skipped',reason:'candidate_build_failed',changedFiles:[]}))},null,2)+'\n');
JS
}

for repo in "${repos[@]}"; do
  sha=$(awk -v r="$repo" '$1==r{print $2}' "$out/sources.lock")
  git init -q "$work/$repo"
  git -C "$work/$repo" remote add origin "https://github.com/matematicsolutions/$repo.git"
  git -C "$work/$repo" fetch -q --depth=1 origin "$sha"
  git -C "$work/$repo" checkout -q --detach FETCH_HEAD
done
if [[ $build_backend == true ]]; then
  node "$root/overlay/docker/postgres.mjs" bundle "$work/patron" "$patron_sha" "$out/postgres-release.json"
fi
# Optional source overlays are transactional and never pin the upstream revision.
if [[ $retained_mode == upstream-fallback ]]; then
  write_fallback_report
else
  node "$root/overlay/docker/apply-overlays.mjs" "$work/patron" "$out/source-overlays.json"
fi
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
if [[ $retained_mode == upstream-fallback ]]; then
  bash "$root/overlay/docker/build-pair.sh" "$work/patron" "$root" "$out" "$namespace" "$tag" "$patron_sha" upstream-fallback
elif ! bash "$root/overlay/docker/build-pair.sh" "$work/patron" "$root" "$out" "$namespace" "$tag" "$patron_sha" overlays; then
  if [[ -n $retained_mode ]]; then
    echo "Retrying this incomplete release requires the retained overlay mode $retained_mode." >&2
    exit 1
  fi
  echo "::warning::Candidate build failed; retrying the same upstream revision without optional source overlays."
  # Only the disposable checkout is reset. Runtime data and repositories are untouched.
  git -C "$work/patron" reset --hard "$patron_sha"
  git -C "$work/patron" clean -fdx
  write_fallback_report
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
if [[ ${PUBLISH_IMAGES:-} == true ]]; then
  verify_staged
  node "$root/overlay/docker/release-guard.mjs" "$out"
fi
echo "Built the application image pair and operator image: $tag"
