import test from 'node:test';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { acceptanceProof, steps } from './e2e/steps.mjs';

const ORDER = [...steps];
const REQUIRED = [
  'IMAGE_TAG',
  'EXPECTED_BACKEND_DIGEST',
  'EXPECTED_FRONTEND_DIGEST',
  'EXPECTED_MAIN',
  'GITHUB_RUN_ID',
  'GITHUB_RUN_ATTEMPT',
];

const GOOD_ENV = {
  IMAGE_TAG: 'sha-' + 'a'.repeat(24),
  EXPECTED_BACKEND_DIGEST: 'sha256:' + '1'.repeat(64),
  EXPECTED_FRONTEND_DIGEST: 'sha256:' + '2'.repeat(64),
  EXPECTED_MAIN: '4'.repeat(40),
  GITHUB_RUN_ID: '12345',
  GITHUB_RUN_ATTEMPT: '1',
};

const proofOf = (env = GOOD_ENV) => createHash('sha256')
  .update([
    env.IMAGE_TAG,
    env.EXPECTED_BACKEND_DIGEST,
    env.EXPECTED_FRONTEND_DIGEST,
    env.EXPECTED_MAIN,
    env.GITHUB_RUN_ID,
    env.GITHUB_RUN_ATTEMPT,
  ].join('\n') + '\n')
  .digest('hex');

test('steps jest zamrożona i ma wymaganą kolejność identyfikatorów', () => {
  assert.equal(Object.isFrozen(steps), true);
  assert.deepEqual(ORDER, [
    'images', 'accounts', 'bootstrap', 'restart', 'inventory', 'mcp', 'templates',
    'case', 'scan', 'retrieval', 'chats', 'skills', 'tables', 'workflows',
    'research', 'docx-case', 'docx', 'surfaces', 'cleanup',
  ]);
  assert.equal(ORDER.length, 19);
  assert.equal(new Set(ORDER).size, ORDER.length, 'bez powtórzeń');
});

test('zwraca hex SHA256 dla kompletu kroków w dobrej kolejności i poprawnego env', () => {
  const result = acceptanceProof(GOOD_ENV, ORDER);
  assert.match(result, /^[0-9a-f]{64}$/);
  assert.equal(result, proofOf());
});

test('jest deterministyczna i nie zależy od process.env', () => {
  assert.equal(acceptanceProof(GOOD_ENV, ORDER), acceptanceProof(GOOD_ENV, ORDER));
  const original = process.env.IMAGE_TAG;
  process.env.IMAGE_TAG = 'tampered-' + 'z'.repeat(24);
  try {
    assert.equal(acceptanceProof(GOOD_ENV, ORDER), proofOf());
  } finally {
    if (original === undefined) delete process.env.IMAGE_TAG;
    else process.env.IMAGE_TAG = original;
  }
});

test('zmiana dowolnej wartości zmienia dowód', () => {
  const base = acceptanceProof(GOOD_ENV, ORDER);
  const variants = [
    { ...GOOD_ENV, IMAGE_TAG: 'sha-' + 'b'.repeat(24) },
    { ...GOOD_ENV, EXPECTED_BACKEND_DIGEST: 'sha256:' + '3'.repeat(64) },
    { ...GOOD_ENV, EXPECTED_FRONTEND_DIGEST: 'sha256:' + '3'.repeat(64) },
    { ...GOOD_ENV, EXPECTED_MAIN: '5'.repeat(40) },
    { ...GOOD_ENV, GITHUB_RUN_ID: '12346' },
    { ...GOOD_ENV, GITHUB_RUN_ATTEMPT: '2' },
  ];
  for (const env of variants) {
    assert.notEqual(acceptanceProof(env, ORDER), base);
  }
});

test('odrzuca nieprawidłową tablicę completed', () => {
  const bad = [
    null, undefined, {}, 'string', 42, true,
    [], // za mało kroków
    ORDER.slice(0, -1), // brakuje sprzątania
    ORDER.slice(1), // dziura na początku (brakuje images)
    [...ORDER.slice(0, 7), ...ORDER.slice(8)], // brakuje case
    [...ORDER, 'unknown'], // dodatkowy krok
    [...ORDER, 'images'], // powtórzenie
    [ORDER[1], ORDER[0], ...ORDER.slice(2)], // zmieniona kolejność
    ORDER.map((name, i) => (i === 3 ? 42 : name)), // nie-nazwa w środku
  ];
  for (const completed of bad) {
    assert.throws(() => acceptanceProof(GOOD_ENV, completed), /completed/);
  }
});

test('odrzuca tablicę z luką (sparse array) i nieciągłą listą', () => {
  const sparse = [...ORDER];
  delete sparse[4]; // luka w inventory
  assert.equal(sparse.length, ORDER.length);
  assert.throws(() => acceptanceProof(GOOD_ENV, sparse), /completed/);
});

