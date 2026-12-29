#!/usr/bin/env bash
set -euo pipefail

fail() {
  printf 'publish: %s\n' "$1" >&2
  exit 1
}

[[ $# == 0 || ( $# == 1 && "$1" == --check ) ]] || fail 'expected --check or no arguments'
mode=${1:-publish}

for name in DOCKERHUB_USERNAME DOCKERHUB_TOKEN IMAGE_TAG; do
  if [ -z "${!name:-}" ]; then
    fail "missing required environment variable $name"
  fi
done

[[ "$DOCKERHUB_USERNAME" =~ ^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$ ]] ||
  fail "invalid DOCKERHUB_USERNAME"
[[ "$IMAGE_TAG" =~ ^sha-[0-9a-f]{24}$ ]] ||
  fail "IMAGE_TAG must be sha- followed by 24 lowercase hex characters"
recorded_backend=${EXPECTED_BACKEND_DIGEST:-}
recorded_frontend=${EXPECTED_FRONTEND_DIGEST:-}
if [[ -n "$recorded_backend" || -n "$recorded_frontend" ]]; then
  [[ "$recorded_backend" =~ ^sha256:[0-9a-f]{64}$ && "$recorded_frontend" =~ ^sha256:[0-9a-f]{64}$
    && "$recorded_backend" != "$recorded_frontend" ]] || fail 'invalid recorded image pair'
fi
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
mkdir -m 700 "$DOCKER_CONFIG" || fail "cannot create ephemeral Docker configuration"

preflight_image() {
  if ! docker image inspect "$1" >/dev/null 2>&1; then
    fail "missing required local image: $1"
  fi
}
if [[ "$mode" == publish ]]; then
  preflight_image "patron-backend:latest"
  preflight_image "patron-frontend:latest"
fi

if ! auth_response="$(
  jq -n --arg identifier "$DOCKERHUB_USERNAME" \
    '{identifier: $identifier, secret: env.DOCKERHUB_TOKEN}' |
    curl --fail --silent --show-error --max-time 60 \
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
    curl --fail --silent --show-error --max-time 60 --config - \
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

# Only an explicit registry "not found" means a tag is available.
lookup() {
  local ref=$1 digest
  if ! digest=$(docker buildx imagetools inspect --format '{{.Manifest.Digest}}' "$ref" 2>"$workdir/inspect.err"); then
    if grep -Fq "$ref: not found" "$workdir/inspect.err"; then return 0; fi
    fail "cannot inspect $ref"
  fi
  [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || fail "invalid digest for $ref"
  printf '%s\n' "$digest"
}

output() {
  if [[ -n ${GITHUB_OUTPUT:-} ]]; then
    printf '%s=%s\n' "$1" "$2" >> "$GITHUB_OUTPUT"
  fi
}

repo="$DOCKERHUB_USERNAME/patron"
backend_version="$repo:backend-$IMAGE_TAG"
frontend_version="$repo:frontend-$IMAGE_TAG"
backend_latest="$repo:backend-latest"
frontend_latest="$repo:frontend-latest"

backend_digest=$(lookup "$backend_version")
frontend_digest=$(lookup "$frontend_version")
if [[ -n "$recorded_backend" ]]; then
  [[ "$backend_digest" == "$recorded_backend" && "$frontend_digest" == "$recorded_frontend" ]] ||
    fail 'version tags differ from the recorded pair'
fi
if [[ "$mode" == --check ]]; then
  if [[ -z "$recorded_backend" ]]; then
    output current false
    exit 0
  fi
  backend_alias=$(lookup "$backend_latest")
  frontend_alias=$(lookup "$frontend_latest")
  if [[ "$backend_alias" != "$backend_digest" || "$frontend_alias" != "$frontend_digest" ]]; then
    output current false
    exit 0
  fi
  output current true
else
  # A retry may find one version from a previously interrupted publication.
  # Never replace it. Promote by digest so the local rebuild cannot change it.
  if [[ -z "$backend_digest" ]]; then push_reference "patron-backend:latest" "$backend_version"; fi
  if [[ -z "$frontend_digest" ]]; then push_reference "patron-frontend:latest" "$frontend_version"; fi
  published_backend=$(lookup "$backend_version")
  published_frontend=$(lookup "$frontend_version")
  [[ -n "$published_backend" && -n "$published_frontend" ]] || fail 'version digest missing'
  [[ "$published_backend" != "$published_frontend" ]] || fail 'identical backend and frontend digests'
  [[ -z "$backend_digest" || "$backend_digest" == "$published_backend" ]] || fail 'backend version changed'
  [[ -z "$frontend_digest" || "$frontend_digest" == "$published_frontend" ]] || fail 'frontend version changed'
  backend_digest=$published_backend
  frontend_digest=$published_frontend
  # A resumed pair can contain layers produced by two different runs.
  # Test exactly the manifests to be promoted. No Docker login, token or
  # workflow command files are passed to the test process or its containers.
  docker pull --quiet "$repo@$backend_digest" >/dev/null
  docker pull --quiet "$repo@$frontend_digest" >/dev/null
  mkdir "$workdir/empty"
  env -i PATH="$PATH" HOME="$workdir/empty" bash tools/smoke.sh \
    "$repo@$backend_digest" "$repo@$frontend_digest" >"$workdir/smoke.log" 2>&1 ||
    fail 'remote image pair did not pass the smoke tests'
  echo 'Verified both pulled image digests together without external networking' >&2
  [[ $(lookup "$backend_version") == "$backend_digest" ]] || fail 'backend version changed during smoke tests'
  [[ $(lookup "$frontend_version") == "$frontend_digest" ]] || fail 'frontend version changed during smoke tests'
  if [[ -n ${EXPECTED_MAIN:-} ]]; then
    remote=$(git ls-remote --exit-code origin refs/heads/main)
    [[ "${remote%%[[:space:]]*}" == "$EXPECTED_MAIN" ]] || fail 'main moved before promotion'
  fi
  docker buildx imagetools create --prefer-index=false --tag "$backend_latest" "$repo@$backend_digest"
  docker buildx imagetools create --prefer-index=false --tag "$frontend_latest" "$repo@$frontend_digest"
  backend_alias=$(lookup "$backend_latest")
  frontend_alias=$(lookup "$frontend_latest")
  [[ "$backend_digest" == "$backend_alias" ]] || fail 'backend latest digest does not match version digest'
  [[ "$frontend_digest" == "$frontend_alias" ]] || fail 'frontend latest digest does not match version digest'
fi
output backend_digest "$backend_digest"
output frontend_digest "$frontend_digest"
