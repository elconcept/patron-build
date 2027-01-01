import test from 'node:test';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const script = resolve('tools/publish.sh');
const token = 'synthetic-secret-token-123';
const repo = 'private-owner/patron';
const tag = 'sha-' + 'a'.repeat(24);
const backendDigest = 'sha256:' + '1'.repeat(64);
const frontendDigest = 'sha256:' + '2'.repeat(64);
const mismatchDigest = 'sha256:' + '3'.repeat(64);
const expectedMain = '4'.repeat(40);
const movedMain = '5'.repeat(40);

const dockerStub = `#!/usr/bin/env bash
set -euo pipefail
printf 'docker %s\\n' "$*" >> "$TEST_STATE/calls.log"
if [ -z "$DOCKER_CONFIG" ] || [ ! -d "$DOCKER_CONFIG" ]; then
  printf 'missing ephemeral DOCKER_CONFIG\\n' >&2
  exit 9
fi
if [ "$DOCKER_CONFIG" = "$TEST_HOST_CONFIG" ]; then
  printf 'DOCKER_CONFIG was not ephemeral\\n' >&2
  exit 10
fi
cmd="$1"
shift
case "$cmd" in
  image)
    case "$2" in
      patron-backend:latest)
        [ -f "$TEST_STATE/have-backend" ] || exit 11
        ;;
      patron-frontend:latest)
        [ -f "$TEST_STATE/have-frontend" ] || exit 12
        ;;
      *) exit 13 ;;
    esac
    printf 'sha256:local\\n'
    ;;
  login)
    password=""
    IFS= read -r password || true
    [ "$password" = "$TEST_STATE_TOKEN" ] || exit 14
    printf '%s\\n' "$DOCKER_CONFIG" >> "$TEST_STATE/docker-config-during.log"
    ;;
  pull)
    test -z "\${DOCKERHUB_TOKEN:-}" || exit 47
    jq -e --arg grant "$TEST_GRANT" '.auths["https://index.docker.io/v1/"] == {registrytoken:$grant}' "$DOCKER_CONFIG/config.json" >/dev/null || exit 48
    [[ "$2" == *"@sha256:"* ]] || exit 46
    if [ -n "\${TEST_FAIL_PULL:-}" ] && [ "$2" = "$TEST_FAIL_PULL" ]; then
      printf 'simulated pull failure\\n' >&2
      exit 49
    fi
    ;;
  tag)
    ;;
  push)
    ref="$1"
    if [ -n "$TEST_FAIL_PUSH" ] && [ "$ref" = "$TEST_FAIL_PUSH" ]; then
      printf 'simulated push failure\\n' >&2
      exit 15
    fi
    printf '%s\\n' "$ref" >> "$TEST_STATE/pushed.log"
    if [ "\${TEST_PUSH_NO_DIGEST:-0}" != "1" ]; then
      if [[ "$ref" == *:backend-* ]]; then
        printf '%s: digest: %s size: 1234\\n' "$ref" "\${TEST_PUSH_BACKEND_DIGEST:-$TEST_BACKEND_DIGEST}"
      elif [[ "$ref" == *:frontend-* ]]; then
        printf '%s: digest: %s size: 1234\\n' "$ref" "\${TEST_PUSH_FRONTEND_DIGEST:-$TEST_FRONTEND_DIGEST}"
      fi
    fi
    ;;
  buildx)
    if [[ "$2" == create ]]; then
      [[ "$3" == --prefer-index=false && "$4" == --tag && "$6" == *"@sha256:"* ]] || exit 77
      if [ -n "\${TEST_FAIL_CREATE:-}" ] && [ "$5" = "$TEST_FAIL_CREATE" ]; then
        printf 'simulated create failure\\n' >&2
        exit 78
      fi
      printf '%s\\n' "$5" >> "$TEST_STATE/pushed.log"
      exit 0
    fi
    if [[ "$TEST_REGISTRY" == outage ]]; then echo "access denied" >&2; exit 74; fi
    shift 4
    ref="$1"
    if ! grep -Fxq "$ref" "$TEST_STATE/pushed.log" && [[ "$TEST_REGISTRY" == empty || ( "$TEST_REGISTRY" == partial && "$ref" != *:backend-sha-* ) || ( "$TEST_REGISTRY" == partial-frontend && "$ref" != *:frontend-sha-* ) ]]; then
      echo "ERROR: docker.io/$ref: not found" >&2
      exit 1
    fi
    if [[ "$ref" == *:backend-* ]]; then
      if [ "$TEST_MISMATCH" = "1" ] && [[ "$ref" == *:backend-latest ]]; then
        printf '%s\\n' "$TEST_MISMATCH_DIGEST"
      else
        printf '%s\\n' "$TEST_BACKEND_DIGEST"
      fi
    elif [[ "$ref" == *:frontend-* ]]; then
      if [ "\${TEST_MISMATCH_FRONTEND:-0}" = "1" ] && [[ "$ref" == *:frontend-latest ]]; then
        printf '%s\\n' "$TEST_MISMATCH_DIGEST"
      else
        printf '%s\\n' "$TEST_FRONTEND_DIGEST"
      fi
    else
      exit 16
    fi
    ;;
  *) exit 17 ;;
esac
`;

