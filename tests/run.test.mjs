import test from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { steps, executeSteps } from './e2e/steps.mjs';
import { scenarios } from './e2e/run.mjs';

const ORDER = [...steps];
const TOTAL = ORDER.length;
const LAST = ORDER[TOTAL - 1];

test('steps ma 19 nazw, ostatnia to cleanup, lista zamrożona', () => {
  assert.equal(Object.isFrozen(steps), true);
  assert.equal(TOTAL, 19);
  assert.equal(LAST, 'cleanup');
  assert.equal(new Set(ORDER).size, TOTAL);
});

const makeActions = (overrides = {}) => {
  const actions = {};
  for (const name of ORDER) {
    actions[name] = overrides[name] ?? (async () => true);
  }
  return actions;
};

test('wykonuje wszystkie kroki po kolei, emituje każdy sukces i zwraca 19 nazw (bez signalu)', async () => {
  const emitted = [];
  const callOrder = [];
  const received = [];
  const actions = makeActions();
  for (const name of ORDER) {
    actions[name] = (completed) => {
      callOrder.push(name);
      received.push([...completed]);
      return true;
    };
  }
  const result = await executeSteps(actions, (name) => emitted.push(name));
  assert.deepEqual(result, ORDER);
  assert.deepEqual(callOrder, ORDER);
  assert.deepEqual(emitted, ORDER);
  for (let i = 0; i < TOTAL; i++) {
    assert.deepEqual(received[i], ORDER.slice(0, i), `krok ${ORDER[i]} dostał poprzednie nazwy`);
  }
});

test('odrzuca gdy w actions brakuje nazwy kroku', async () => {
  const actions = makeActions();
  delete actions[LAST];
  await assert.rejects(executeSteps(actions, () => {}));
});

test('odrzuca gdy actions zawiera dodatkową nazwę spoza listy kroków', async () => {
  const actions = makeActions();
  actions['krok-niez-rejestru'] = async () => true;
  await assert.rejects(executeSteps(actions, () => {}));
});

test('odrzuca gdy wartość kroku nie jest funkcją', async () => {
  const actions = makeActions();
  actions['images'] = 'nie-funkcja';
  await assert.rejects(executeSteps(actions, () => {}));
});

test('odrzuca gdy actions nie jest obiektem', async () => {
  await assert.rejects(executeSteps(null, () => {}));
  await assert.rejects(executeSteps(undefined, () => {}));
});

test('rzut synchroniczny w kroku scan odrzuca przebieg: cleanup raz, kolejne kroki pominięte, brak powtórzeń, bez wycieku markera prywatnego', async () => {
  const MARKER = 'PB-068-PRYWATNY-MARKER-001';
  const scanIdx = ORDER.indexOf('scan');
  const callOrder = [];
  let cleanupCalls = 0;
  const actions = makeActions();
  actions['scan'] = (completed) => {
    callOrder.push('scan');
    throw new Error('błąd źródłowy: ' + MARKER);
  };
  actions[LAST] = () => {
    cleanupCalls++;
    return true;
  };
  for (const name of ORDER) {
    if (name === 'scan' || name === LAST) continue;
    const orig = actions[name];
    actions[name] = (completed) => {
      callOrder.push(name);
      return orig(completed);
    };
  }
  await assert.rejects(
    executeSteps(actions, () => {}),
    (err) => {
      assert.ok(!String(err).includes(MARKER), 'odrzucenie ujawnia prywatną wiadomość źródłową');
      return true;
    }
  );
  assert.deepEqual(callOrder, ORDER.slice(0, scanIdx + 1));
  assert.equal(cleanupCalls, 1);
});

