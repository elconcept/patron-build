import { spawnSync } from 'node:child_process';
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

test('incomplete or interrupted runs have no proof and never log raw exceptions', async () => {
  const { executeSteps } = await import('./e2e/steps.mjs');
  for (const step of ORDER) {
    const emitted = [];
    let clean = 0;
    const actions = Object.fromEntries(ORDER.map(name => [name,async () => {
      if (name === 'cleanup') clean++;
      if (step === name) throw new Error('marker-to-hide');
    }]));
    await assert.rejects(executeSteps(actions,name => emitted.push(name)),err =>
      err.message.includes(step) && !err.message.includes('marker-to-hide'));
    assert.equal(clean,1);
    assert.throws(() => acceptanceProof(GOOD_ENV,emitted));
  }
});

test('operator issuance retry window is reported without replaying the POST', async () => {
  const { executeSteps } = await import('./e2e/steps.mjs');
  let calls = 0;
  const actions = Object.fromEntries(ORDER.map(name => [name,() => {}]));
  actions.bootstrap = () => { calls++; throw new Error('Repertorium issuance HTTP 429. Retry after 86385s.'); };
  await assert.rejects(executeSteps(actions,() => {}),/bootstrap.*HTTP 429.*86385s/);
  assert.equal(calls,1);
});

test('runner cannot start or produce proof from a pull request or local CI tags', () => {
  for (const args of [[],['--local'],['--skip'],['--e2e','--local']]) {
    const result = spawnSync(process.execPath,['tests/e2e/run.mjs',...args],{encoding:'utf8',
      env:{PATH:process.env.PATH,GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'pull_request',AZURE_DOCUMENT_KEY:'marker-to-hide'}});
    assert.notEqual(result.status,0);
    assert.doesNotMatch(result.stdout + result.stderr,/marker-to-hide|e2e_proof=|ERR_MODULE_NOT_FOUND|Cannot find module/);
  }
});

for (const target of ['surfaces', 'cleanup']) {
  test(`SIGTERM during ${target} fails with StepFailure, runs cleanup once, and yields no proof`, () => {
    const script = `
      import { execFileSync } from 'node:child_process';
      import { acceptanceProof, executeSteps, StepFailure, steps } from './tests/e2e/steps.mjs';
      const env = ${JSON.stringify(GOOD_ENV)};
      const target = ${JSON.stringify(target)};
      const controller = new AbortController();
      process.on('SIGTERM', () => controller.abort());
      const called = [];
      const actions = Object.fromEntries(steps.map(name => [name, () => {
        called.push(name);
        if (name === target) {
          execFileSync(process.execPath, ['-e', 'process.kill(process.ppid,"SIGTERM")']);
        }
      }]));
      let proof = null;
      let isStepFailure = false;
      let failureMessage = null;
      try {
        const completed = await executeSteps(actions, () => {}, controller.signal);
        proof = acceptanceProof(env, completed);
      } catch (error) {
        isStepFailure = error instanceof StepFailure;
        failureMessage = error?.message ?? null;
      }
      process.stdout.write(JSON.stringify({ proof, isStepFailure, failureMessage, called }));
    `;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH },
      timeout: 5000,
    });
    assert.equal(result.status, 0, result.stderr);
    const data = JSON.parse(result.stdout);
    assert.equal(data.proof, null);
    assert.equal(data.isStepFailure, true);
    assert.match(data.failureMessage ?? '', /^E2E failed at [a-z-]+ \(/);
    assert.equal(data.called.filter(name => name === 'cleanup').length, 1);
    const idx = data.called.indexOf(target);
    assert.notEqual(idx, -1);
    assert.deepEqual(data.called.slice(idx + 1).filter(name => name !== 'cleanup'), []);
  });
}