const curlStub = `#!/usr/bin/env bash
set -euo pipefail
printf 'curl %s\\n' "$*" >> "$TEST_STATE/calls.log"
body="$(cat)"
if [[ "$*" == *"https://auth.docker.io/token"* ]]; then
  [[ "$*" == *"scope=repository:private-owner/patron:pull" ]] || exit 71
  [[ "$body" == *"Authorization: Basic "* ]] || exit 72
  printf '{"token":"%s","expires_in":300}\\n' "$TEST_GRANT"
elif [[ "$*" == *"--data-binary"* ]]; then
  printf '%s' "$body" > "$TEST_STATE/auth-body.json"
  printf '{"access_token":"%s"}\\n' "$TEST_STATE_TOKEN"
elif [[ "$*" == *"--config"* ]]; then
  printf '%s' "$body" > "$TEST_STATE/curl-config.txt"
  if [ "$TEST_PRIVATE" = "true" ]; then
    printf '{"is_private":true}\\n'
  else
    printf '{"is_private":false}\\n'
  fi
else
  exit 20
fi
`;

const gitStub = `#!/usr/bin/env bash
set -euo pipefail
printf 'git %s\\n' "$*" >> "$TEST_STATE/calls.log"
if [ "$1" = ls-remote ]; then
  printf '%s\\trefs/heads/main\\n' "$TEST_MAIN_SHA"
else
  exit 30
fi
`;

function fixture({ backend = true, frontend = true, privateRepo = true, failPush = '', mismatch = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'publish-test-'));
  const bin = join(root, 'bin');
  const state = join(root, 'state');
  const home = join(root, 'home');
  const tmp = join(root, 'tmp');
  const hostConfig = join(root, 'host-docker-config');
  const githubOutput = join(root, 'github-output.txt');
  for (const dir of [bin, state, home, tmp, hostConfig]) mkdirSync(dir, { recursive: true });
  mkdirSync(join(root, 'tools'));
  writeFileSync(join(root, 'tools/smoke.sh'), `#!/usr/bin/env bash
set -eu
[ -z "\${DOCKER_CONFIG:-}" ] && [ -z "\${DOCKERHUB_TOKEN:-}" ] && [ -z "\${GITHUB_OUTPUT:-}" ] || exit 88
printf 'smoke %s\\n' "$*" >> state/calls.log
[ ! -f state/fail-smoke ]
`);
  writeFileSync(join(bin, 'docker'), dockerStub);
  writeFileSync(join(bin, 'curl'), curlStub);
  writeFileSync(join(bin, 'git'), gitStub);
  chmodSync(join(bin, 'docker'), 0o755);
  chmodSync(join(bin, 'curl'), 0o755);
  chmodSync(join(bin, 'git'), 0o755);
  writeFileSync(join(state, 'calls.log'), '');
  writeFileSync(join(state, 'pushed.log'), '');
  if (backend) writeFileSync(join(state, 'have-backend'), '');
  if (frontend) writeFileSync(join(state, 'have-frontend'), '');
  writeFileSync(join(hostConfig, 'sentinel'), 'keep');
  writeFileSync(githubOutput, '');
  return {
    root, bin, state, home, tmp, hostConfig, githubOutput,
    options: { privateRepo, failPush, mismatch },
  };
}

function grant(actions = ['pull'], name = repo, lifetime = 300, iat = Math.floor(Date.now() / 1000) - 5) {
  const claims = {iat,exp:iat+lifetime,access:[{type:'repository',name,actions}]};
  return 'header.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.signature';
}

function runPublish(f, overrides = {}, args = []) {
  const env = {
    PATH: join(f.bin) + ':' + process.env.PATH,
    HOME: f.home,
    TMPDIR: f.tmp,
    TEST_STATE: f.state,
    TEST_REGISTRY: 'empty',
    TEST_STATE_TOKEN: token,
    TEST_GRANT: grant(),
    TEST_HOST_CONFIG: f.hostConfig,
    TEST_PRIVATE: f.options.privateRepo ? 'true' : 'false',
    TEST_FAIL_PUSH: f.options.failPush,
    TEST_MISMATCH: f.options.mismatch ? '1' : '0',
    TEST_MISMATCH_DIGEST: mismatchDigest,
    TEST_BACKEND_DIGEST: backendDigest,
    TEST_FRONTEND_DIGEST: frontendDigest,
    TEST_MAIN_SHA: expectedMain,
    DOCKERHUB_USERNAME: 'private-owner',
    DOCKERHUB_TOKEN: token,
    IMAGE_TAG: tag,
    DOCKER_CONFIG: f.hostConfig,
    GITHUB_OUTPUT: f.githubOutput,
  };
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
  return spawnSync('bash', [script, ...args], { cwd: f.root, env, encoding: 'utf8' });
}

const readLines = file => {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').filter(Boolean);
};

const proofFor = (values = {}) => {
  const input = {
    tag,
    backendDigest,
    frontendDigest,
    expectedMain,
    runId: '12345',
    attempt: '1',
    ...values,
  };
  return createHash('sha256')
    .update([input.tag, input.backendDigest, input.frontendDigest, input.expectedMain, input.runId, input.attempt].join('\n') + '\n')
    .digest('hex');
};

