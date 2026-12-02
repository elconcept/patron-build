'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { upgrade, watcherIdentity, runtimePlan, resourcePlan, snapshotPlan, verifyApplicationLaunch } = require('./upgrade.cjs');
const config = { home: 'C:\\Users\\Example\\PatronOverlay', nodePath: 'C:\\Program Files\\nodejs\\node.exe' };

test('only the exact watcher process generation is eligible to stop', () => {
  const owner = { pid: 123, birth: '123456' };
  const processInfo = { pid: 123, birth: '123456', executable: config.nodePath, commandLine: '"' + config.nodePath + '" "' + config.home + '\\controller.cjs" watch' };
  assert.equal(watcherIdentity(owner, processInfo, config), 'owned');
  assert.equal(watcherIdentity(owner, null, config), 'absent');
  assert.equal(watcherIdentity(owner, { ...processInfo, birth: '654321' }, config), 'stale');
  assert.throws(() => watcherIdentity(owner, { ...processInfo, commandLine: processInfo.commandLine.replace(' watch', ' update job.json') }, config), /identity/);
  assert.throws(() => watcherIdentity(owner, { ...processInfo, executable: 'C:\\Other\\node.exe' }, config), /identity/);
  assert.throws(() => watcherIdentity({ pid: 123 }, processInfo, config), /identity/);
});