test('odrzuca niewłaściwą tożsamość z env (tylko stringi)', () => {
  const notObjects = [null, undefined, [], 'string', 42, true];
  for (const env of notObjects) {
    assert.throws(() => acceptanceProof(env, ORDER), /env/);
  }

  for (const key of REQUIRED) {
    assert.throws(
      () => acceptanceProof({ ...GOOD_ENV, [key]: undefined }, ORDER),
      new RegExp(key, 'i'),
    );
    assert.throws(
      () => acceptanceProof({ ...GOOD_ENV, [key]: 42 }, ORDER),
      new RegExp(key, 'i'),
    );
    assert.throws(
      () => acceptanceProof({ ...GOOD_ENV, [key]: null }, ORDER),
      new RegExp(key, 'i'),
    );
    assert.throws(
      () => acceptanceProof({ ...GOOD_ENV, [key]: {} }, ORDER),
      new RegExp(key, 'i'),
    );
    assert.throws(
      () => acceptanceProof({ ...GOOD_ENV, [key]: '' }, ORDER),
      new RegExp(key, 'i'),
    );
  }
});

test('odrzuca nieprawidłowe formaty zgodnie z publish.sh --promote', () => {
  assert.throws(() => acceptanceProof({ ...GOOD_ENV, IMAGE_TAG: 'latest' }, ORDER), /IMAGE_TAG/);
  assert.throws(() => acceptanceProof({ ...GOOD_ENV, IMAGE_TAG: 'sha-' + 'a'.repeat(23) }, ORDER), /IMAGE_TAG/);
  assert.throws(() => acceptanceProof({ ...GOOD_ENV, IMAGE_TAG: 'sha-' + 'a'.repeat(24) + 'g' }, ORDER), /IMAGE_TAG/);
  assert.throws(() => acceptanceProof({ ...GOOD_ENV, IMAGE_TAG: 'SHA-' + 'a'.repeat(24) }, ORDER), /IMAGE_TAG/);

  assert.throws(() => acceptanceProof({ ...GOOD_ENV, EXPECTED_BACKEND_DIGEST: 'sha256:' + '1'.repeat(63) }, ORDER), /EXPECTED_BACKEND_DIGEST/);
  assert.throws(() => acceptanceProof({ ...GOOD_ENV, EXPECTED_BACKEND_DIGEST: 'sha256:' + '1'.repeat(65) }, ORDER), /EXPECTED_BACKEND_DIGEST/);
  assert.throws(() => acceptanceProof({ ...GOOD_ENV, EXPECTED_BACKEND_DIGEST: 'sha256:' + 'g'.repeat(64) }, ORDER), /EXPECTED_BACKEND_DIGEST/);
  assert.throws(() => acceptanceProof({ ...GOOD_ENV, EXPECTED_BACKEND_DIGEST: '1'.repeat(64) }, ORDER), /EXPECTED_BACKEND_DIGEST/);

  assert.throws(() => acceptanceProof({ ...GOOD_ENV, EXPECTED_FRONTEND_DIGEST: 'sha256:' + '2'.repeat(63) }, ORDER), /EXPECTED_FRONTEND_DIGEST/);
  assert.throws(() => acceptanceProof({ ...GOOD_ENV, EXPECTED_FRONTEND_DIGEST: 'sha256:' + 'z'.repeat(64) }, ORDER), /EXPECTED_FRONTEND_DIGEST/);

  assert.throws(
    () => acceptanceProof({ ...GOOD_ENV, EXPECTED_FRONTEND_DIGEST: GOOD_ENV.EXPECTED_BACKEND_DIGEST }, ORDER),
    /differ|różnią/,
  );

  assert.throws(() => acceptanceProof({ ...GOOD_ENV, EXPECTED_MAIN: '4'.repeat(39) }, ORDER), /EXPECTED_MAIN/);
  assert.throws(() => acceptanceProof({ ...GOOD_ENV, EXPECTED_MAIN: '4'.repeat(41) }, ORDER), /EXPECTED_MAIN/);
  assert.throws(() => acceptanceProof({ ...GOOD_ENV, EXPECTED_MAIN: 'G'.repeat(40) }, ORDER), /EXPECTED_MAIN/);

  for (const bad of ['', '0', '01', 'abc', '1.5', '-1', ' 1', '1 ']) {
    assert.throws(() => acceptanceProof({ ...GOOD_ENV, GITHUB_RUN_ID: bad }, ORDER), /GITHUB_RUN_ID/);
    assert.throws(() => acceptanceProof({ ...GOOD_ENV, GITHUB_RUN_ATTEMPT: bad }, ORDER), /GITHUB_RUN_ATTEMPT/);
  }
});

test('sprawdza tożsamość i kompletność niezależnie', () => {
  assert.throws(() => acceptanceProof(GOOD_ENV, [...ORDER].reverse()), /completed/);
  assert.throws(() => acceptanceProof({}, ORDER), /IMAGE_TAG|env/);
});

test('only explicit inputs and completed steps are accepted', () => {
  assert.throws(() => acceptanceProof(Object.create(GOOD_ENV),ORDER));
  const names = [...ORDER];
  delete names[3];
  Object.setPrototypeOf(names,ORDER);
  assert.throws(() => acceptanceProof(GOOD_ENV,names));
  assert.equal(acceptanceProof(GOOD_ENV,ORDER),'25be7ffb7ec38a0bf680fad32a24341aa9e1c792dd1bf32b3c632b2c88560526');
});