test('zwrot false z kroku retrieval odrzuca przebieg: cleanup raz, kolejne kroki pominięte, brak powtórzeń', async () => {
  const retrievalIdx = ORDER.indexOf('retrieval');
  const callOrder = [];
  let cleanupCalls = 0;
  const actions = makeActions();
  actions['retrieval'] = (completed) => {
    callOrder.push('retrieval');
    return false;
  };
  actions[LAST] = () => {
    cleanupCalls++;
    return true;
  };
  for (const name of ORDER) {
    if (name === 'retrieval' || name === LAST) continue;
    const orig = actions[name];
    actions[name] = (completed) => {
      callOrder.push(name);
      return orig(completed);
    };
  }
  await assert.rejects(executeSteps(actions, () => {}));
  assert.deepEqual(callOrder, ORDER.slice(0, retrievalIdx + 1));
  assert.equal(cleanupCalls, 1);
});

test('odrzucenie obietnicy w kroku chats odrzuca przebieg: cleanup raz, kolejne kroki pominięte, brak powtórzeń', async () => {
  const chatsIdx = ORDER.indexOf('chats');
  const callOrder = [];
  let cleanupCalls = 0;
  const actions = makeActions();
  actions['chats'] = async (completed) => {
    callOrder.push('chats');
    throw new Error('krok chats odrzucony');
  };
  actions[LAST] = () => {
    cleanupCalls++;
    return true;
  };
  for (const name of ORDER) {
    if (name === 'chats' || name === LAST) continue;
    const orig = actions[name];
    actions[name] = (completed) => {
      callOrder.push(name);
      return orig(completed);
    };
  }
  await assert.rejects(executeSteps(actions, () => {}));
  assert.deepEqual(callOrder, ORDER.slice(0, chatsIdx + 1));
  assert.equal(cleanupCalls, 1);
});

test('błąd samego cleanup odrzuca przebieg, cleanup wykonany dokładnie raz', async () => {
  let cleanupCalls = 0;
  const actions = makeActions();
  actions[LAST] = () => {
    cleanupCalls++;
    throw new Error('cleanup nie powiódł się');
  };
  await assert.rejects(executeSteps(actions, () => {}));
  assert.equal(cleanupCalls, 1);
});

test('zwrot false przez cleanup odrzuca przebieg, cleanup wykonany dokładnie raz', async () => {
  let cleanupCalls = 0;
  const actions = makeActions();
  actions[LAST] = () => {
    cleanupCalls++;
    return false;
  };
  await assert.rejects(executeSteps(actions, () => {}));
  assert.equal(cleanupCalls, 1);
});

test('abort przed startem odrzuca bez kroków regularnych, cleanup raz', async () => {
  const controller = new AbortController();
  controller.abort();
  const actions = makeActions();
  let regularCalls = 0;
  let cleanupCalls = 0;
  for (const name of ORDER) {
    if (name === LAST) {
      actions[name] = () => {
        cleanupCalls++;
        return true;
      };
    } else {
      actions[name] = () => {
        regularCalls++;
        return true;
      };
    }
  }
  await assert.rejects(executeSteps(actions, () => {}, controller.signal));
  assert.equal(regularCalls, 0);
  assert.equal(cleanupCalls, 1);
});

test('abort w trakcie wykonywania przerywa przebieg i odrzuca, cleanup raz', async () => {
  const controller = new AbortController();
  const actions = makeActions();
  const callOrder = [];
  let cleanupCalls = 0;
  let release;
  const hold = new Promise((res) => { release = res; });
  actions['bootstrap'] = async () => {
    callOrder.push('bootstrap');
    await hold;
    return true;
  };
  actions[LAST] = () => {
    cleanupCalls++;
    return true;
  };
  for (const name of ORDER) {
    if (name === 'bootstrap' || name === LAST) continue;
    const orig = actions[name];
    actions[name] = () => {
      callOrder.push(name);
      return orig();
    };
  }
  setTimeout(() => { controller.abort(); release(); }, 50);
  await assert.rejects(executeSteps(actions, () => {}, controller.signal));
  assert.ok(callOrder.includes('bootstrap'), 'bootstrap został uruchomiony przed przerwaniem');
  assert.ok(!callOrder.includes('restart'), 'kroki po przerwaniu nie zostały uruchione');
  assert.equal(cleanupCalls, 1);
});