function promoteEnv(overrides = {}) {
  const values = {
    EXPECTED_BACKEND_DIGEST: backendDigest,
    EXPECTED_FRONTEND_DIGEST: frontendDigest,
    EXPECTED_MAIN: expectedMain,
    GITHUB_RUN_ID: '12345',
    GITHUB_RUN_ATTEMPT: '1',
    ...overrides,
  };
  const proof = proofFor({
    backendDigest: values.EXPECTED_BACKEND_DIGEST,
    frontendDigest: values.EXPECTED_FRONTEND_DIGEST,
    expectedMain: values.EXPECTED_MAIN,
    runId: values.GITHUB_RUN_ID,
    attempt: values.GITHUB_RUN_ATTEMPT,
  });
  return {
    ...values,
    E2E_PROOF: Object.prototype.hasOwnProperty.call(overrides, 'E2E_PROOF') ? overrides.E2E_PROOF : proof,
  };
}

const pullEnv = { EXPECTED_BACKEND_DIGEST: backendDigest, EXPECTED_FRONTEND_DIGEST: frontendDigest };
const confirmed = { EXPECTED_BACKEND_DIGEST: backendDigest, EXPECTED_FRONTEND_DIGEST: frontendDigest };

test('missing or unknown mode is rejected before preflight or network', t => {
  for (const args of [[], ['--other'], ['--check', '--stage']]) {
    const f = fixture();
    t.after(() => rmSync(f.root, { recursive: true, force: true }));

    const result = runPublish(f, {}, args);
    assert.notEqual(result.status, 0, JSON.stringify(args));
    assert.match(result.stderr, /expected|unknown/i);
    assert.deepEqual(readLines(join(f.state, 'calls.log')), []);
    assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
    assert.ok(!(result.stdout + result.stderr).includes(token));
  }
});

test('stage uploads both missing version tags without pulling or promoting and writes both digests', t => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f, {}, ['--stage']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');

  const calls = readLines(join(f.state, 'calls.log'));
  const pushes = readLines(join(f.state, 'pushed.log'));
  assert.deepEqual(pushes, [
    `${repo}:backend-${tag}`,
    `${repo}:frontend-${tag}`,
  ]);
  assert.ok(calls.includes(`docker tag patron-backend:latest ${repo}:backend-${tag}`));
  assert.ok(calls.includes(`docker tag patron-frontend:latest ${repo}:frontend-${tag}`));
  assert.ok(calls.includes('docker login --username private-owner --password-stdin'));
  assert.ok(!calls.some(line => line.startsWith('docker pull ')));
  assert.ok(!calls.some(line => line.startsWith('docker buildx imagetools create')));
  assert.ok(!calls.some(line => line.startsWith('git ')));
  for (const ref of [`${repo}:backend-${tag}`, `${repo}:frontend-${tag}`]) {
    assert.ok(calls.includes(`docker buildx imagetools inspect --format {{.Manifest.Digest}} ${ref}`));
  }

  assert.deepEqual(JSON.parse(readFileSync(join(f.state, 'auth-body.json'), 'utf8')), {
    identifier: 'private-owner',
    secret: token,
  });
  const curlConfig = readFileSync(join(f.state, 'curl-config.txt'), 'utf8');
  assert.match(curlConfig, /^header = "Authorization: Bearer synthetic-secret-token-123"$/m);

  assert.equal(
    readFileSync(f.githubOutput, 'utf8'),
    `backend_digest=${backendDigest}\nfrontend_digest=${frontendDigest}\n`,
  );

  const ephemeralConfigs = readLines(join(f.state, 'docker-config-during.log'));
  assert.ok(ephemeralConfigs.length >= 1);
  for (const configPath of ephemeralConfigs) {
    assert.notEqual(configPath, f.hostConfig);
    assert.ok(configPath.startsWith(f.root));
    assert.equal(existsSync(configPath), false);
  }
  assert.equal(readFileSync(join(f.hostConfig, 'sentinel'), 'utf8'), 'keep');

  const observable = calls.join('\n') + result.stdout + result.stderr;
  assert.ok(!observable.includes(token), 'secret must not appear on argv or logs');
});

test('stage leaves existing version tags intact and still writes both digests', t => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f, { TEST_REGISTRY: 'present' }, ['--stage']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), []);
  const calls = readLines(join(f.state, 'calls.log'));
  assert.ok(!calls.some(line => line.startsWith('docker tag ')));
  assert.ok(!calls.some(line => line.startsWith('docker push ')));
  assert.ok(!calls.some(line => line.startsWith('docker pull ')));
  assert.ok(!calls.some(line => line.startsWith('docker buildx imagetools create')));
  assert.equal(
    readFileSync(f.githubOutput, 'utf8'),
    `backend_digest=${backendDigest}\nfrontend_digest=${frontendDigest}\n`,
  );
});

