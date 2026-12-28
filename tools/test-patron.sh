#!/usr/bin/env bash
# Run upstream suites outside image build contexts, with no host credentials.
set -euo pipefail

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
node tools/guard.mjs "$work/patron"
for app in backend frontend; do
  image=node:22-bookworm-slim
  if [[ "$app" == frontend ]]; then image=node:20-bookworm-slim; fi
  isolated=(docker run --rm --init --user "$(id -u):$(id -g)" --cap-drop=ALL
    --security-opt=no-new-privileges -e HOME=/tmp
    --mount "type=bind,src=$work/patron,dst=/project" -w "/project/$app")
  "${isolated[@]}" "$image" sh -ec 'npm ci || npm ci'
  "${isolated[@]}" --network none "$image" sh -ec '
    ./node_modules/.bin/tsc --noEmit
    if [ "$1" = frontend ]; then ./node_modules/.bin/eslint .; fi
    npm test -- --maxWorkers=2 --reporter=default --reporter=json --outputFile=vitest-results.json
    node ../scripts/ci/assert-vitest-count.mjs vitest-results.json --min 1
  ' sh "$app"
done

# Project-owned integration test, mounted separately after the unmodified
# upstream suites. It never enters the submodule or Docker build contexts.
test ! -e "$work/patron/frontend/src/patron-build-catalog.test.tsx"
"${isolated[@]}" --network none \
  --mount "type=bind,src=$PWD/tests/frontend/catalog.test.tsx,dst=/project/frontend/src/patron-build-catalog.test.tsx,readonly" \
  "$image" sh -ec '
    npm test -- src/patron-build-catalog.test.tsx --reporter=default --reporter=json --outputFile=catalog-results.json
    node ../scripts/ci/assert-vitest-count.mjs catalog-results.json --min 1
  '