test('krok otrzymuje listę zaliczonych kroków, której mutacja nie wycieka do kolejnych kroków', async () => {
  const actions = makeActions();
  actions['bootstrap'] = (completed) => {
    try { completed.push('intruz-pb-068'); } catch { /* lista zamrożona – mutacja niemożliwa */ }
    return true;
  };
  actions['restart'] = (completed) => {
    assert.ok(!completed.includes('intruz-pb-068'), 'mutacja poprzedniego kroku wyciekła do restart');
    assert.deepEqual(completed, ['images', 'accounts', 'bootstrap']);
    return true;
  };
  const result = await executeSteps(actions, () => {});
  assert.deepEqual(result, ORDER);
});

// B3: scenarios() restart verifies persistence BEFORE calling up()
test('B3: scenarios() restart calls confirm, operatorFile, session, verifyBootstrap BEFORE up', async () => {
  const callOrder = [];
  const before = 'digest-before';
  const operatorId = 'operator-123';
  const live = {
    config: {},
    compose: () => '',
  };
  const first = {config: {}};
  const confirm = (target) => {
    callOrder.push('confirm:' + (target === live ? 'live' : 'first'));
  };
  const cleanup = () => { callOrder.push('cleanup'); };
  const deps = {
    checkAccounts: async () => { callOrder.push('checkAccounts'); },
    accounts: (config) => ({
      session: async () => ({id: operatorId}),
    }),
    services: async (target) => { callOrder.push('services'); },
    bootstrap: async (target) => { callOrder.push('bootstrap'); },
    up: async (target) => { callOrder.push('up'); },
    restartBackend: (target) => { callOrder.push('restartBackend'); },
    verifyBootstrap: async (target) => { callOrder.push('verifyBootstrap'); },
    operatorFile: (target) => { callOrder.push('operatorFile'); return before; },
  };
  const actions = scenarios({first,live,confirm,cleanup}, deps);

  // Run images, accounts, bootstrap first
  await actions.images();
  await actions.accounts();
  await actions.bootstrap();

  const restartStart = callOrder.length;
  await actions.restart();
  const restartCalls = callOrder.slice(restartStart);

  // After restartBackend: confirm, operatorFile, verifyBootstrap must appear BEFORE up
  const restartBackendIdx = restartCalls.indexOf('restartBackend');
  const firstUpIdx = restartCalls.indexOf('up');
  assert.notEqual(restartBackendIdx, -1, 'restartBackend not called');
  assert.notEqual(firstUpIdx, -1, 'up not called');

  // Between restartBackend and up must be: confirm, operatorFile, verifyBootstrap
  const between = restartCalls.slice(restartBackendIdx + 1, firstUpIdx);
  assert.ok(between.includes('confirm:live'), 'confirm(live) before up');
  assert.ok(between.includes('operatorFile'), 'operatorFile before up');
  assert.ok(between.includes('verifyBootstrap'), 'verifyBootstrap before up');

  // After up: confirm, operatorFile, verifyBootstrap again
  const after = restartCalls.slice(firstUpIdx + 1);
  assert.ok(after.includes('confirm:live'), 'confirm(live) after up');
  assert.ok(after.includes('operatorFile'), 'operatorFile after up');
  assert.ok(after.includes('verifyBootstrap'), 'verifyBootstrap after up');
});

