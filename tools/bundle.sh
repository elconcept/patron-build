#!/usr/bin/env bash
# Populate only the two upstream bundle outputs in an approved throwaway copy.
set -euo pipefail

jobs="${PATRON_MCP_JOBS:-4}"
[[ "$jobs" =~ ^[1-8]$ ]] || { echo "PATRON_MCP_JOBS must be 1-8" >&2; exit 1; }

candidate=$(realpath -e "${1:?expected a prepared Patron checkout}")
verify_candidate() {
  node --input-type=module -e 'import {verifyChanges} from "./tools/guard.mjs"; verifyChanges(process.argv[1])' "$candidate"
}
verify_candidate
work=$(mktemp -d "$(dirname "$candidate")/mcp.XXXXXXXX")
all_pids=()
cleanup() {
  for pid in "${all_pids[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  rm -rf -- "$work"
}
trap cleanup EXIT
mkdir "$work/repos" "$work/output" "$work/logs"
node --input-type=module >"$work/refs" <<'JS'
import { connectors, readSources } from './tools/sources.mjs';
const {mcp} = readSources();
for (const name of connectors) console.log(name, mcp[name]);
JS

isolated=(docker run --rm --user "$(id -u):$(id -g)" --cap-drop=ALL
  --security-opt=no-new-privileges -e HOME=/tmp)

names=()
while read -r name sha; do
  names+=("$name")
  src="$work/repos/mcp-$name"
  printf 'Preparing mcp-%s at %s\n' "$name" "$sha"
  git init -q "$src"
  git -C "$src" fetch -q --no-tags --depth=1 "https://github.com/matematicsolutions/mcp-$name.git" "$sha"
  git -C "$src" -c core.hooksPath=/dev/null checkout --quiet --detach "$sha"
  [[ $(git -C "$src" rev-parse HEAD) == "$sha" ]]
done <"$work/refs"

# Build the seven pinned connectors concurrently with bounded parallelism.
active_pids=()
for name in "${names[@]}"; do
  src="$work/repos/mcp-$name"
  log="$work/logs/$name.log"
  (
    cache_mount=()
    if [[ -n "${PATRON_NPM_CACHE_DIR:-}" && -d "$PATRON_NPM_CACHE_DIR" && ! -L "$PATRON_NPM_CACHE_DIR" ]]; then
      cache_dir="$PATRON_NPM_CACHE_DIR/$name"
      mkdir -p "$cache_dir"
      cache_mount=(--mount "type=bind,src=$cache_dir,dst=/tmp/.npm" -e npm_config_cache=/tmp/.npm)
    fi
    # No host credentials, checkout, Docker socket or sibling repositories.
    "${isolated[@]}" "${cache_mount[@]}" --mount "type=bind,src=$src,dst=/src" -w /src \
      node:22-bookworm-slim sh -ec '
        npm install
        if [ "$1" = eu-compliance ]; then
          npm run fetch-corpus
          test "$(stat -c %s data/regulations.db)" -gt 1000000
        fi
        npm run build
      ' sh "$name"
  ) >"$log" 2>&1 &
  pid=$!
  all_pids+=("$pid")
  active_pids+=("$pid")
  while (( ${#active_pids[@]} >= jobs )); do
    wait -n 2>/dev/null || true
    remaining=()
    for p in "${active_pids[@]}"; do
      if kill -0 "$p" 2>/dev/null; then remaining+=("$p"); fi
    done
    active_pids=("${remaining[@]}")
  done
done

failed=0
for i in "${!all_pids[@]}"; do
  if ! wait "${all_pids[$i]}"; then
    failed=1
  fi
done
all_pids=()

for name in "${names[@]}"; do
  if (( failed )); then
    printf '=== mcp-%s ===\n' "$name" >&2
    cat "$work/logs/$name.log" >&2
  else
    cat "$work/logs/$name.log"
  fi
done
if (( failed )); then exit 1; fi

# Run the pinned Patron bundler with read-only inputs. Only the empty output
# directory is writable. Even symlinks in external packages resolve in isolation.
"${isolated[@]}" --network none \
  --mount "type=bind,src=$work/repos,dst=/repos,readonly" \
  --mount "type=bind,src=$work/output,dst=/build/backend" \
  --mount "type=bind,src=$candidate/scripts/bundle-mcp.cjs,dst=/build/scripts/bundle-mcp.cjs,readonly" \
  -e MCP_REPOS_DIR=/repos -w /build node:22-bookworm-slim sh -ec '
    node scripts/bundle-mcp.cjs --check
    node scripts/bundle-mcp.cjs
  '

node --input-type=module - "$work/output" <<'JS'
import assert from 'node:assert/strict';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { validateManifest } from './tools/manifest.mjs';
import { connectors } from './tools/sources.mjs';
const dir = process.argv[2];
const bundle = join(dir,'mcp-bundled');
const manifest = JSON.parse(readFileSync(join(dir,'mcp-servers.docker.json'),'utf8'));
validateManifest(manifest, connectors);
assert.deepEqual(readdirSync(bundle).sort(), [...connectors].sort());
for (const name of connectors) {
  const entry = lstatSync(join(bundle,name,'dist/index.js'));
  assert.ok(entry.isFile() && entry.size > 0, 'Missing MCP entry: ' + name);
}
const db = lstatSync(join(bundle, 'eu-compliance/data/regulations.db'));
assert.ok(db.isFile() && db.size > 1_000_000, 'Missing EU corpus');
JS
verify_candidate
mv "$work/output/mcp-bundled" "$work/output/mcp-servers.docker.json" "$candidate/backend/"