test('StepFailure bounds hostile, non-string, match and toString errors to the step name without leaking markers', async () => {
  const { executeSteps, StepFailure } = await import('./e2e/steps.mjs');
  const MARKER = 'PRIVATE-MARKER-PB068';
  let getterCalls = 0;
  let toStringCalls = 0;
  const hostile = [
    { message: 123, stack: 456 },
    { message: ['Repertorium issuance HTTP 429.'], stack: [MARKER] },
    { get message() { throw new Error(MARKER); }, stack: 'ignored' },
    { message: 'ignored', get stack() { throw new Error(MARKER); } },
    { get message() { return getterCalls++ === 0 ? 'Repertorium issuance HTTP 429.' : MARKER; } },
    { stack: { match: () => [MARKER] } },
    { message: { toString: () => MARKER }, stack: { toString: () => MARKER } },
    { message: { toString: () => (toStringCalls++ === 0 ? 'Repertorium issuance HTTP 429.' : MARKER) } },
    { toString: () => MARKER },
  ];

  for (const thrown of hostile) {
    let clean = 0;
    const actions = Object.fromEntries(ORDER.map(name => [name, () => {
      if (name === 'cleanup') clean++;
      if (name === 'scan') throw thrown;
    }]));
    await assert.rejects(executeSteps(actions, () => {}), err => {
      assert.ok(err instanceof StepFailure);
      const match = /^E2E failed at ([a-z-]+) \(([^()]+)\)$/.exec(err.message);
      assert.ok(match, `unexpected message: ${err.message}`);
      assert.equal(match[1], 'scan');
      assert.ok(!err.message.includes(MARKER));
      assert.ok(!String(err.stack ?? '').includes(MARKER));
      assert.equal(err.cause, undefined);
      return true;
    });
    assert.equal(clean, 1);
  }
});

test('SIGTERM during a sync call immediately after I/O poll fails with StepFailure and yields no proof', () => {
  const script = `
    import { execFileSync } from 'node:child_process';
    import { createServer } from 'node:http';
    import { acceptanceProof, executeSteps, StepFailure, steps } from './tests/e2e/steps.mjs';
    const env = ${JSON.stringify(GOOD_ENV)};
    const srv = createServer((req, res) => res.end('ok'));
    await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
    const url = 'http://127.0.0.1:' + srv.address().port + '/';
    const controller = new AbortController();
    process.on('SIGTERM', () => controller.abort());
    const called = [];
    const actions = Object.fromEntries(steps.map(name => [name, async () => {
      called.push(name);
      if (name === 'images') {
        await fetch(url);
        execFileSync(process.execPath, ['-e', 'process.kill(process.ppid,"SIGTERM")']);
      }
    }]));
    let proof = null;
    let isStepFailure = false;
    let failureMessage = null;
    try {
      const completed = await executeSteps(actions, () => {}, controller.signal);
      proof = acceptanceProof(env, completed);
    } catch (error) {
      isStepFailure = error instanceof StepFailure;
      failureMessage = error?.message ?? null;
    } finally {
      srv.close();
    }
    process.stdout.write(JSON.stringify({ proof, isStepFailure, failureMessage, called }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH },
    timeout: 5000,
  });
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout);
  assert.equal(data.proof, null);
  assert.equal(data.isStepFailure, true);
  assert.match(data.failureMessage ?? '', /^E2E failed at images \(/);
  assert.deepEqual(data.called, ['images', 'cleanup']);
});

test('StepFailure never leaks path-like Error messages, ignores error.stack, and restricts step names', async () => {
  const { executeSteps, StepFailure } = await import('./e2e/steps.mjs');
  const foreign = new StepFailure('foreign-step', new Error('x /runtime/private-marker-pb.mjs:123:4'));
  assert.equal(foreign.step, 'setup');
  assert.equal(foreign.message, 'E2E failed at setup (check failed)');
  assert.equal(foreign.cause, undefined);

  let messageGets = 0;
  let stackGets = 0;
  const nativeWithPath = new Error('x /runtime/private-marker-pb.mjs:123:4');
  const getterObj = {
    get message() { messageGets++; return 'Repertorium issuance HTTP 429.'; },
    get stack() { stackGets++; return '/runtime/private-marker-pb.mjs:123:4'; },
  };
  for (const thrown of [nativeWithPath, getterObj]) {
    const actions = Object.fromEntries(ORDER.map(name => [name, () => {
      if (name === 'bootstrap') throw thrown;
    }]));
    await assert.rejects(executeSteps(actions, () => {}), err => {
      assert.ok(err instanceof StepFailure);
      assert.equal(err.step, 'bootstrap');
      assert.ok(!err.message.includes('private-marker'));
      assert.equal(err.cause, undefined);
      return true;
    });
  }
  assert.equal(messageGets, 1);
  assert.equal(stackGets, 0);
});

test('SIGTERM during emit stops before the next step, runs cleanup once, and yields no proof', () => {
  const script = `
    import { execFileSync } from 'node:child_process';
    import { acceptanceProof, executeSteps, StepFailure, steps } from './tests/e2e/steps.mjs';
    const env = ${JSON.stringify(GOOD_ENV)};
    const controller = new AbortController();
    process.on('SIGTERM', () => controller.abort());
    const called = [];
    const actions = Object.fromEntries(steps.map(name => [name, () => { called.push(name); }]));
    const emit = name => {
      if (name === 'accounts') {
        execFileSync(process.execPath, ['-e', 'process.kill(process.ppid,"SIGTERM")']);
      }
    };
    let proof = null;
    let isStepFailure = false;
    let failureMessage = null;
    try {
      const completed = await executeSteps(actions, emit, controller.signal);
      proof = acceptanceProof(env, completed);
    } catch (error) {
      isStepFailure = error instanceof StepFailure;
      failureMessage = error?.message ?? null;
    }
    process.stdout.write(JSON.stringify({ proof, isStepFailure, failureMessage, called }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH },
    timeout: 5000,
  });
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout);
  assert.equal(data.proof, null);
  assert.equal(data.isStepFailure, true);
  assert.match(data.failureMessage ?? '', /^E2E failed at accounts \(/);
  assert.deepEqual(data.called, ['images', 'accounts', 'cleanup']);
});