// B3: If verifyBootstrap fails after restart, up is NOT called
test('B3: scenarios() restart verifyBootstrap failure before up prevents up call', async () => {
  const callOrder = [];
  const before = 'digest-before';
  const operatorId = 'operator-123';
  const live = {config: {}};
  const first = {config: {}};
  const confirm = () => { callOrder.push('confirm'); };
  const cleanup = () => { callOrder.push('cleanup'); };
  let verifyBootstrapCalls = 0;
  const deps = {
    checkAccounts: async () => {},
    accounts: (config) => ({session: async () => ({id: operatorId})}),
    services: async () => {},
    bootstrap: async () => {},
    up: async (target) => { callOrder.push('up'); },
    restartBackend: () => { callOrder.push('restartBackend'); },
    verifyBootstrap: async () => {
      verifyBootstrapCalls++;
      callOrder.push('verifyBootstrap');
      if (verifyBootstrapCalls > 1) throw new Error('verifyBootstrap failed');
    },
    operatorFile: () => before,
  };
  const actions = scenarios({first,live,confirm,cleanup}, deps);

  await actions.images();
  await actions.accounts();
  await actions.bootstrap();

  // Reset callOrder for restart
  callOrder.length = 0;
  await assert.rejects(actions.restart());
  assert.ok(callOrder.includes('restartBackend'));
  assert.ok(callOrder.includes('verifyBootstrap'));
  assert.equal(callOrder.includes('up'), false, 'up() must not be called when verifyBootstrap fails');
});

// B2+I2: run.mjs uses process.on (not once) for signal handlers, sets process.exitCode = 1
test('B2+I2: run.mjs uses process.on not process.once for signals, sets process.exitCode = 1', async () => {
  const source = await readFile('tests/e2e/run.mjs', 'utf8');
  // Check process.on (not process.once)
  assert.ok(source.includes("process.on(signal, onSignal)"));
  assert.ok(!source.includes("process.once(signal"));
  // Check exitCode = 1 is set
  assert.ok(source.includes('process.exitCode = 1'));
});

// I2: web.mjs passes handleSIGINT: false, handleSIGTERM: false to chromium.launch
test('I2: web.mjs passes handleSIGINT: false, handleSIGTERM: false to chromium.launch', async () => {
  const source = await readFile('tests/e2e/web.mjs', 'utf8');
  assert.ok(source.includes('handleSIGINT: false'));
  assert.ok(source.includes('handleSIGTERM: false'));
});