test('stage uploads only the missing tag after an interrupted release', t => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f, { TEST_REGISTRY: 'partial' }, ['--stage']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), [`${repo}:frontend-${tag}`]);
  const calls = readLines(join(f.state, 'calls.log'));
  assert.ok(!calls.includes(`docker tag patron-backend:latest ${repo}:backend-${tag}`));
  assert.ok(!calls.includes(`docker push ${repo}:backend-${tag}`));
  assert.ok(calls.includes(`docker tag patron-frontend:latest ${repo}:frontend-${tag}`));
  assert.ok(!calls.some(line => line.startsWith('docker pull ')));
  assert.ok(!calls.some(line => line.startsWith('docker buildx imagetools create')));
  assert.equal(
    readFileSync(f.githubOutput, 'utf8'),
    `backend_digest=${backendDigest}\nfrontend_digest=${frontendDigest}\n`,
  );
});

test('stage requires both local images before any network call or push', () => {
  for (const missing of ['backend', 'frontend']) {
    const f = fixture({
      backend: missing !== 'backend',
      frontend: missing !== 'frontend',
    });
    try {
      const result = runPublish(f, {}, ['--stage']);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, new RegExp(`missing required local image: patron-${missing}:latest`));
      const calls = readLines(join(f.state, 'calls.log'));
      assert.ok(!calls.some(line => line.startsWith('curl ')));
      assert.ok(!calls.some(line => line.startsWith('docker login ')));
      assert.ok(!calls.some(line => line.startsWith('docker tag ')));
      assert.ok(!calls.some(line => line.startsWith('docker push ')));
      assert.deepEqual(readLines(join(f.state, 'pushed.log')), []);
      assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
      assert.equal(existsSync(join(f.state, 'auth-body.json')), false);
      assert.ok(!result.stderr.includes(token));
    } finally {
      rmSync(f.root, { recursive: true, force: true });
    }
  }
});

test('public repository is rejected before login or push', t => {
  const f = fixture({ privateRepo: false });
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f, {}, ['--stage']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /must be private/);
  const calls = readLines(join(f.state, 'calls.log'));
  assert.ok(calls.some(line => line.startsWith('curl --fail'))); // auth request happened
  assert.ok(!calls.some(line => line.startsWith('docker login ')));
  assert.ok(!calls.some(line => line.startsWith('docker tag ')));
  assert.ok(!calls.some(line => line.startsWith('docker push ')));
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), []);
  assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
  assert.ok(!(calls.join('\n') + result.stdout + result.stderr).includes(token));
});

test('failed version push stops stage without promoting or writing digests', t => {
  const f = fixture({ failPush: `${repo}:frontend-${tag}` });
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f, {}, ['--stage']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, new RegExp(`failed to push ${repo}:frontend-${tag}`));
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), [
    `${repo}:backend-${tag}`,
  ]);
  const calls = readLines(join(f.state, 'calls.log'));
  assert.ok(!calls.some(line => line.includes(':backend-latest')));
  assert.ok(!calls.some(line => line.includes(':frontend-latest')));
  assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
  assert.ok(!(calls.join('\n') + result.stdout + result.stderr).includes(token));
});

test('pull tests only the expected registry digests and never pushes', t => {
  const f = fixture({ backend: false, frontend: false });
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f, { TEST_REGISTRY: 'present', ...pullEnv }, ['--pull']);
  assert.equal(result.status, 0, result.stderr);

  const calls = readLines(join(f.state, 'calls.log'));
  const backend = `${repo}@${backendDigest}`;
  const frontend = `${repo}@${frontendDigest}`;
  assert.ok(calls.includes(`docker pull --quiet ${backend}`));
  assert.ok(calls.includes(`docker pull --quiet ${frontend}`));
  assert.ok(calls.includes(`smoke ${backend} ${frontend}`));
  assert.equal(calls.filter(line => line.startsWith('smoke ')).length, 1);
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), []);
  assert.ok(!calls.some(line => line.startsWith('docker push ')));
  assert.ok(!calls.some(line => line.startsWith('docker tag ')));
  assert.ok(!calls.some(line => line.startsWith('docker buildx imagetools create')));
  assert.ok(!calls.some(line => line.startsWith('git ')));
  assert.ok(!(calls.join('\n') + result.stdout + result.stderr).includes(token));
});

test('pull requires both expected digests matching registry versions', t => {
  for (const env of [
    { ...pullEnv, EXPECTED_BACKEND_DIGEST: undefined },
    { ...pullEnv, EXPECTED_FRONTEND_DIGEST: undefined },
    { ...pullEnv, EXPECTED_BACKEND_DIGEST: mismatchDigest },
    { ...pullEnv, EXPECTED_FRONTEND_DIGEST: mismatchDigest },
    { ...pullEnv, EXPECTED_BACKEND_DIGEST: 'malformed' },
    { ...pullEnv, TEST_BACKEND_DIGEST: mismatchDigest },
    { ...pullEnv, TEST_FRONTEND_DIGEST: mismatchDigest },
  ]) {
    const f = fixture({ backend: false, frontend: false });
    t.after(() => rmSync(f.root, { recursive: true, force: true }));

    const result = runPublish(f, { TEST_REGISTRY: 'present', ...env }, ['--pull']);
    assert.notEqual(result.status, 0, JSON.stringify(env));
    assert.match(result.stderr, /EXPECTED_|recorded/i);
    const calls = readLines(join(f.state, 'calls.log'));
    assert.ok(!calls.some(line => line.startsWith('docker pull ')));
    assert.ok(!calls.some(line => line.startsWith('smoke ')));
    assert.ok(!calls.some(line => line.startsWith('docker push ')));
    assert.deepEqual(readLines(join(f.state, 'pushed.log')), []);
    assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
  }
});

