#!/usr/bin/env bash
# All credentials below are synthetic. No external ports, networks or mounts.
set -euo pipefail

containers=()
cleanup() {
  if (( ${#containers[@]} )); then
    docker rm -f "${containers[@]}" >/dev/null
  fi
}
trap cleanup EXIT
isolated=(docker run --pull never --network none --cap-drop=ALL --security-opt=no-new-privileges)
server=(-e PATRON_HOST=0.0.0.0 -e PATRON_DB_BACKEND=supabase -e SUPABASE_URL=http://127.0.0.1:8000
  -e SUPABASE_SECRET_KEY=synthetic-admin -e PATRON_STORAGE=r2 -e R2_ENDPOINT_URL=http://127.0.0.1:8000
  -e R2_BUCKET_NAME=patron -e R2_ACCESS_KEY_ID=synthetic-access -e R2_SECRET_ACCESS_KEY=synthetic-secret)

mode=both
backend=patron-backend:latest
frontend=patron-frontend:latest
if [[ $# == 0 ]]; then
  mode=both
elif [[ $# == 2 && "$1" != --* ]]; then
  backend="$1"
  frontend="$2"
  mode=both
elif [[ $# == 1 && "$1" == --backend ]]; then
  mode=backend
elif [[ $# == 2 && "$1" == --backend ]]; then
  mode=backend
  backend="$2"
elif [[ $# == 1 && "$1" == --frontend ]]; then
  mode=frontend
elif [[ $# == 2 && "$1" == --frontend ]]; then
  mode=frontend
  frontend="$2"
else
  exit 1
fi

catalog=gpt-ci,claude-ci,gemini-ci,openrouter/vendor/ci

wait_for_http() {
  local container=$1 check=$2
  for _ in {1..45}; do
    if docker exec "$container" node -e "$check" >/dev/null 2>&1; then return; fi
    [[ $(docker inspect --format '{{.State.Running}}' "$container") == true ]] || break
    sleep 1
  done
  echo 'Image failed its HTTP check.' >&2
  exit 1
}

check_common() {
  local service="$1"
  [[ $(docker image inspect --format '{{.Config.User}}' "$service") == patron ]]
  "${isolated[@]}" --rm --entrypoint node "$service" -e '
    const assert = require("node:assert/strict");
    assert.equal(process.getuid(),1100);
    for (const name of ["SUPABASE_SECRET_KEY","R2_SECRET_ACCESS_KEY","DOCKERHUB_TOKEN","AZURE_DOCUMENT_ENDPOINT","AZURE_DOCUMENT_KEY","PATRON_MODELS","PATRON_DEFAULT_MODEL"])
      assert.equal(process.env[name],undefined);
    for (const path of ["/backend/src/lib/builtinWorkflows.ts","/app/.patron-workflows.input","/app/.env","/app/.env.docker"])
      assert.ok(!require("node:fs").existsSync(path));
  '
}

if [[ "$mode" == both || "$mode" == frontend ]]; then
  check_common "$frontend"
  front=$("${isolated[@]}" -d -e SUPABASE_SECRET_KEY=synthetic-admin "$frontend")
  containers+=("$front")
  wait_for_http "$front" 'fetch("http://127.0.0.1:3000/", {signal:AbortSignal.timeout(3000)}).then(r => {
    if (!r.ok || !r.headers.get("content-security-policy")?.includes("connect-src")) process.exit(1);
  })'
  echo 'Frontend HTTP and CSP OK'
fi

if [[ "$mode" == both || "$mode" == backend ]]; then
  check_common "$backend"
  for models in '' "$catalog" 'gpt-second,ollama/local:7b'; do
    chat=''
    if [[ "$models" == "$catalog" ]]; then chat=gemini-ci; fi
    if [[ "$models" == gpt-second,* ]]; then chat=ollama/local:7b; fi
    back=$("${isolated[@]}" -d "${server[@]}" -e "PATRON_MODELS=$models" -e "PATRON_DEFAULT_MODEL=$chat" "$backend")
    containers+=("$back")
    wait_for_http "$back" 'fetch("http://127.0.0.1:3001/health", {signal:AbortSignal.timeout(3000)})
      .then(r => r.json()).then(data => {if (data.ok !== true) process.exit(1)})'
    timeout 60s docker exec -i "$back" node - < tests/image/services.cjs
  done
fi

for id in "${containers[@]}"; do
  logs=$(docker logs "$id" 2>&1)
  if [[ "$logs" == *synthetic-* ]]; then echo 'Synthetic credential in image logs' >&2; exit 1; fi
done

if [[ "$mode" == both || "$mode" == backend ]]; then
  timeout 90s "${isolated[@]}" --rm --init -i -e "PATRON_MODELS=$catalog" \
    --entrypoint node "$backend" - < tests/image/providers.cjs
  timeout 90s "${isolated[@]}" --rm --init -i "${server[@]}" \
    --entrypoint node "$backend" - < tests/image/mcp.cjs
  timeout 150s "${isolated[@]}" --rm --init -i "${server[@]}" \
    --entrypoint node "$backend" - --require-ready < runtime/probe.cjs
fi