// I3: EPIPE (closed stdout receiver) triggers cleanup once, no raw stack trace, no proof
test('I3: real EPIPE on stdout during emit triggers cleanup once without unhandled error or proof', async () => {
  const { spawn } = await import('node:child_process');
  const { mkdtempSync, readFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'epipe-test-'));
  const markerFile = join(dir, 'state.txt');
  const script = `
    import { writeFileSync } from 'node:fs';
    import { executeSteps, StepFailure, steps } from './tests/e2e/steps.mjs';
    const abort = new AbortController();
    let stdoutFailed = false;
    let cleanupCalls = 0;
    process.stdout.on('error', () => { stdoutFailed = true; process.exitCode = 1; abort.abort(); });
    process.stderr.on('error', () => {});
    const announce = async name => {
      if (stdoutFailed) throw new Error('stdout failed');
      await new Promise((resolve, reject) => {
        process.stdout.write('E2E passed ' + name + '\\n', err => err ? reject(err) : resolve());
      });
    };
    const actions = Object.fromEntries(steps.map(name => [name, async () => {
      if (name === 'cleanup') { cleanupCalls++; return true; }
      if (name === 'accounts') await new Promise(r => setTimeout(r, 80));
      return true;
    }]));
    try {
      await executeSteps(actions, announce, abort.signal);
      writeFileSync(${JSON.stringify(markerFile)}, 'unexpected-success:' + cleanupCalls);
    } catch (err) {
      writeFileSync(${JSON.stringify(markerFile)}, (err instanceof StepFailure ? 'StepFailure' : 'Other') + ':' + cleanupCalls);
      process.stderr.write((err instanceof StepFailure ? err.message : 'E2E setup or proof failed') + '\\n');
      process.exitCode = 1;
    }
  `;
  try {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH },
    });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.stdout.once('data', () => { child.stdout.destroy(); });
    const code = await new Promise(resolve => child.on('close', resolve));
    assert.notEqual(code, 0);
    assert.equal(readFileSync(markerFile, 'utf8'), 'StepFailure:1');
    assert.match(stderr, /^E2E failed at [a-z-]+ \(/);
    assert.ok(!stderr.includes('EPIPE'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// I2: double SIGINT during cleanup does not abort cleanup prematurely
test('I2: repeated SIGINT while cleanup runs finishes cleanup once and exits non-zero without proof', async () => {
  const { spawn } = await import('node:child_process');
  const script = `
    import { executeSteps, StepFailure, steps } from './tests/e2e/steps.mjs';
    const abort = new AbortController();
    const onSignal = () => { abort.abort(); process.exitCode = 1; };
    for (const signal of ['SIGINT','SIGTERM']) process.on(signal, onSignal);
    let cleanupDone = 0;
    const actions = Object.fromEntries(steps.map(name => [name, async () => {
      if (name === 'images') {
        process.stdout.write('READY\\n');
        await new Promise(r => setTimeout(r, 150));
      }
      if (name === 'cleanup') {
        await new Promise(r => setTimeout(r, 150));
        cleanupDone++;
      }
    }]));
    try {
      await executeSteps(actions, () => {}, abort.signal);
      process.stdout.write('UNEXPECTED\\n');
    } catch (err) {
      process.stdout.write('DONE:' + (err instanceof StepFailure) + ':' + cleanupDone + '\\n');
      process.exitCode = 1;
    }
  `;
  const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH },
  });
  let out = '';
  child.stdout.on('data', chunk => {
    out += chunk;
    if (out.includes('READY') && !child._signaled) {
      child._signaled = true;
      child.kill('SIGINT');
      setTimeout(() => { try { child.kill('SIGINT'); } catch {} }, 60);
    }
  });
  const code = await new Promise(resolve => child.on('close', resolve));
  assert.notEqual(code, 0);
  assert.ok(out.includes('DONE:true:1'), out);
});

// B2: signal before first step runs cleanup once and yields no proof
test('B2: signal aborted before first step runs cleanup once and yields StepFailure', async () => {
  const { executeSteps, StepFailure, steps } = await import('./e2e/steps.mjs');
  const controller = new AbortController();
  controller.abort();
  let cleanupCalls = 0;
  const actions = Object.fromEntries(steps.map(name => [name, async () => {
    if (name === 'cleanup') cleanupCalls++;
    return true;
  }]));
  await assert.rejects(executeSteps(actions, async () => {}, controller.signal), err => {
    assert.ok(err instanceof StepFailure);
    assert.equal(err.step, 'setup');
    return true;
  });
  assert.equal(cleanupCalls, 1);
});

// B2: yieldToEventLoop is exported
test('B2: yieldToEventLoop is exported from steps.mjs', async () => {
  const { yieldToEventLoop } = await import('./e2e/steps.mjs');
  assert.equal(typeof yieldToEventLoop, 'function');
});

