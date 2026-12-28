#!/usr/bin/env bash
# Populate only the two upstream bundle outputs in an approved throwaway copy.
set -euo pipefail

candidate=$(realpath -e "${1:?expected a prepared Patron checkout}")
verify_candidate() {
  node --input-type=module -e 'import {verifyChanges} from "./tools/guard.mjs"; verifyChanges(process.argv[1])' "$candidate"
}
verify_candidate
work=$(mktemp -d "$(dirname "$candidate")/mcp.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/repos" "$work/output"
node --input-type=module >"$work/refs" <<'JS'
import { connectors, readSources } from './tools/sources.mjs';
const {mcp} = readSources();
for (const name of connectors) console.log(name, mcp[name]);
JS

isolated=(docker run --rm --user "$(id -u):$(id -g)" --cap-drop=ALL
  --security-opt=no-new-privileges -e HOME=/tmp)
while read -r name sha; do
  src="$work/repos/mcp-$name"
  printf 'Preparing mcp-%s at %s\n' "$name" "$sha"
  git init -q "$src"
  git -C "$src" fetch -q --no-tags --depth=1 "https://github.com/matematicsolutions/mcp-$name.git" "$sha"
  git -C "$src" -c core.hooksPath=/dev/null checkout --quiet --detach "$sha"
  [[ $(git -C "$src" rev-parse HEAD) == "$sha" ]]
  # No host credentials, checkout, Docker socket or sibling repositories.
  "${isolated[@]}" --mount "type=bind,src=$src,dst=/src" -w /src \
    node:22-bookworm-slim sh -ec '
      npm install
      if [ "$1" = eu-compliance ]; then
        npm run fetch-corpus
        test "$(stat -c %s data/regulations.db)" -gt 1000000
      fi
      npm run build
    ' sh "$name"
done <"$work/refs"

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