test('pull smoke failure blocks promotion without credentials or pushes', t => {
  const f = fixture({ backend: false, frontend: false });
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  writeFileSync(join(f.state, 'fail-smoke'), '');

  const result = runPublish(f, { TEST_REGISTRY: 'present', ...pullEnv }, ['--pull']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /smoke/i);
  const calls = readLines(join(f.state, 'calls.log'));
  const backend = `${repo}@${backendDigest}`;
  const frontend = `${repo}@${frontendDigest}`;
  for (const ref of [backend, frontend]) assert.ok(calls.includes(`docker pull --quiet ${ref}`));
  assert.ok(calls.includes(`smoke ${backend} ${frontend}`));
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), []);
  assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
});

test('promote verifies proof and fresh main, then promotes and verifies both aliases without local images', t => {
  const f = fixture({ backend: false, frontend: false });
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f, { TEST_REGISTRY: 'present', ...promoteEnv() }, ['--promote']);
  assert.equal(result.status, 0, result.stderr);

  const calls = readLines(join(f.state, 'calls.log'));
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), [
    `${repo}:backend-latest`,
    `${repo}:frontend-latest`,
  ]);
  assert.ok(calls.includes(
    `docker buildx imagetools create --prefer-index=false --tag ${repo}:backend-latest ${repo}@${backendDigest}`,
  ));
  assert.ok(calls.includes(
    `docker buildx imagetools create --prefer-index=false --tag ${repo}:frontend-latest ${repo}@${frontendDigest}`,
  ));
  for (const ref of [`${repo}:backend-latest`, `${repo}:frontend-latest`]) {
    assert.ok(calls.includes(`docker buildx imagetools inspect --format {{.Manifest.Digest}} ${ref}`));
  }
  assert.ok(calls.some(line => line.startsWith('git ls-remote') && line.includes('refs/heads/main')));
  assert.ok(!calls.some(line => line.startsWith('docker pull ')));
  assert.ok(!calls.some(line => line.startsWith('docker push ')));
  assert.ok(!calls.some(line => line.startsWith('docker tag ')));
  assert.ok(!calls.some(line => line.startsWith('docker image ')));
  assert.ok(!calls.some(line => line.startsWith('smoke ')));
  assert.ok(!(calls.join('\n') + result.stdout + result.stderr).includes(token));
});

test('promote rejects a moved main before publishing aliases', t => {
  const f = fixture({ backend: false, frontend: false });
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f, {
    TEST_REGISTRY: 'present',
    TEST_MAIN_SHA: movedMain,
    ...promoteEnv(),
  }, ['--promote']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /main/i);
  const calls = readLines(join(f.state, 'calls.log'));
  assert.ok(!calls.some(line => line.startsWith('docker buildx imagetools create')));
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), []);
  assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
});

test('promote rejects missing or changed proof, invalid identity and mismatched digests', t => {
  for (const overrides of [
    { E2E_PROOF: undefined },
    { E2E_PROOF: '0'.repeat(64) },
    { E2E_PROOF: proofFor({ attempt: '2' }) },
    { EXPECTED_BACKEND_DIGEST: undefined },
    { EXPECTED_FRONTEND_DIGEST: undefined },
    { EXPECTED_BACKEND_DIGEST: 'malformed' },
    { EXPECTED_BACKEND_DIGEST: mismatchDigest },
    { EXPECTED_FRONTEND_DIGEST: mismatchDigest },
    { TEST_BACKEND_DIGEST: mismatchDigest },
    { TEST_FRONTEND_DIGEST: mismatchDigest },
    { EXPECTED_MAIN: undefined },
    { EXPECTED_MAIN: 'A'.repeat(40) },
    { EXPECTED_MAIN: 'a'.repeat(39) },
    { GITHUB_RUN_ID: undefined },
    { GITHUB_RUN_ID: '' },
    { GITHUB_RUN_ID: 'abc' },
    { GITHUB_RUN_ID: '0' },
    { GITHUB_RUN_ATTEMPT: undefined },
    { GITHUB_RUN_ATTEMPT: '' },
    { GITHUB_RUN_ATTEMPT: '1.5' },
    { GITHUB_RUN_ATTEMPT: '0' },
  ]) {
    const f = fixture({ backend: false, frontend: false });
    t.after(() => rmSync(f.root, { recursive: true, force: true }));

    const result = runPublish(f, { TEST_REGISTRY: 'present', ...promoteEnv(overrides) }, ['--promote']);
    assert.notEqual(result.status, 0, JSON.stringify(overrides));
    assert.match(result.stderr, /proof|digest|expected|main|recorded|GITHUB_RUN|acceptance/i);
    const calls = readLines(join(f.state, 'calls.log'));
    assert.ok(!calls.some(line => line.startsWith('docker buildx imagetools create')), JSON.stringify(overrides));
    assert.deepEqual(readLines(join(f.state, 'pushed.log')), []);
    assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
    assert.ok(!(calls.join('\n') + result.stdout + result.stderr).includes(token));
  }
});

