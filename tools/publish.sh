#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() {
  printf 'publish: %s\n' "$1" >&2
  exit 1
}

[[ $# == 1 ]] || fail 'expected --check, --stage, --stage-backend, --stage-frontend, --pull or --promote'
mode=$1
case "$mode" in
  --check|--stage|--stage-backend|--stage-frontend|--pull|--promote) ;;
  *) fail 'unknown publication mode' ;;
esac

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
if [[ "$mode" == --check || "$mode" == --pull || "$mode" == --promote ]]; then
  if [[ -n "$recorded_backend" || -n "$recorded_frontend" ]]; then
    [[ "$recorded_backend" =~ ^sha256:[0-9a-f]{64}$ && "$recorded_frontend" =~ ^sha256:[0-9a-f]{64}$
      && "$recorded_backend" != "$recorded_frontend" ]] || fail 'invalid recorded image pair'
  fi
else
  [[ -z "$recorded_backend" || "$recorded_backend" =~ ^sha256:[0-9a-f]{64}$ ]] || fail 'invalid recorded image pair'
  [[ -z "$recorded_frontend" || "$recorded_frontend" =~ ^sha256:[0-9a-f]{64}$ ]] || fail 'invalid recorded image pair'
  [[ -z "$recorded_backend" || -z "$recorded_frontend" || "$recorded_backend" != "$recorded_frontend" ]] || fail 'invalid recorded image pair'
fi
if [[ "$mode" == --pull || "$mode" == --promote ]]; then
  [[ -n "$recorded_backend" && -n "$recorded_frontend" ]] || fail 'missing recorded image pair'
fi
if [[ "$mode" == --promote ]]; then
  [[ ${EXPECTED_MAIN:-} =~ ^[0-9a-f]{40}$ && ${GITHUB_RUN_ID:-} =~ ^[1-9][0-9]*$ &&
     ${GITHUB_RUN_ATTEMPT:-} =~ ^[1-9][0-9]*$ ]] || fail 'invalid acceptance run'
  # This binds the output of the separate, required acceptance job to its
  # inputs. Only the trusted workflow establishes where that output came from.
  proof=$(printf '%s\n' "$IMAGE_TAG" "$recorded_backend" "$recorded_frontend" \
    "$EXPECTED_MAIN" "$GITHUB_RUN_ID" "$GITHUB_RUN_ATTEMPT" | sha256sum | cut -d' ' -f1)
  [[ ${E2E_PROOF:-} == "$proof" ]] || fail 'missing or mismatched E2E proof'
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
if [[ "$mode" == --stage ]]; then
  preflight_image "patron-backend:latest"
  preflight_image "patron-frontend:latest"
elif [[ "$mode" == --stage-backend ]]; then
  preflight_image "patron-backend:latest"
elif [[ "$mode" == --stage-frontend ]]; then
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

repo="$DOCKERHUB_USERNAME/patron"
if [[ "$mode" == --check || "$mode" == --pull ]]; then
  # The Hub API confirms privacy above. The Docker client receives only
  # a short-lived grant for reading this repository, never the owner's PAT.
  basic=$(printf '%s:%s' "$DOCKERHUB_USERNAME" "$DOCKERHUB_TOKEN" | base64 -w0)
  unset DOCKERHUB_TOKEN token auth_response
  now=$(date +%s)
  if ! printf 'header = "Authorization: Basic %s"\n' "$basic" |
    curl --fail --silent --show-error --max-time 60 --config - \
      "https://auth.docker.io/token?service=registry.docker.io&scope=repository:$repo:pull" |
    jq -e --arg repo "$repo" --argjson now "$now" '
      .token as $grant |
      select(.expires_in > 0 and .expires_in <= 300) |
      ($grant | split(".")[1] | gsub("-";"+") | gsub("_";"/") | @base64d | fromjson) |
      select(.exp > $now and .iat <= ($now + 60) and .exp > .iat and .exp - .iat <= 300 and
        (.access | length) == 1 and
        .access[0].name == $repo and .access[0].type == "repository" and .access[0].actions == ["pull"]) |
      {auths:{"https://index.docker.io/v1/":{registrytoken:$grant}}}
    ' >"$DOCKER_CONFIG/config.json" 2>/dev/null; then
    fail 'cannot obtain a limited Docker Hub pull grant'
  fi
  unset basic
elif ! printf '%s\n' "$DOCKERHUB_TOKEN" |
  docker login --username "$DOCKERHUB_USERNAME" --password-stdin >/dev/null; then
  fail "docker login failed"
fi

unset DOCKERHUB_TOKEN token auth_response

