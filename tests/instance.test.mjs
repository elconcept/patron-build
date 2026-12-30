import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edition } from '../tools/edition.mjs';
import { connectors } from '../tools/sources.mjs';
import { candidateImages } from './e2e/instance.mjs';

const digits = '0123456789abcdef';
const sha = (n) => digits[n % 16].repeat(40);

const sources = {
  patron: sha(1),
  mcp: Object.fromEntries(connectors.map((name, index) => [name, sha(index + 2)])),
};
const hash = 'a'.repeat(64);
const commit = 'd'.repeat(40);
const identity = { sources, hash, commit };

const backend = 'sha256:' + '1'.repeat(64);
const frontend = 'sha256:' + '2'.repeat(64);

const base = {
  GITHUB_ACTIONS: 'true',
  GITHUB_REPOSITORY: 'elconcept/patron-build',
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REF: 'refs/heads/main',
  EXPECTED_MAIN: commit,
  PATRON_APPROVED_RECIPE: hash,
  GITHUB_RUN_ID: '123456789',
  GITHUB_RUN_ATTEMPT: '1',
  DOCKERHUB_USERNAME: 'sample',
  EXPECTED_BACKEND_DIGEST: backend,
  EXPECTED_FRONTEND_DIGEST: frontend,
  NEXT_PUBLIC_SUPABASE_URL: 'https://auth.example.invalid',
  NEXT_PUBLIC_API_BASE_URL: 'https://auth.example.invalid/backend',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_publishable_patron_e2e_test',
};

function candidateEnv(overrides = {}) {
  const env = { ...base, ...overrides };
  if (!Object.hasOwn(overrides, 'IMAGE_TAG')) env.IMAGE_TAG = edition(sources, hash, env);
  return env;
}

const pair = (namespace = 'sample') => ({
  PATRON_BACKEND_IMAGE: namespace + '/patron@' + backend,
  PATRON_FRONTEND_IMAGE: namespace + '/patron@' + frontend,
});

const reject = (env, over = {}, pattern) =>
  assert.throws(() => candidateImages(env, { ...identity, ...over }), pattern);

const without = (env, key) => {
  const copy = { ...env };
  delete copy[key];
  return copy;
};

test('zwraca dokładnie parę kandydatów z digestami z env', () => {
  const result = candidateImages(candidateEnv(), identity);
  assert.deepEqual(result, pair());
  assert.deepEqual(Object.keys(result).sort(), ['PATRON_BACKEND_IMAGE', 'PATRON_FRONTEND_IMAGE']);
  assert.notEqual(result.PATRON_BACKEND_IMAGE, result.PATRON_FRONTEND_IMAGE);
});

test('wykorzystuje przekazane digesty obu obrazów', () => {
  const env = candidateEnv({
    EXPECTED_BACKEND_DIGEST: 'sha256:' + '3'.repeat(64),
    EXPECTED_FRONTEND_DIGEST: 'sha256:' + '4'.repeat(64),
  });
  assert.deepEqual(candidateImages(env, identity), {
    PATRON_BACKEND_IMAGE: 'sample/patron@sha256:' + '3'.repeat(64),
    PATRON_FRONTEND_IMAGE: 'sample/patron@sha256:' + '4'.repeat(64),
  });
});

test('przyjmuje push, schedule i workflow_dispatch', () => {
  for (const event of ['push', 'schedule', 'workflow_dispatch']) {
    assert.deepEqual(candidateImages(candidateEnv({ GITHUB_EVENT_NAME: event }), identity), pair());
  }
});