test('promote blocks when latest alias digest does not match version digest', t => {
  const f = fixture({ backend: false, frontend: false, mismatch: true });
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f, { TEST_REGISTRY: 'present', ...promoteEnv() }, ['--promote']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /backend latest digest does not match version digest/);
  assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
});

test('only two recorded versions and two matching aliases qualify as unchanged', t => {
  for (const [mode, mismatch, receipt, current] of [
    ['present',false,confirmed,true], ['present',false,{},false],
    ['empty',false,{},false], ['partial',false,{},false], ['present',true,confirmed,false],
  ]) {
    const f = fixture({backend:false, frontend:false, mismatch});
    t.after(() => rmSync(f.root, {recursive:true, force:true}));
    const result = runPublish(f, {TEST_REGISTRY:mode, ...receipt}, ['--check']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readLines(join(f.state,'pushed.log')), []);
    assert.ok(readLines(f.githubOutput).includes('current=' + current));
    assert.equal(readLines(f.githubOutput).includes('backend_digest=' + backendDigest), current);
    assert.ok(!result.stderr.includes(token));
  }
});

test('missing or replaced recorded versions block checks and writes even if aliases match', t => {
  for (const scenario of [
    {TEST_REGISTRY:'partial'}, {TEST_REGISTRY:'empty'}, {TEST_BACKEND_DIGEST:mismatchDigest},
    {TEST_FRONTEND_DIGEST:mismatchDigest}, {EXPECTED_BACKEND_DIGEST:''}, {EXPECTED_FRONTEND_DIGEST:'malformed'},
  ]) {
    const f = fixture();
    t.after(() => rmSync(f.root, {recursive:true, force:true}));
    const result = runPublish(f, {TEST_REGISTRY:'present', ...confirmed, ...scenario}, ['--check']);
    assert.notEqual(result.status, 0, JSON.stringify(scenario));
    assert.match(result.stderr, /recorded/);
    assert.deepEqual(readLines(join(f.state,'pushed.log')), []);
    assert.equal(readFileSync(f.githubOutput,'utf8'),'');
  }
});

test('invalid tag is rejected before preflight or network', t => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f, { IMAGE_TAG: 'latest' }, ['--stage']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /IMAGE_TAG must be sha-/);
  assert.deepEqual(readLines(join(f.state, 'calls.log')), []);
  assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
});

test('a registry error cannot be mistaken for an absent version', t => {
  for (const { args, env } of [
    { args: ['--check'], env: {} },
    { args: ['--stage'], env: {} },
    { args: ['--pull'], env: pullEnv },
    { args: ['--promote'], env: promoteEnv() },
  ]) {
    const f = fixture();
    t.after(() => rmSync(f.root, {recursive:true, force:true}));
    const result = runPublish(f, { TEST_REGISTRY: 'outage', ...env }, args);
    assert.notEqual(result.status, 0, JSON.stringify(args));
    assert.deepEqual(readLines(join(f.state, 'pushed.log')), []);
    assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
  }
});

test('interrupted release resumes through stage, pull and promote on the same state', t => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const backendVersion = `${repo}:backend-${tag}`;
  const frontendVersion = `${repo}:frontend-${tag}`;
  const backend = `${repo}@${backendDigest}`;
  const frontend = `${repo}@${frontendDigest}`;

  const staged = runPublish(f, { TEST_REGISTRY: 'partial' }, ['--stage']);
  assert.equal(staged.status, 0, staged.stderr);
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), [frontendVersion]);
  assert.equal(
    readFileSync(f.githubOutput, 'utf8'),
    `backend_digest=${backendDigest}\nfrontend_digest=${frontendDigest}\n`,
  );
  let calls = readLines(join(f.state, 'calls.log'));
  assert.ok(!calls.includes(`docker push ${backendVersion}`));
  assert.ok(!calls.some(line => line.startsWith('docker buildx imagetools create')));
  assert.ok(!calls.some(line => line.startsWith('docker pull ')));

  writeFileSync(join(f.state, 'calls.log'), '');
  const pulled = runPublish(f, { TEST_REGISTRY: 'partial', ...pullEnv }, ['--pull']);
  assert.equal(pulled.status, 0, pulled.stderr);
  calls = readLines(join(f.state, 'calls.log'));
  assert.ok(calls.includes(`docker pull --quiet ${backend}`));
  assert.ok(calls.includes(`docker pull --quiet ${frontend}`));
  assert.ok(calls.includes(`smoke ${backend} ${frontend}`));
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), [frontendVersion]);

  writeFileSync(join(f.state, 'calls.log'), '');
  const promoted = runPublish(f, { TEST_REGISTRY: 'partial', ...promoteEnv() }, ['--promote']);
  assert.equal(promoted.status, 0, promoted.stderr);
  calls = readLines(join(f.state, 'calls.log'));
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), [
    frontendVersion,
    `${repo}:backend-latest`,
    `${repo}:frontend-latest`,
  ]);
  assert.ok(!calls.some(line => line.startsWith('docker push ')));
  assert.ok(calls.some(line => line.startsWith('git ls-remote') && line.includes('refs/heads/main')));
  assert.ok(!calls.some(line => line.startsWith('docker pull ')));
});