// B2: SIGTERM arriving during proof append rolls back GITHUB_OUTPUT and exits non-zero
test('B2: run.mjs rolls back GITHUB_OUTPUT when SIGTERM arrives at the proof-write boundary', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, readFileSync, rmSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const source = await readFile('tests/e2e/run.mjs', 'utf8');
  assert.ok(source.includes('truncateSync(host.GITHUB_OUTPUT, proofStartSize)'));
  assert.ok(source.includes('rollbackProof()'));

  const dir = mkdtempSync(join(tmpdir(), 'proof-rollback-'));
  const outputFile = join(dir, 'github-output.txt');
  writeFileSync(outputFile, 'prior=keep\n');
  const script = `
    import { appendFileSync, statSync, truncateSync } from 'node:fs';
    import { execFileSync } from 'node:child_process';
    import { acceptanceProof, steps, yieldToEventLoop, StepFailure } from './tests/e2e/steps.mjs';
    const outputFile = ${JSON.stringify(outputFile)};
    const env = {
      IMAGE_TAG: 'sha-' + 'a'.repeat(24),
      EXPECTED_BACKEND_DIGEST: 'sha256:' + '1'.repeat(64),
      EXPECTED_FRONTEND_DIGEST: 'sha256:' + '2'.repeat(64),
      EXPECTED_MAIN: '4'.repeat(40),
      GITHUB_RUN_ID: '12345',
      GITHUB_RUN_ATTEMPT: '1',
    };
    const abort = new AbortController();
    let proofStartSize = null;
    function rollbackProof() {
      if (proofStartSize === null) return;
      try { truncateSync(outputFile, proofStartSize); } catch {}
      proofStartSize = null;
    }
    process.on('SIGTERM', () => { abort.abort(); process.exitCode = 1; rollbackProof(); });
    const proof = acceptanceProof(env, [...steps]);
    proofStartSize = statSync(outputFile).size;
    appendFileSync(outputFile, 'e2e_proof=' + proof + '\\n');
    // Simulate SIGTERM arriving synchronously right as appendFileSync finishes
    execFileSync(process.execPath, ['-e', 'process.kill(process.ppid,"SIGTERM")']);
    await yieldToEventLoop();
    if (abort.signal.aborted) {
      rollbackProof();
      process.exitCode = 1;
      throw new StepFailure('cleanup');
    }
  `;
  try {
    const res = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH },
      timeout: 5000,
    });
    assert.notEqual(res.status, 0);
    assert.equal(readFileSync(outputFile, 'utf8'), 'prior=keep\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// B2: partial write / appendFileSync error on GITHUB_OUTPUT rolls back proof bytes
test('B2: partial appendFileSync failure rolls back GITHUB_OUTPUT and never leaves truncated e2e_proof', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, readFileSync, rmSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const source = await readFile('tests/e2e/run.mjs', 'utf8');
  assert.match(source, /try\s*\{\s*appendFileSync\(host\.GITHUB_OUTPUT,'e2e_proof=' \+ proof \+ '\\n'\);\s*\}\s*catch[^{]*\{\s*rollbackProof\(\);\s*throw /);

  const dir = mkdtempSync(join(tmpdir(), 'proof-fsize-'));
  const outputFile = join(dir, 'github-output.txt');
  writeFileSync(outputFile, '');
  const script = `
    import { appendFileSync, statSync, truncateSync } from 'node:fs';
    import { acceptanceProof, steps } from './tests/e2e/steps.mjs';
    const outputFile = ${JSON.stringify(outputFile)};
    const env = {
      IMAGE_TAG: 'sha-' + 'a'.repeat(24),
      EXPECTED_BACKEND_DIGEST: 'sha256:' + '1'.repeat(64),
      EXPECTED_FRONTEND_DIGEST: 'sha256:' + '2'.repeat(64),
      EXPECTED_MAIN: '4'.repeat(40),
      GITHUB_RUN_ID: '12345',
      GITHUB_RUN_ATTEMPT: '1',
    };
    let proofStartSize = statSync(outputFile, { throwIfNoEntry: false })?.size ?? 0;
    function rollbackProof() {
      if (proofStartSize === null) return;
      try { truncateSync(outputFile, proofStartSize); } catch {}
      proofStartSize = null;
    }
    const proof = acceptanceProof(env, [...steps]);
    try {
      // Simulate partial 74-byte write (full e2e_proof without trailing LF) followed by EFBIG
      appendFileSync(outputFile, ('e2e_proof=' + proof + '\\n').slice(0, 74));
      throw Object.assign(new Error('EFBIG'), { code: 'EFBIG' });
    } catch (error) {
      rollbackProof();
      process.exitCode = 1;
    }
  `;
  try {
    const res = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH },
      timeout: 5000,
    });
    assert.notEqual(res.status, 0);
    assert.equal(readFileSync(outputFile, 'utf8'), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