test('wynik nie zależy od process.env', () => {
  assert.deepEqual(candidateImages(candidateEnv(), identity), candidateImages(candidateEnv(), identity));
  const keys = ['GITHUB_ACTIONS', 'GITHUB_REPOSITORY', 'GITHUB_REF', 'GITHUB_EVENT_NAME',
    'EXPECTED_MAIN', 'PATRON_APPROVED_RECIPE', 'DOCKERHUB_USERNAME', 'IMAGE_TAG',
    'EXPECTED_BACKEND_DIGEST', 'EXPECTED_FRONTEND_DIGEST'];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  for (const key of keys) process.env[key] = 'tampered';
  try {
    assert.deepEqual(candidateImages(candidateEnv(), identity), pair());
  } finally {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});

test('akceptuje inną zgodną konfigurację publiczną i przestrzeń nazw', () => {
  const env = candidateEnv({
    NEXT_PUBLIC_SUPABASE_URL: 'https://other.example.invalid',
    NEXT_PUBLIC_API_BASE_URL: 'https://other.example.invalid/backend',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_publishable_other_e2e_test',
    DOCKERHUB_USERNAME: 'sample2',
  });
  assert.deepEqual(candidateImages(env, identity), pair('sample2'));
});

test('akceptuje też konfigurację loopback z /backend', () => {
  const env = candidateEnv({
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:8800',
    NEXT_PUBLIC_API_BASE_URL: 'http://127.0.0.1:8800/backend',
  });
  assert.deepEqual(candidateImages(env, identity), pair());
});

test('odrzuca pull_request i inne zdarzenia', () => {
  for (const event of ['pull_request', 'issues', '']) {
    reject(candidateEnv({ GITHUB_EVENT_NAME: event }), {}, /Unapproved acceptance inputs/);
  }
});

test('odrzuca obcy projekt, inną gałąź i środowisko poza Actions', () => {
  reject(candidateEnv({ GITHUB_REPOSITORY: 'someone/patron-build' }), {}, /Unapproved acceptance inputs/);
  reject(candidateEnv({ GITHUB_REPOSITORY: 'elconcept/other' }), {}, /Unapproved acceptance inputs/);
  reject(candidateEnv({ GITHUB_REF: 'refs/heads/dev' }), {}, /Unapproved acceptance inputs/);
  reject(candidateEnv({ GITHUB_REF: 'refs/tags/v1' }), {}, /Unapproved acceptance inputs/);
  reject(candidateEnv({ GITHUB_ACTIONS: 'false' }), {}, /Unapproved acceptance inputs/);
  reject(candidateEnv({ GITHUB_ACTIONS: undefined }), {}, /Unapproved acceptance inputs/);
});

test('odrzuca niespójny commit, recepturę i nieprawidłowy EXPECTED_MAIN', () => {
  reject(candidateEnv(), { commit: 'e'.repeat(40) }, /Unapproved acceptance inputs/);
  reject(candidateEnv(), { commit: 'HEAD' }, /Unapproved acceptance inputs/);
  reject(candidateEnv({ EXPECTED_MAIN: 'd'.repeat(39) }), {}, /Invalid env EXPECTED_MAIN/);
  reject(candidateEnv({ EXPECTED_MAIN: 'D'.repeat(40) }), {}, /Invalid env EXPECTED_MAIN/);
  reject(candidateEnv(), { hash: 'b'.repeat(64) }, /Unapproved acceptance inputs/);
  reject(candidateEnv(), { hash: 'xyz' }, /Unapproved acceptance inputs/);
  reject(candidateEnv({ PATRON_APPROVED_RECIPE: 'g'.repeat(64) }), {}, /Unapproved acceptance inputs/);
  reject(candidateEnv({ PATRON_APPROVED_RECIPE: 'a'.repeat(63) }), {}, /Unapproved acceptance inputs/);
});

test('odrzuca inny tag wydania', () => {
  reject(candidateEnv({ IMAGE_TAG: 'sha-' + 'b'.repeat(24) }), {}, /Unapproved acceptance inputs/);
  reject(candidateEnv({ IMAGE_TAG: 'latest' }), {}, /Invalid env IMAGE_TAG/);
  reject(candidateEnv({ IMAGE_TAG: 'sha-' + 'b'.repeat(24) + 'g' }), {}, /Invalid env IMAGE_TAG/);
  reject(without(candidateEnv(), 'IMAGE_TAG'), {}, /Invalid env IMAGE_TAG/);
});

test('odrzuca zmienione publiczne wejścia przy zachowanym tagu', () => {
  const tag = candidateEnv().IMAGE_TAG;
  for (const overrides of [
    { NEXT_PUBLIC_SUPABASE_URL: 'https://other.example.invalid', NEXT_PUBLIC_API_BASE_URL: 'https://other.example.invalid/backend' },
    { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_publishable_other_e2e_test' },
    { NEXT_PUBLIC_API_BASE_URL: 'https://auth.example.invalid/api' },
    { NEXT_PUBLIC_API_BASE_URL: 'https://api.example.invalid/backend' },
    { NEXT_PUBLIC_SUPABASE_URL: 'http://auth.example.invalid', NEXT_PUBLIC_API_BASE_URL: 'http://auth.example.invalid/backend' },
  ]) {
    reject(candidateEnv({ ...overrides, IMAGE_TAG: tag }), {}, /Unapproved acceptance inputs/);
  }
});

test('odrzuca zły testowy klucz sb_publishable_', () => {
  const env = candidateEnv();
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY = 'sb_secret_patron_e2e';
  reject(env, {}, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY must be a Supabase publishable key or anon JWT/);
});

test('odrzuca zmianę źródeł Patron i MCP', () => {
  const tag = candidateEnv().IMAGE_TAG;
  const fewer = { ...sources, mcp: { ...sources.mcp } };
  delete fewer.mcp.krs;
  for (const over of [
    { sources: { ...sources, patron: sha(9) } },
    { sources: { ...sources, mcp: { ...sources.mcp, saos: sha(10) } } },
    { sources: fewer },
    { sources: { ...sources, mcp: {} } },
  ]) {
    const env = candidateEnv();
    env.IMAGE_TAG = tag;
    reject(env, over, /Unapproved acceptance inputs/);
  }
});

test('odrzuca złą przestrzeń nazw Docker Hub', () => {
  for (const username of ['user@remote', '', 'Sample', 'a', 'patron/../x', 'x'.repeat(40), 42, null]) {
    reject(candidateEnv({ DOCKERHUB_USERNAME: username }), {}, /Invalid Hub namespace/);
  }
  reject(without(candidateEnv(), 'DOCKERHUB_USERNAME'), {}, /Invalid Hub namespace/);
});

test('odrzuca błędne i identyczne digesty', () => {
  for (const bad of ['malformed', '1'.repeat(64), 'sha256:' + '1'.repeat(63), 'sha256:' + 'A'.repeat(64), '', 42, null]) {
    reject(candidateEnv({ EXPECTED_BACKEND_DIGEST: bad }), {}, /Invalid env EXPECTED_BACKEND_DIGEST/);
    reject(candidateEnv({ EXPECTED_FRONTEND_DIGEST: bad }), {}, /Invalid env EXPECTED_FRONTEND_DIGEST/);
  }
  reject(candidateEnv({ EXPECTED_FRONTEND_DIGEST: backend }), {}, /Image digests must differ/);
  reject(without(candidateEnv(), 'EXPECTED_BACKEND_DIGEST'), {}, /Invalid env EXPECTED_BACKEND_DIGEST/);
  reject(without(candidateEnv(), 'EXPECTED_FRONTEND_DIGEST'), {}, /Invalid env EXPECTED_FRONTEND_DIGEST/);
});

test('odrzuca błędne identyfikatory uruchomienia', () => {
  for (const bad of ['0', '01', '-1', 'abc', '1.5', '1 ', ' 1', '', 42, null]) {
    reject(candidateEnv({ GITHUB_RUN_ID: bad }), {}, /Invalid env GITHUB_RUN_ID/);
    reject(candidateEnv({ GITHUB_RUN_ATTEMPT: bad }), {}, /Invalid env GITHUB_RUN_ATTEMPT/);
  }
  reject(without(candidateEnv(), 'GITHUB_RUN_ID'), {}, /Invalid env GITHUB_RUN_ID/);
  reject(without(candidateEnv(), 'GITHUB_RUN_ATTEMPT'), {}, /Invalid env GITHUB_RUN_ATTEMPT/);
});

test('wymaga wspólnego originu z /backend i bezpiecznego HTTPS', () => {
  reject(candidateEnv({ NEXT_PUBLIC_API_BASE_URL: 'https://api.example.invalid/backend' }), {}, /Expected isolated test origins/);
  reject(candidateEnv({ NEXT_PUBLIC_API_BASE_URL: 'https://auth.example.invalid/api' }), {}, /Expected isolated test origins/);
  reject(candidateEnv({ NEXT_PUBLIC_SUPABASE_URL: 'http://auth.example.invalid', NEXT_PUBLIC_API_BASE_URL: 'http://auth.example.invalid/backend' }), {}, /Expected isolated test origins/);
});

test('odrzuca brak każdego wymaganego klucza env', () => {
  const env = candidateEnv();
  const fixed = {
    IMAGE_TAG: /Invalid env IMAGE_TAG/,
    EXPECTED_BACKEND_DIGEST: /Invalid env EXPECTED_BACKEND_DIGEST/,
    EXPECTED_FRONTEND_DIGEST: /Invalid env EXPECTED_FRONTEND_DIGEST/,
    EXPECTED_MAIN: /Invalid env EXPECTED_MAIN/,
    GITHUB_RUN_ID: /Invalid env GITHUB_RUN_ID/,
    GITHUB_RUN_ATTEMPT: /Invalid env GITHUB_RUN_ATTEMPT/,
    DOCKERHUB_USERNAME: /Invalid Hub namespace/,
    GITHUB_ACTIONS: /Unapproved acceptance inputs/,
    GITHUB_REPOSITORY: /Unapproved acceptance inputs/,
    GITHUB_REF: /Unapproved acceptance inputs/,
    GITHUB_EVENT_NAME: /Unapproved acceptance inputs/,
    PATRON_APPROVED_RECIPE: /Unapproved acceptance inputs/,
  };
  for (const key of [...Object.keys(base), 'IMAGE_TAG']) {
    const pattern = fixed[key] ?? new RegExp(key, 'i');
    reject(without(env, key), {}, pattern);
  }
});

test('odrzuca błędny typ env i dziedziczone wartości', () => {
  for (const bad of [null, undefined, 'string', 42, true, [], () => {}]) {
    assert.throws(() => candidateImages(bad, identity));
  }
  assert.throws(() => candidateImages(Object.create(candidateEnv()), identity), /env/);
});

test('odrzuca niepełną tożsamość {sources, hash, commit}', () => {
  assert.throws(() => candidateImages(candidateEnv()));
  assert.throws(() => candidateImages(candidateEnv(), null));
  assert.throws(() => candidateImages(candidateEnv(), {}));
  assert.throws(() => candidateImages(candidateEnv(), { sources, hash }));
  assert.throws(() => candidateImages(candidateEnv(), { ...identity, commit: 'HEAD' }));
});