test('inspection and pulling use a short-lived repository pull grant, never a write login', t => {
  for (const mode of ['--check','--pull']) {
    const f = fixture();
    t.after(() => rmSync(f.root,{recursive:true,force:true}));
    for (const bad of [
      grant(['pull','push']),
      grant([]),
      grant(['pull'],'another/repo'),
      grant(['pull'],repo,3600),
      grant(['pull'],repo,300,10), // expired JWT
      grant(['pull'],repo,300,Math.floor(Date.now() / 1000) + 600), // far-future iat
      'broken',
    ]) {
      const result = runPublish(f,{...pullEnv,TEST_REGISTRY:'present',TEST_GRANT:bad},[mode]);
      assert.notEqual(result.status,0);
      assert.ok(!result.stderr.includes(bad));
    }
    const calls = readLines(join(f.state,'calls.log'));
    assert.ok(!calls.some(line => line.startsWith('docker ')));
    assert.equal(readFileSync(f.githubOutput,'utf8'),'');
    const result = runPublish(f,{...pullEnv,TEST_REGISTRY:'present'},[mode]);
    assert.equal(result.status,0,result.stderr);
    const all = readLines(join(f.state,'calls.log')).join('\n') + result.stderr + result.stdout;
    assert.doesNotMatch(all,/docker login|docker push/);
    assert.ok(!all.includes(grant()) && !all.includes(Buffer.from('private-owner:' + token).toString('base64')));
  }
});

test('stage-backend and stage-frontend operate independently without requiring the other local image', t => {
  const fBack = fixture({ backend: true, frontend: false });
  t.after(() => rmSync(fBack.root, { recursive: true, force: true }));
  const rBack = runPublish(fBack, {}, ['--stage-backend']);
  assert.equal(rBack.status, 0, rBack.stderr);
  assert.deepEqual(readLines(join(fBack.state, 'pushed.log')), [`${repo}:backend-${tag}`]);
  assert.equal(
    readFileSync(fBack.githubOutput, 'utf8'),
    `digest=${backendDigest}\nbackend_digest=${backendDigest}\n`,
  );

  const fFront = fixture({ backend: false, frontend: true });
  t.after(() => rmSync(fFront.root, { recursive: true, force: true }));
  const rFront = runPublish(fFront, {}, ['--stage-frontend']);
  assert.equal(rFront.status, 0, rFront.stderr);
  assert.deepEqual(readLines(join(fFront.state, 'pushed.log')), [`${repo}:frontend-${tag}`]);
  assert.equal(
    readFileSync(fFront.githubOutput, 'utf8'),
    `digest=${frontendDigest}\nfrontend_digest=${frontendDigest}\n`,
  );
});

test('stage detects a swapped digest between docker push and registry lookup', t => {
  for (const [args, overrides] of [
    [['--stage'], { TEST_PUSH_BACKEND_DIGEST: mismatchDigest }],
    [['--stage'], { TEST_PUSH_FRONTEND_DIGEST: mismatchDigest }],
    [['--stage-backend'], { TEST_PUSH_BACKEND_DIGEST: mismatchDigest }],
    [['--stage-frontend'], { TEST_PUSH_FRONTEND_DIGEST: mismatchDigest }],
    [['--stage-backend'], { TEST_PUSH_NO_DIGEST: '1' }],
    [['--stage-frontend'], { TEST_PUSH_NO_DIGEST: '1' }],
  ]) {
    const f = fixture();
    t.after(() => rmSync(f.root, { recursive: true, force: true }));
    const result = runPublish(f, overrides, args);
    assert.notEqual(result.status, 0, JSON.stringify({ args, overrides }));
    assert.match(result.stderr, /digest changed after push|missing pushed digest/);
    assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
  }
});

test('real failed second push resumes cleanly on the same state without replacing the first tag', t => {
  const f = fixture({ failPush: `${repo}:frontend-${tag}` });
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const backendVersion = `${repo}:backend-${tag}`;
  const frontendVersion = `${repo}:frontend-${tag}`;

  const first = runPublish(f, {}, ['--stage']);
  assert.notEqual(first.status, 0);
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), [backendVersion]);
  assert.equal(readFileSync(f.githubOutput, 'utf8'), '');

  writeFileSync(join(f.state, 'calls.log'), '');
  const resumed = runPublish(f, { TEST_FAIL_PUSH: '' }, ['--stage']);
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), [backendVersion, frontendVersion]);
  const calls = readLines(join(f.state, 'calls.log'));
  assert.ok(!calls.includes(`docker push ${backendVersion}`), 'existing backend tag must not be re-pushed');
  assert.ok(calls.includes(`docker push ${frontendVersion}`));
  assert.equal(
    readFileSync(f.githubOutput, 'utf8'),
    `backend_digest=${backendDigest}\nfrontend_digest=${frontendDigest}\n`,
  );

  const pulled = runPublish(f, { ...pullEnv }, ['--pull']);
  assert.equal(pulled.status, 0, pulled.stderr);
  const promoted = runPublish(f, { ...promoteEnv() }, ['--promote']);
  assert.equal(promoted.status, 0, promoted.stderr);
});

