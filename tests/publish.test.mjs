import test from 'node:test';
import { strict as assert } from 'node:assert';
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
const tag = 'sha-' + 'a'.repeat(24);
const backendDigest = 'sha256:' + '1'.repeat(64);
const frontendDigest = 'sha256:' + '2'.repeat(64);
const mismatchDigest = 'sha256:' + '3'.repeat(64);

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
    [[ "$2" == *"@sha256:"* ]] || exit 46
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
    ;;
  buildx)
    if [[ "$2" == create ]]; then
      [[ "$3" == --prefer-index=false && "$4" == --tag && "$6" == *"@sha256:"* ]] || exit 77
      printf '%s\\n' "$5" >> "$TEST_STATE/pushed.log"
      exit 0
    fi
    if [[ "$TEST_REGISTRY" == outage ]]; then echo "access denied" >&2; exit 74; fi
    shift 4
    ref="$1"
    if ! grep -Fxq "$ref" "$TEST_STATE/pushed.log" && [[ "$TEST_REGISTRY" == empty || ( "$TEST_REGISTRY" == partial && "$ref" != *:backend-sha-* ) ]]; then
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
      printf '%s\\n' "$TEST_FRONTEND_DIGEST"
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
if [[ "$*" == *"--data-binary"* ]]; then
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
  chmodSync(join(bin, 'docker'), 0o755);
  chmodSync(join(bin, 'curl'), 0o755);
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

function runPublish(f, overrides = {}, args = []) {
  const env = {
    PATH: join(f.bin) + ':' + process.env.PATH,
    HOME: f.home,
    TMPDIR: f.tmp,
    TEST_STATE: f.state,
    TEST_REGISTRY: 'empty',
    TEST_STATE_TOKEN: token,
    TEST_HOST_CONFIG: f.hostConfig,
    TEST_PRIVATE: f.options.privateRepo ? 'true' : 'false',
    TEST_FAIL_PUSH: f.options.failPush,
    TEST_MISMATCH: f.options.mismatch ? '1' : '0',
    TEST_MISMATCH_DIGEST: mismatchDigest,
    TEST_BACKEND_DIGEST: backendDigest,
    TEST_FRONTEND_DIGEST: frontendDigest,
    DOCKERHUB_USERNAME: 'private-owner',
    DOCKERHUB_TOKEN: token,
    IMAGE_TAG: tag,
    DOCKER_CONFIG: f.hostConfig,
    GITHUB_OUTPUT: f.githubOutput,
    ...overrides,
  };
  return spawnSync('bash', [script, ...args], { cwd:f.root, env, encoding: 'utf8' });
}

const readLines = file => {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').filter(Boolean);
};

