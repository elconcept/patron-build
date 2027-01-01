#!/usr/bin/env bash
# Build exactly the two upstream Compose targets. Never start the stack.
set -euo pipefail

[[ $# -le 1 ]] || exit 1
mode="${1:-}"
case "$mode" in
  --backend|--frontend|'') ;;
  *) exit 1 ;;
esac

validate_cache_path() {
  local value="$1" label="$2"
  [[ "$value" =~ ^/[A-Za-z0-9._-]+/[A-Za-z0-9._/-]+$ && "$value" != *..* && "$value" != */ ]] || {
    printf '%s must be a safe nested absolute path\n' "$label" >&2
    exit 1
  }
}

if [[ -n "${PATRON_BUILD_CACHE_OUT:-}" ]]; then
  validate_cache_path "$PATRON_BUILD_CACHE_OUT" PATRON_BUILD_CACHE_OUT
fi
if [[ -n "${PATRON_BUILD_CACHE_IN:-}" ]]; then
  validate_cache_path "$PATRON_BUILD_CACHE_IN" PATRON_BUILD_CACHE_IN
fi
if [[ -n "${PATRON_BUILDX_BUILDER:-}" ]]; then
  [[ "$PATRON_BUILDX_BUILDER" =~ ^[A-Za-z0-9._-]+$ ]] || {
    echo "PATRON_BUILDX_BUILDER must match ^[A-Za-z0-9._-]+$" >&2
    exit 1
  }
fi

if [[ "$mode" != --backend ]]; then
  node --input-type=module -e 'import {publicConfig} from "./tools/public-config.mjs"; publicConfig(process.env)'
fi

if [[ -n "${PATRON_BUILD_CACHE_OUT:-}" ]]; then
  cache_parent=$(dirname "$PATRON_BUILD_CACHE_OUT")
  mkdir -p "$cache_parent"
  work=$(mktemp -d "$cache_parent/patron-build.XXXXXXXX")
else
  work=$(mktemp -d)
fi

moved_in=0
cleanup() {
  if (( moved_in )) && [[ -d "$work/cache-in" && ! -e "${PATRON_BUILD_CACHE_IN:-}" ]]; then
    mv "$work/cache-in" "$PATRON_BUILD_CACHE_IN" 2>/dev/null || true
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT

node tools/guard.mjs "$work/patron"
if [[ "$mode" != --frontend ]]; then
  bash tools/bundle.sh "$work/patron"
fi

write_cache_override() {
  local service="$1" out_rel="$2" in_rel="$3" target="$4"
  {
    printf 'services:\n'
    printf '  %s:\n' "$service"
    printf '    build:\n'
    printf '      cache_to:\n'
    printf '        - "type=local,dest=%s,mode=max"\n' "$out_rel"
    if [[ -n "$in_rel" && -f "$work/$in_rel/index.json" ]]; then
      printf '      cache_from:\n'
      printf '        - "type=local,src=%s"\n' "$in_rel"
    fi
  } >"$target"
}

targets=(backend frontend)
smoke_args=()
if [[ "$mode" == --backend ]]; then
  targets=(backend)
  smoke_args=(--backend)
elif [[ "$mode" == --frontend ]]; then
  targets=(frontend)
  smoke_args=(--frontend)
fi

if [[ -n "${PATRON_BUILD_CACHE_OUT:-}" ]]; then
  mkdir -p "$work/cache-out"
  if [[ -n "${PATRON_BUILD_CACHE_IN:-}" && -d "$PATRON_BUILD_CACHE_IN" && ! -L "$PATRON_BUILD_CACHE_IN" ]]; then
    mv "$PATRON_BUILD_CACHE_IN" "$work/cache-in"
    moved_in=1
  fi
fi

(
  # Run Compose from $work (parent of patron/ and cache-in/cache-out) so Buildx
  # local cache paths stay strictly inside CWD without extra fs entitlements.
  cd "$work"
  # Compose requires the env file for the backend. The build only consumes
  # three public values through interpolation for frontend, never runtime credentials.
  touch patron/.env.docker
  compose_files=(-f patron/docker-compose.yml)
  if [[ -n "${PATRON_BUILD_CACHE_OUT:-}" ]]; then
    if (( ${#targets[@]} == 1 )); then
      write_cache_override "${targets[0]}" "cache-out" "cache-in" "$work/cache.yml"
      compose_files+=(-f cache.yml)
    else
      for svc in "${targets[@]}"; do
        mkdir -p "$work/cache-out/$svc"
        write_cache_override "$svc" "cache-out/$svc" "cache-in/$svc" "$work/cache-$svc.yml"
        compose_files+=(-f "cache-$svc.yml")
      done
    fi
  fi
  build_opts=()
  if [[ -n "${PATRON_BUILDX_BUILDER:-}" ]]; then
    build_opts+=(--builder "$PATRON_BUILDX_BUILDER")
  fi
  build_env=(
    PATH="$PATH"
    HOME="$HOME"
    NEXT_PUBLIC_API_BASE_URL="${NEXT_PUBLIC_API_BASE_URL:-}"
    NEXT_PUBLIC_SUPABASE_URL="${NEXT_PUBLIC_SUPABASE_URL:-}"
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY="${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY:-}"
    SUPABASE_SECRET_KEY=
  )
  # Confirm upstream context, Dockerfile and docker-daemon output stay intact.
  if [[ -n "${PATRON_BUILD_CACHE_OUT:-}" ]]; then
    printed=$(env -i "${build_env[@]}" docker compose -p patron-build "${compose_files[@]}" \
      --env-file patron/.env.docker build --print "${targets[@]}")
    for svc in "${targets[@]}"; do
      node --input-type=module -e '
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const svc = process.argv[1];
const bake = JSON.parse(readFileSync(0, "utf8"));
const target = bake.target?.[svc];
assert.ok(target, "Missing compose bake target " + svc);
assert.ok(target.context.endsWith("/patron/" + svc), "Unexpected build context");
assert.ok(target.dockerfile.endsWith("/patron/" + svc + "/Dockerfile"), "Unexpected Dockerfile");
assert.deepEqual(target.tags, ["patron-" + svc + ":latest"]);
const okOutput = Array.isArray(target.output) && target.output.length === 1 && (
  target.output[0] === "type=docker" ||
  target.output[0] === "type=docker,load=true,push=false"
);
assert.ok(okOutput, "Unexpected build output: " + JSON.stringify(target.output));
' "$svc" <<<"$printed"
    done
  fi
  env -i "${build_env[@]}" docker compose -p patron-build "${compose_files[@]}" \
    --env-file patron/.env.docker --progress plain build "${build_opts[@]}" "${targets[@]}"
)

if [[ -n "${PATRON_BUILD_CACHE_OUT:-}" ]]; then
  rm -rf -- "$PATRON_BUILD_CACHE_OUT"
  mv "$work/cache-out" "$PATRON_BUILD_CACHE_OUT"
fi
# The build contexts are large and no longer needed by the image tests.
moved_in=0
rm -rf -- "$work"
trap - EXIT
bash tools/smoke.sh "${smoke_args[@]}"
