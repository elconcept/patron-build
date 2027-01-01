#!/usr/bin/env bash
# Run upstream suites outside image build contexts, with no host credentials.
set -euo pipefail

mode="${1:-}"
shard="${2:-}"

[[ $# -le 2 ]] || exit 1
case "$mode" in
  backend|frontend|'') ;;
  *) exit 1 ;;
esac

if [[ "$mode" == backend && -n "$shard" ]]; then
  [[ "$shard" =~ ^[1-9]/[1-9]$ ]] || exit 1
  IFS=/ read -r k n <<<"$shard"
  (( k <= n )) || exit 1
elif [[ -n "$shard" ]]; then
  exit 1
fi

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
node tools/guard.mjs "$work/patron"

run_suite() {
  local app="$1" shard_arg="${2:-}" image=node:22-bookworm-slim
  if [[ "$app" == frontend ]]; then image=node:20-bookworm-slim; fi
  local base=(docker run --rm --init --user "$(id -u):$(id -g)" --cap-drop=ALL
    --security-opt=no-new-privileges -e HOME=/tmp
    --mount "type=bind,src=$work/patron,dst=/project" -w "/project/$app")
  local install_opts=()
  if [[ -n "${PATRON_NPM_CACHE_DIR:-}" && -d "$PATRON_NPM_CACHE_DIR" && ! -L "$PATRON_NPM_CACHE_DIR" ]]; then
    install_opts=(--mount "type=bind,src=$PATRON_NPM_CACHE_DIR,dst=/tmp/.npm" -e npm_config_cache=/tmp/.npm)
  fi
  "${base[@]}" "${install_opts[@]}" "$image" sh -ec 'npm ci || npm ci'
  "${base[@]}" --network none "$image" sh -ec '
    ./node_modules/.bin/tsc --noEmit
    if [ "$1" = frontend ]; then ./node_modules/.bin/eslint .; fi
    if [ -n "$2" ]; then
      npm test -- --maxWorkers=2 --shard="$2" --reporter=default --reporter=json --outputFile=vitest-results.json
    else
      npm test -- --maxWorkers=2 --reporter=default --reporter=json --outputFile=vitest-results.json
    fi
    node ../scripts/ci/assert-vitest-count.mjs vitest-results.json --min 1
  ' sh "$app" "$shard_arg"

  if [[ "$app" == frontend ]]; then
    # Project-owned integration test, mounted separately after the unmodified
    # upstream suites. It never enters the submodule or Docker build contexts.
    test ! -e "$work/patron/frontend/src/patron-build-catalog.test.tsx"
    "${base[@]}" --network none \
      --mount "type=bind,src=$PWD/tests/frontend/catalog.test.tsx,dst=/project/frontend/src/patron-build-catalog.test.tsx,readonly" \
      "$image" sh -ec '
        npm test -- src/patron-build-catalog.test.tsx --reporter=default --reporter=json --outputFile=catalog-results.json
        node ../scripts/ci/assert-vitest-count.mjs catalog-results.json --min 1
      '
  fi
}

if [[ -z "$mode" ]]; then
  run_suite backend
  run_suite frontend
elif [[ "$mode" == backend ]]; then
  run_suite backend "$shard"
else
  run_suite frontend
fi