test('publishes both version tags before latest and writes verified digests', t => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');

  const calls = readLines(join(f.state, 'calls.log'));
  const pushes = readLines(join(f.state, 'pushed.log'));
  assert.deepEqual(pushes, [
    `private-owner/patron:backend-${tag}`,
    `private-owner/patron:frontend-${tag}`,
    'private-owner/patron:backend-latest',
    'private-owner/patron:frontend-latest',
  ]);
  assert.ok(calls.includes(`docker tag patron-backend:latest private-owner/patron:backend-${tag}`));
  assert.ok(calls.includes(`docker tag patron-frontend:latest private-owner/patron:frontend-${tag}`));
  assert.ok(calls.includes('docker login --username private-owner --password-stdin'));
  for (const ref of [
    `private-owner/patron:backend-${tag}`,
    `private-owner/patron:frontend-${tag}`,
    'private-owner/patron:backend-latest',
    'private-owner/patron:frontend-latest',
  ]) {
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

test('missing local image stops before any network call or push', () => {
  for (const missing of ['backend', 'frontend']) {
    const f = fixture({
      backend: missing !== 'backend',
      frontend: missing !== 'frontend',
    });
    try {
      const result = runPublish(f);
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

  const result = runPublish(f);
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

test('failure of second version push does not push latest', t => {
  const f = fixture({ failPush: `private-owner/patron:frontend-${tag}` });
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, new RegExp(`failed to push private-owner/patron:frontend-${tag}`));
  assert.deepEqual(readLines(join(f.state, 'pushed.log')), [
    `private-owner/patron:backend-${tag}`,
  ]);
  const calls = readLines(join(f.state, 'calls.log'));
  assert.ok(!calls.some(line => line.includes(':backend-latest')));
  assert.ok(!calls.some(line => line.includes(':frontend-latest')));
  assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
  assert.ok(!(calls.join('\n') + result.stdout + result.stderr).includes(token));
});

test('digest mismatch blocks GITHUB_OUTPUT', t => {
  const f = fixture({ mismatch: true });
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /backend latest digest does not match version digest/);
  assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
});

test('invalid tag is rejected before preflight or network', t => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = runPublish(f, { IMAGE_TAG: 'latest' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /IMAGE_TAG must be sha-/);
  assert.deepEqual(readLines(join(f.state, 'calls.log')), []);
  assert.equal(readFileSync(f.githubOutput, 'utf8'), '');
});

const confirmed = {EXPECTED_BACKEND_DIGEST:backendDigest, EXPECTED_FRONTEND_DIGEST:frontendDigest};

test('only two recorded versions and two matching aliases qualify as unchanged', t => {
  for (const [mode, mismatch, receipt, current] of [
    ['present',false,confirmed,true], ['present',false,{},false],
    ['empty',false,{},false], ['partial',false,{},false], ['present',true,confirmed,false],
  ]) {
    const f = fixture({backend:false, frontend:false, mismatch});
    t.after(() => rmSync(f.root, {recursive:true, force:true}));
    const result = runPublish(f, {TEST_REGISTRY:mode,...receipt}, ['--check']);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readLines(join(f.state,'pushed.log')), []);
    assert.ok(readLines(f.githubOutput).includes('current=' + current));
    assert.equal(readLines(f.githubOutput).includes('backend_digest=' + backendDigest), current);
    assert.ok(!result.stderr.includes(token));
  }
});

test('missing or replaced recorded versions block checks and writes even if aliases match', t => {
  for (const args of [[],['--check']]) {
    for (const scenario of [
      {TEST_REGISTRY:'partial'}, {TEST_REGISTRY:'empty'}, {TEST_BACKEND_DIGEST:mismatchDigest},
      {TEST_FRONTEND_DIGEST:mismatchDigest}, {EXPECTED_BACKEND_DIGEST:''}, {EXPECTED_FRONTEND_DIGEST:'malformed'},
    ]) {
      const f = fixture();
      t.after(() => rmSync(f.root, {recursive:true,force:true}));
      const result = runPublish(f, {TEST_REGISTRY:'present', ...confirmed,...scenario}, args);
      assert.notEqual(result.status, 0, JSON.stringify(scenario));
      assert.match(result.stderr, /recorded/);
      assert.deepEqual(readLines(join(f.state,'pushed.log')), []);
      assert.equal(readFileSync(f.githubOutput,'utf8'),'');
    }
  }
});

test('complete versions without a receipt are pulled and tested before restoring evidence', t => {
  const f = fixture();
  t.after(() => rmSync(f.root, {recursive:true,force:true}));
  const result = runPublish(f, {TEST_REGISTRY:'present'});
  assert.equal(result.status,0,result.stderr);
  const log = readLines(join(f.state,'calls.log'));
  const smoke = log.indexOf('smoke private-owner/patron@' + backendDigest + ' private-owner/patron@' + frontendDigest);
  assert.ok(smoke >= 0 && smoke < log.findIndex(s => s.startsWith('docker buildx imagetools create')));
  assert.ok(!log.some(s => s.startsWith('docker push ')));
});

test('retry never overwrites an existing version and promotes the verified digest', t => {
  const f = fixture();
  t.after(() => rmSync(f.root, {recursive:true,force:true}));
  const result = runPublish(f, {TEST_REGISTRY:'partial'});
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(readLines(join(f.state,'pushed.log')), [
    'private-owner/patron:frontend-' + tag, 'private-owner/patron:backend-latest', 'private-owner/patron:frontend-latest',
  ]);
  assert.ok(readLines(join(f.state,'calls.log')).some(line =>
    line === 'docker buildx imagetools create --prefer-index=false --tag private-owner/patron:backend-latest private-owner/patron@' + backendDigest));
});

test('a registry error cannot be mistaken for an absent version', t => {
  for (const args of [[],['--check'],['--other']]) {
    const f = fixture();
    t.after(() => rmSync(f.root, {recursive:true,force:true}));
    const result = runPublish(f, {TEST_REGISTRY:'outage'}, args);
    assert.notEqual(result.status,0);
    assert.deepEqual(readLines(join(f.state,'pushed.log')), []);
    assert.equal(readFileSync(f.githubOutput,'utf8'),'');
  }
});

test('interrupted release tests pulled digests without credentials, blocks aliases on failure', t => {
  const f = fixture();
  t.after(() => rmSync(f.root, {recursive:true,force:true}));
  writeFileSync(join(f.state,'fail-smoke'),'');
  const result = runPublish(f, {TEST_REGISTRY:'partial'});
  assert.notEqual(result.status,0);
  assert.match(result.stderr,/smoke/i);
  const calls = readLines(join(f.state,'calls.log'));
  const backend = 'private-owner/patron@' + backendDigest;
  const frontend = 'private-owner/patron@' + frontendDigest;
  for (const ref of [backend,frontend]) assert.ok(calls.includes('docker pull --quiet ' + ref));
  assert.ok(calls.includes('smoke ' + backend + ' ' + frontend));
  assert.deepEqual(readLines(join(f.state,'pushed.log')),['private-owner/patron:frontend-' + tag]);
  assert.equal(readFileSync(f.githubOutput,'utf8'),'');
});