test('stage resumes frontend-only partial state by pushing only backend', t => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const result = runPublish(f, { TEST_REGISTRY: 'partial-frontend' }, ['--stage']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), [`${repo}:backend-${tag}`]);
  const calls = readLines(join(f.state, 'calls.log'));
  assert.ok(!calls.includes(`docker push ${repo}:frontend-${tag}`));
  assert.ok(calls.includes(`docker push ${repo}:backend-${tag}`));
});

test('promote rejects frontend-latest alias mismatch, second imagetools create failure and second pull failure', t => {
  const fProm = fixture({ backend: false, frontend: false });
  t.after(() => rmSync(fProm.root, { recursive: true, force: true }));
  const prom = runPublish(fProm, {
    TEST_REGISTRY: 'present',
    TEST_MISMATCH_FRONTEND: '1',
    ...promoteEnv(),
  }, ['--promote']);
  assert.notEqual(prom.status, 0);
  assert.match(prom.stderr, /frontend latest digest does not match version digest/);
  assert.equal(readFileSync(fProm.githubOutput, 'utf8'), '');

  const fCreate = fixture({ backend: false, frontend: false });
  t.after(() => rmSync(fCreate.root, { recursive: true, force: true }));
  const createFail = runPublish(fCreate, {
    TEST_REGISTRY: 'present',
    TEST_FAIL_CREATE: `${repo}:frontend-latest`,
    ...promoteEnv(),
  }, ['--promote']);
  assert.notEqual(createFail.status, 0);
  assert.deepEqual(readLines(join(fCreate.state, 'pushed.log')), [`${repo}:backend-latest`]);
  assert.equal(readFileSync(fCreate.githubOutput, 'utf8'), '');

  const fPull = fixture({ backend: false, frontend: false });
  t.after(() => rmSync(fPull.root, { recursive: true, force: true }));
  const pull = runPublish(fPull, {
    TEST_REGISTRY: 'present',
    TEST_FAIL_PULL: `${repo}@${frontendDigest}`,
    ...pullEnv,
  }, ['--pull']);
  assert.notEqual(pull.status, 0);
  assert.match(pull.stderr, /failed to pull frontend digest/);
  assert.ok(!readLines(join(fPull.state, 'calls.log')).some(line => line.startsWith('smoke ')));
  assert.equal(readFileSync(fPull.githubOutput, 'utf8'), '');
});

test('across runs, an unrecorded or swapped tag is refused under REQUIRE_EXPECTED_EXISTING=1', t => {
  for (const [mode, comp, key] of [
    ['--stage-backend', 'backend', 'EXPECTED_BACKEND_DIGEST'],
    ['--stage-frontend', 'frontend', 'EXPECTED_FRONTEND_DIGEST'],
  ]) {
    const f = fixture();
    t.after(() => rmSync(f.root, { recursive: true, force: true }));
    const goodDigest = comp === 'backend' ? backendDigest : frontendDigest;
    const pushOverride = comp === 'backend'
      ? { TEST_PUSH_BACKEND_DIGEST: mismatchDigest }
      : { TEST_PUSH_FRONTEND_DIGEST: mismatchDigest };

    // Run 1: push emits mismatchDigest while registry lookup returns goodDigest -> rejected; no receipt saved.
    const run1 = runPublish(f, { REQUIRE_EXPECTED_EXISTING: '1', ...pushOverride }, [mode]);
    assert.notEqual(run1.status, 0);
    assert.match(run1.stderr, /digest changed after push/);
    assert.equal(readFileSync(f.githubOutput, 'utf8'), '');

    // Run 2 (no release.json, no saved trusted receipt): registry still holds the untrusted tag -> refused!
    const run2 = runPublish(f, { REQUIRE_EXPECTED_EXISTING: '1' }, [mode]);
    assert.notEqual(run2.status, 0);
    assert.match(run2.stderr, /unrecorded existing/);
    assert.equal(readFileSync(f.githubOutput, 'utf8'), '');

    // Run 2b (with trusted receipt from a legitimate Run 1): matching digest accepted, swapped digest refused.
    const run2Swap = runPublish(f, {
      REQUIRE_EXPECTED_EXISTING: '1',
      [key]: mismatchDigest,
    }, [mode]);
    assert.notEqual(run2Swap.status, 0);
    assert.match(run2Swap.stderr, /recorded pair/);

    const run2Ok = runPublish(f, {
      REQUIRE_EXPECTED_EXISTING: '1',
      [key]: goodDigest,
    }, [mode]);
    assert.equal(run2Ok.status, 0, run2Ok.stderr);
    assert.equal(readFileSync(f.githubOutput, 'utf8'), `digest=${goodDigest}\n${comp}_digest=${goodDigest}\n`);
  }
});