push_reference() {
  local source="$1" target="$2" push_out digest
  if ! docker tag "$source" "$target" >/dev/null; then
    fail "failed to tag $target"
  fi
  if ! push_out=$(docker push "$target" 2>"$workdir/push.err"); then
    fail "failed to push $target"
  fi
  digest=$(printf '%s\n' "$push_out" | grep -Eo 'digest: sha256:[0-9a-f]{64} size:' | tail -n 1 | awk '{print $2}' || true)
  [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || fail "missing pushed digest for $target"
  printf '%s\n' "$digest"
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

stage_component() {
  local label="$1" local_image="$2" version_ref="$3" existing="$4" expected="$5" pushed published
  if [[ -z "$existing" ]]; then
    [[ -z "$expected" ]] || fail 'version tags differ from the recorded pair'
    pushed=$(push_reference "$local_image" "$version_ref")
    published=$(lookup "$version_ref")
    [[ -n "$published" ]] || fail "$label version digest missing"
    [[ "$published" == "$pushed" ]] || fail "$label version digest changed after push"
  else
    if [[ -n "$expected" ]]; then
      [[ "$existing" == "$expected" ]] || fail 'version tags differ from the recorded pair'
    elif [[ "${REQUIRE_EXPECTED_EXISTING:-}" == "1" ]]; then
      fail "unrecorded existing $label version tag"
    fi
    published=$(lookup "$version_ref")
    [[ -n "$published" ]] || fail "$label version digest missing"
    [[ "$published" == "$existing" ]] || fail "$label version changed"
  fi
  printf '%s\n' "$published"
}

backend_version="$repo:backend-$IMAGE_TAG"
frontend_version="$repo:frontend-$IMAGE_TAG"
backend_latest="$repo:backend-latest"
frontend_latest="$repo:frontend-latest"

if [[ "$mode" == --stage-backend ]]; then
  backend_digest=$(lookup "$backend_version")
  backend_digest=$(stage_component backend "patron-backend:latest" "$backend_version" "$backend_digest" "$recorded_backend")
  if [[ -n "$recorded_frontend" && "$backend_digest" == "$recorded_frontend" ]]; then
    fail 'identical backend and frontend digests'
  fi
  output digest "$backend_digest"
  output backend_digest "$backend_digest"
  exit 0
fi

if [[ "$mode" == --stage-frontend ]]; then
  frontend_digest=$(lookup "$frontend_version")
  frontend_digest=$(stage_component frontend "patron-frontend:latest" "$frontend_version" "$frontend_digest" "$recorded_frontend")
  if [[ -n "$recorded_backend" && "$frontend_digest" == "$recorded_backend" ]]; then
    fail 'identical backend and frontend digests'
  fi
  output digest "$frontend_digest"
  output frontend_digest "$frontend_digest"
  exit 0
fi

backend_digest=$(lookup "$backend_version")
frontend_digest=$(lookup "$frontend_version")
if [[ -n "$recorded_backend" ]]; then
  [[ "$backend_digest" == "$recorded_backend" ]] || fail 'version tags differ from the recorded pair'
fi
if [[ -n "$recorded_frontend" ]]; then
  [[ "$frontend_digest" == "$recorded_frontend" ]] || fail 'version tags differ from the recorded pair'
fi
if [[ "$mode" == --check ]]; then
  if [[ -n "$backend_digest" ]]; then output observed_backend "$backend_digest"; fi
  if [[ -n "$frontend_digest" ]]; then output observed_frontend "$frontend_digest"; fi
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
elif [[ "$mode" == --stage ]]; then
  # A retry may find one version from a previously interrupted publication.
  # Never replace it. Promote by digest so the local rebuild cannot change it.
  published_backend=$(stage_component backend "patron-backend:latest" "$backend_version" "$backend_digest" "$recorded_backend")
  published_frontend=$(stage_component frontend "patron-frontend:latest" "$frontend_version" "$frontend_digest" "$recorded_frontend")
  [[ "$published_backend" != "$published_frontend" ]] || fail 'identical backend and frontend digests'
  backend_digest=$published_backend
  frontend_digest=$published_frontend
elif [[ "$mode" == --pull ]]; then
  # A resumed pair can contain layers produced by two different runs.
  # Test exactly the manifests to be promoted. No Docker login, token or
  # workflow command files are passed to the test process or its containers.
  docker pull --quiet "$repo@$backend_digest" >/dev/null || fail 'failed to pull backend digest'
  docker pull --quiet "$repo@$frontend_digest" >/dev/null || fail 'failed to pull frontend digest'
  rm -rf "$DOCKER_CONFIG"
  mkdir "$workdir/empty"
  env -i PATH="$PATH" HOME="$workdir/empty" bash tools/smoke.sh \
    "$repo@$backend_digest" "$repo@$frontend_digest" >"$workdir/smoke.log" 2>&1 ||
    fail 'remote image pair did not pass the smoke tests'
  echo 'Verified both pulled image digests together without external networking' >&2
elif [[ "$mode" == --promote ]]; then
  remote=$(git ls-remote --exit-code origin refs/heads/main)
  [[ "${remote%%[[:space:]]*}" == "$EXPECTED_MAIN" ]] || fail 'main moved before promotion'
  docker buildx imagetools create --prefer-index=false --tag "$backend_latest" "$repo@$backend_digest"
  docker buildx imagetools create --prefer-index=false --tag "$frontend_latest" "$repo@$frontend_digest"
  [[ $(lookup "$backend_version") == "$backend_digest" ]] || fail 'backend version changed during promotion'
  [[ $(lookup "$frontend_version") == "$frontend_digest" ]] || fail 'frontend version changed during promotion'
  backend_alias=$(lookup "$backend_latest")
  frontend_alias=$(lookup "$frontend_latest")
  [[ "$backend_digest" == "$backend_alias" ]] || fail 'backend latest digest does not match version digest'
  [[ "$frontend_digest" == "$frontend_alias" ]] || fail 'frontend latest digest does not match version digest'
fi
output backend_digest "$backend_digest"
output frontend_digest "$frontend_digest"