test('upgrade restoration includes a UI file changed only by its configured title translation', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-upgrade-title-'));
  try {
    const resources = path.join(root, 'resources');
    fs.mkdirSync(path.join(resources, 'backend/dist'), { recursive: true });
    const backend = path.join(resources, 'backend/dist/example.js');
    fs.writeFileSync(backend, 'const value = 1;\n');
    const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/picker-1.4.0.txt'), 'utf8')
      + 'const imported={a:u};function visible(e){return u.filter(t=>t.group===e)}function selected(j){return u.find(e=>e.id===j)?.label}function available(e,n){let s=imported.a.find(t=>t.id===e);if(!s)return!1;if("Lokalny"===s.group)return!0;return n;}';
    const picker = require('./ui.cjs').patchBuiltUi(fixture);
    for (const part of ['server/chunks', 'static/chunks']) {
      const directory = path.join(resources, 'frontend/.next', part);
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(path.join(directory, 'picker.js'), picker);
    }
    const locale = path.join(resources, 'frontend/.next/static/chunks/locale.js');
    fs.writeFileSync(locale, '({keysTitleGenHint:"Old title hint"})');
    const recipes = { backend: [{ path: 'example.js', hunks: [{ before: 'const value = 1;\n', after: 'const value = 2;\n' }] }],
      titleHints: { 'Old title hint': 'Current title hint' } };
    const plan = resourcePlan(resources, recipes);
    assert.equal(plan.get(locale), '({keysTitleGenHint:"Current title hint"})');
    const restore = snapshotPlan(plan);
    const engine = require('./engine.cjs');
    engine.applyPlan(plan);
    assert.equal(fs.readFileSync(locale, 'utf8'), '({keysTitleGenHint:"Current title hint"})');
    restore();
    assert.equal(fs.readFileSync(locale, 'utf8'), '({keysTitleGenHint:"Old title hint"})');
    assert.equal(fs.readFileSync(backend, 'utf8'), 'const value = 1;\n');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

function services(events, overrides = {}) {
  return {
    withLock: async (_config, action) => { events.push('lock'); try { return await action(); } finally { events.push('unlock'); } },
    withWatcherLease: async (_config, action) => { events.push('watcher-lock'); try { return await action(); } finally { events.push('watcher-unlock'); } },
    preflight: () => events.push('preflight'),
    stopWatcher: () => events.push('stop-watcher'),
    stopApp: async () => events.push('stop-app'),
    copyRuntime: () => events.push('copy-runtime'),
    rollback: () => events.push('rollback'),
    repair: () => { events.push('repair'); return { compatible: true, phase: 'ready', overlayRevision: 'new' }; },
    shortcuts: () => events.push('shortcuts'),
    launchApp: () => { events.push('launch-app'); return 42; },
    launchWatcher: () => events.push('launch-watcher'),
    ...overrides,
  };
}
test('upgrade stops the identified processes, replaces under the resource lease, then starts a fresh watcher', async () => {
  const events = [];
  const result = await upgrade(config, services(events));
  assert.equal(result.overlayRevision, 'new');
  assert.deepEqual(events, ['lock', 'preflight', 'stop-watcher', 'watcher-lock', 'stop-app', 'copy-runtime', 'repair', 'shortcuts', 'launch-app', 'watcher-unlock', 'unlock', 'launch-watcher']);
});
test('an active updater and incompatible source leave all processes and files untouched', async () => {
  const events = [];
  await assert.rejects(upgrade(config, services(events, { withLock: async () => ({ busy: true }) })), /busy/);
  assert.deepEqual(events, []);
  await assert.rejects(upgrade(config, services(events, { preflight: () => { throw Error('incompatible'); } })), /incompatible/);
  assert.deepEqual(events, ['lock', 'unlock']);
});
test('failure after stopping the application relaunches it and the watcher without claiming success', async () => {
  const events = [];
  await assert.rejects(upgrade(config, services(events, { copyRuntime: () => { events.push('copy-failed'); throw Error('disk write failed'); } })), /disk write failed/);
  assert.deepEqual(events, ['lock', 'preflight', 'stop-watcher', 'watcher-lock', 'stop-app', 'copy-failed', 'rollback', 'launch-app', 'watcher-unlock', 'unlock', 'launch-watcher']);
});
test('a restoration conflict does not restart an application or watcher against mixed files', async () => {
  const events = [];
  await assert.rejects(upgrade(config, services(events, {
    copyRuntime: () => { events.push('copy-failed'); throw Error('disk write failed'); },
    rollback: () => { events.push('rollback-conflict'); throw Error('external modification'); },
    recoveryFailed: () => events.push('record-failure'),
  })), /restoration failed/);
  assert.deepEqual(events, ['lock', 'preflight', 'stop-watcher', 'watcher-lock', 'stop-app', 'copy-failed', 'rollback-conflict', 'record-failure', 'watcher-unlock', 'unlock']);
});
test('an unobserved launch stops that attempt and restores files before trying the original application', async () => {
  const events = []; let launches = 0;
  await assert.rejects(upgrade(config, services(events, {
    launchApp: async () => { events.push('launch-app'); if (++launches === 1) throw Error('launch not observed'); return 42; },
  })), /launch not observed/);
  assert.deepEqual(events, ['lock', 'preflight', 'stop-watcher', 'watcher-lock', 'stop-app', 'copy-runtime', 'repair', 'shortcuts', 'launch-app', 'stop-app', 'rollback', 'launch-app', 'watcher-unlock', 'unlock', 'launch-watcher']);
});
test('a concurrent watcher claim cannot enter the replacement window', async () => {
  const events = [];
  await assert.rejects(upgrade(config, services(events, { withWatcherLease: () => ({ busy: true }) })), /busy/);
  assert.deepEqual(events, ['lock', 'preflight', 'stop-watcher', 'unlock', 'launch-watcher']);
});
test('runtime replacement plan excludes private configuration, profile and status', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-upgrade-plan-'));
  try {
    for (const name of ['overlay.env', 'config.json', 'status.json', 'overlay.log']) fs.writeFileSync(path.join(home, name), 'preserved');
    const plan = runtimePlan(home);
    assert.ok(plan.has(path.join(home, 'catalog.cjs')));
    assert.ok(plan.has(path.join(home, 'recipes.json')));
    for (const name of ['overlay.env', 'config.json', 'status.json', 'overlay.log']) {
      assert.equal(plan.has(path.join(home, name)), false);
      assert.equal(fs.readFileSync(path.join(home, name), 'utf8'), 'preserved');
    }
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('partial planned writes restore original bytes and remove only newly created matching files', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-upgrade-rollback-'));
  try {
    const old = path.join(home, 'old.js'), added = path.join(home, 'added.js');
    fs.writeFileSync(old, 'before');
    const restore = snapshotPlan(new Map([[old, 'after'], [added, 'new']]));
    fs.writeFileSync(old, 'after'); fs.writeFileSync(added, 'new');
    restore();
    assert.equal(fs.readFileSync(old, 'utf8'), 'before');
    assert.equal(fs.existsSync(added), false);
    const protectedRestore = snapshotPlan(new Map([[old, 'next'], [added, 'new']]));
    fs.writeFileSync(old, 'next'); fs.writeFileSync(added, 'external edit');
    assert.throws(protectedRestore, /restoration conflict/);
    assert.equal(fs.readFileSync(old, 'utf8'), 'next');
    assert.equal(fs.readFileSync(added, 'utf8'), 'external edit');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
test('launch verification requires the spawned PID, exact installation and stable process birth', async () => {
  const expected = 'C:\\Users\\Example\\Programs\\PATRON\\PATRON.exe';
  const valid = { pid: 321, birth: '123456', executable: expected };
  const options = { pause: async () => {}, attempts: 3 };
  assert.equal(await verifyApplicationLaunch(321, expected, () => valid, options), 321);
  await assert.rejects(verifyApplicationLaunch(undefined, expected, () => valid, options), /launch/);
  await assert.rejects(verifyApplicationLaunch(321, expected, () => null, options), /launch/);
  await assert.rejects(verifyApplicationLaunch(321, expected, () => ({ ...valid, executable: 'C:\\Other\\PATRON.exe' }), options), /identity/);
  let observed = 0;
  await assert.rejects(verifyApplicationLaunch(321, expected, () => ({ ...valid, birth: String(++observed) }), options), /identity/);
});
