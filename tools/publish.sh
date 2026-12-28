#!/usr/bin/env bash
set -euo pipefail

fail() {
  printf 'publish: %s\n' "$1" >&2
  exit 1
}

for name in DOCKERHUB_USERNAME DOCKERHUB_TOKEN IMAGE_TAG; do
  if [ -z "${!name:-}" ]; then
    fail "missing required environment variable $name"
  fi
done

[[ "$DOCKERHUB_USERNAME" =~ ^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$ ]] ||
  fail "invalid DOCKERHUB_USERNAME"
[[ "$IMAGE_TAG" =~ ^sha-[0-9a-f]{24}$ ]] ||
  fail "IMAGE_TAG must be sha- followed by 24 lowercase hex characters"
case "$DOCKERHUB_TOKEN" in
  *$'\n'*|*$'\r'*) fail "DOCKERHUB_TOKEN must be a single line" ;;
esac
export DOCKERHUB_TOKEN

for tool in docker curl jq; do
  command -v "$tool" >/dev/null 2>&1 || fail "required command not found: $tool"
done

workdir="$(mktemp -d)" || fail "cannot create temporary directory"
chmod 700 "$workdir" || { rm -rf "$workdir"; fail "cannot secure temporary directory"; }

cleanup() {
  rm -rf "$workdir"
}
trap cleanup EXIT
trap 'cleanup; exit 1' HUP INT TERM

DOCKER_CONFIG="$workdir/docker-config"
export DOCKER_CONFIG
mkdir -m 700 -p "$DOCKER_CONFIG" || fail "cannot create ephemeral Docker configuration"

preflight_image() {
  if ! docker image inspect "$1" >/dev/null 2>&1; then
    fail "missing required local image: $1"
  fi
}
preflight_image "patron-backend:latest"
preflight_image "patron-frontend:latest"

if ! auth_response="$(
  jq -n --arg identifier "$DOCKERHUB_USERNAME" \
    '{identifier: $identifier, secret: env.DOCKERHUB_TOKEN}' |
    curl --fail --silent --show-error \
      --request POST \
      --header 'Content-Type: application/json' \
      --data-binary @- \
      https://hub.docker.com/v2/auth/token
)"; then
  fail "Docker Hub authentication failed"
fi

if ! token="$(printf '%s' "$auth_response" | jq -er '.access_token // empty')"; then
  fail "Docker Hub authentication response did not contain a token"
fi
[[ "$token" =~ ^[A-Za-z0-9._~+/=+-]+$ ]] ||
  fail "Docker Hub authentication returned an unsupported token"

if ! repo_response="$(
  printf 'header = "Authorization: Bearer %s"\n' "$token" |
    curl --fail --silent --show-error --config - \
      "https://hub.docker.com/v2/namespaces/$DOCKERHUB_USERNAME/repositories/patron"
)"; then
  fail "cannot inspect Docker Hub repository $DOCKERHUB_USERNAME/patron"
fi
if ! printf '%s' "$repo_response" | jq -e '.is_private == true' >/dev/null 2>&1; then
  fail "repository $DOCKERHUB_USERNAME/patron must be private"
fi

if ! printf '%s\n' "$DOCKERHUB_TOKEN" |
  docker login --username "$DOCKERHUB_USERNAME" --password-stdin >/dev/null; then
  fail "docker login failed"
fi

unset DOCKERHUB_TOKEN token auth_response

push_reference() {
  local source="$1" target="$2"
  if ! docker tag "$source" "$target" >/dev/null; then
    fail "failed to tag $target"
  fi
  if ! docker push "$target" >/dev/null; then
    fail "failed to push $target"
  fi
}

read_digest() {
  local ref="$1" digest
  digest="$(docker buildx imagetools inspect --format '{{.Manifest.Digest}}' "$ref")" ||
    return 1
  [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || return 1
  printf '%s\n' "$digest"
}

repo="$DOCKERHUB_USERNAME/patron"
backend_version="$repo:backend-$IMAGE_TAG"
frontend_version="$repo:frontend-$IMAGE_TAG"
backend_latest="$repo:backend-latest"
frontend_latest="$repo:frontend-latest"

push_reference "patron-backend:latest" "$backend_version"
push_reference "patron-frontend:latest" "$frontend_version"

if ! backend_digest="$(read_digest "$backend_version")"; then
  fail "cannot verify remote digest for $backend_version"
fi
if ! frontend_digest="$(read_digest "$frontend_version")"; then
  fail "cannot verify remote digest for $frontend_version"
fi

push_reference "patron-backend:latest" "$backend_latest"
push_reference "patron-frontend:latest" "$frontend_latest"

if ! backend_latest_digest="$(read_digest "$backend_latest")"; then
  fail "cannot verify remote digest for $backend_latest"
fi
if ! frontend_latest_digest="$(read_digest "$frontend_latest")"; then
  fail "cannot verify remote digest for $frontend_latest"
fi
if [ "$backend_digest" != "$backend_latest_digest" ]; then
  fail "backend latest digest does not match version digest"
fi
if [ "$frontend_digest" != "$frontend_latest_digest" ]; then
  fail "frontend latest digest does not match version digest"
fi

if [ -n "${GITHUB_OUTPUT:-}" ]; then
  printf 'backend_digest=%s\nfrontend_digest=%s\n' \
    "$backend_digest" "$frontend_digest" >>"$GITHUB_OUTPUT" ||
    fail "cannot write GITHUB_OUTPUT"
fi
