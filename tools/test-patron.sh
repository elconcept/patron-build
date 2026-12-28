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