test('cleanup failure after a step failure preserves primary step and bounded reason without leaking markers', async () => {
  const { executeSteps, StepFailure } = await import('./e2e/steps.mjs');
  const MARKER = 'PRIVATE-CLEANUP-MARKER';
  let clean = 0;
  const actions = Object.fromEntries(ORDER.map(name => [name, () => {
    if (name === 'bootstrap') throw new Error('Repertorium issuance HTTP 429. Retry after 86385s.');
    if (name === 'cleanup') {
      clean++;
      throw new Error('cleanup boom ' + MARKER);
    }
  }]));
  await assert.rejects(executeSteps(actions, () => {}), err => {
    assert.ok(err instanceof StepFailure);
    assert.equal(err.step, 'bootstrap');
    assert.equal(err.message, 'E2E failed at bootstrap (Repertorium issuance HTTP 429. Retry after 86385s.; cleanup failed)');
    assert.ok(!err.message.includes(MARKER));
    assert.ok(!String(err.stack ?? '').includes(MARKER));
    assert.equal(err.cause, undefined);
    return true;
  });
  assert.equal(clean, 1);
});

test('reporting failure during emit(cleanup) after a step failure does not falsely report cleanup failed', async () => {
  const { executeSteps, StepFailure } = await import('./e2e/steps.mjs');
  let clean = 0;
  const actions = Object.fromEntries(ORDER.map(name => [name, () => {
    if (name === 'bootstrap') throw new Error('Repertorium issuance HTTP 429. Retry after 86385s.');
    if (name === 'cleanup') clean++;
  }]));
  const emit = name => {
    if (name === 'cleanup') throw new Error('GITHUB_STEP_SUMMARY write denied');
  };
  await assert.rejects(executeSteps(actions, emit), err => {
    assert.ok(err instanceof StepFailure);
    assert.equal(err.step, 'bootstrap');
    assert.equal(err.message, 'E2E failed at bootstrap (Repertorium issuance HTTP 429. Retry after 86385s.)');
    assert.ok(!err.message.includes('cleanup failed'));
    return true;
  });
  assert.equal(clean, 1);
});
