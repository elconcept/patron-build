'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const controller = require('./controller.cjs');
const engine = require('./engine.cjs');
const cp = require('node:child_process');

test('elevated installer process creation failure is a nonzero exit, never success', { skip: process.platform !== 'win32' }, async () => {
  const missing = path.join(os.tmpdir(), 'patron-overlay-no-such-installer-' + process.pid + '.exe');
  assert.equal(fs.existsSync(missing), false);
  const code = await controller.runInstaller({ installer: missing, args: ['/S'], elevated: true });
  assert.equal(code, 1);
});

test('installer TEMP and TMP are private child values without changing the parent environment', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-child-temp-'));
  try {
    const temp = path.join(root, 'private'); fs.mkdirSync(temp);
    fs.writeFileSync(path.join(temp, '.patron-installer-temp'), 'patron-installer-temp-v1\n');
    const output = path.join(root, 'child-env.json'), script = path.join(root, 'child.cjs');
    fs.writeFileSync(script, "require('fs').writeFileSync(process.argv[2],JSON.stringify({TEMP:process.env.TEMP,TMP:process.env.TMP}));");
    const before = { TEMP: process.env.TEMP, TMP: process.env.TMP };
    assert.equal(await controller.runInstaller({ installer: process.execPath, args: [script, output], elevated: false }, temp), 0);
    assert.deepEqual(JSON.parse(fs.readFileSync(output, 'utf8')), { TEMP: temp, TMP: temp });
    assert.deepEqual({ TEMP: process.env.TEMP, TMP: process.env.TMP }, before);
    await assert.rejects(controller.runInstaller({ installer: process.execPath, args: [], elevated: false }, root), /private installer temp/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('short temp layout includes NSIS plugin and old-install components within MAX_PATH', () => {
  const profile = 'C:\\Users\\usr', installRoot = path.win32.join(profile, 'AppData/Local/Programs/PATRON');
  const relative = 'resources/frontend/.next/server/route-cache/APP_PAGE/' + 'a'.repeat(64) + '/$/account/approval-cards.segments/!KHBhZ2VzKQ/account/approval-cards/__PAGE__.segment.rsc';
  const source = path.win32.join(installRoot, relative);
  const original = path.win32.join(profile, 'AppData/Local/Temp/nsh7308.tmp/old-install', relative);
  const fixed = path.win32.join(profile, '.ptu/nsh7308.tmp/old-install', relative);
  assert.equal(source.length, 250); assert.equal(original.length, 263); assert.equal(fixed.length, 249); assert.ok(fixed.length < 260);
});

test('exact elevated inner wrapper sets the final child environment itself without requiring UAC', { skip: process.platform !== 'win32' }, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-inner-temp-'));
  try {
    const temp = path.join(root, 'private'), inherited = path.join(root, 'wrong-inherited');
    fs.mkdirSync(temp); fs.mkdirSync(inherited);
    const output = path.join(root, 'inner-child-env.json'), script = path.join(root, 'child.cjs');
    fs.writeFileSync(script, "require('fs').writeFileSync(process.argv[2],JSON.stringify({TEMP:process.env.TEMP,TMP:process.env.TMP}));");
    const before = { TEMP: process.env.TEMP, TMP: process.env.TMP };
    const inner = controller.installerPowerShell({ installer: process.execPath, args: [script, output] }, temp);
    const result = cp.spawnSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(inner, 'utf16le').toString('base64')], {
      encoding: 'utf8', windowsHide: true, env: { ...process.env, TEMP: inherited, TMP: inherited },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(fs.readFileSync(output, 'utf8')), { TEMP: temp, TMP: temp });
    assert.deepEqual({ TEMP: process.env.TEMP, TMP: process.env.TMP }, before);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('new upstream can remove an optional overlay target without blocking installation stability', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-stability-'));
  try {
    const config = { home: path.join(directory, 'overlay'), installRoot: path.join(directory, 'app') };
    const resources = path.join(config.installRoot, 'resources');
    fs.mkdirSync(resources, { recursive: true });
    fs.mkdirSync(config.home, { recursive: true });
    fs.writeFileSync(path.join(config.home, 'recipes.json'), JSON.stringify({ revision: 'test', backend: [{ path: 'lib/llm/retired-pricing.js' }] }));
    fs.writeFileSync(path.join(resources, 'app.asar'), 'new upstream archive');
    const missing = await controller.waitStable(config, 1, 100);
    assert.equal(typeof missing, 'string');
    fs.mkdirSync(path.join(resources, 'backend/dist/lib/llm'), { recursive: true });
    fs.writeFileSync(path.join(resources, 'backend/dist/lib/llm/retired-pricing.js'), 'restored optional module');
    const appeared = await controller.waitStable(config, 1, 100);
    assert.notEqual(appeared, missing);
    fs.rmSync(path.join(resources, 'app.asar'));
    await assert.rejects(controller.waitStable(config, 1, 20), /did not become stable/);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test('normal launcher never starts Patron while an update owns the operation lock', async () => {
  const original = { loadConfig: engine.loadConfig, withLock: engine.withLock,
    updateState: engine.updateState, spawn: cp.spawn, argv: process.argv };
  const launches = [], states = [];
  try {
    engine.loadConfig = () => ({ home: '/synthetic-overlay', installRoot: '/synthetic-patron' });
    engine.withLock = () => { throw Object.assign(new Error('Overlay is busy'), { code: 'PATRON_OVERLAY_BUSY' }); };
    engine.updateState = (_config, patch) => states.push(patch);
    cp.spawn = (...args) => { launches.push(args); return { on() {}, unref() {} }; };
    process.argv = [process.execPath, 'controller.cjs', 'start'];
    await controller.main();
    assert.equal(launches.length, 0);
    assert.equal(states.at(-1).phase, 'waiting-for-active-update');
    await assert.rejects(controller.locked({}, () => {}, 0), { code: 'PATRON_OVERLAY_BUSY' });
  } finally {
    engine.loadConfig = original.loadConfig;
    engine.withLock = original.withLock;
    engine.updateState = original.updateState;
    cp.spawn = original.spawn;
    process.argv = original.argv;
  }
});

test('watcher reclaims an obsolete birth identity without trusting a reused legacy PID', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-watcher-reused-'));
  try {
    fs.writeFileSync(path.join(home, 'watcher.pid'), String(process.pid));
    const leaseHome = path.join(home, 'watcher-lease');
    fs.mkdirSync(path.join(leaseHome, '.operation-lock'), { recursive: true });
    fs.writeFileSync(path.join(leaseHome, '.operation-lock/owner.json'), JSON.stringify({ pid: process.pid, birth: 'previous-process-with-reused-pid', token: 'obsolete', startedAt: 1 }));
    let ran = false;
    await controller.withWatcherLease({ home }, async () => {
      ran = true;
      assert.equal(engine.withLock({ home }, () => 'independent-operation'), 'independent-operation');
    });
    assert.equal(ran, true);
    assert.equal(fs.existsSync(path.join(leaseHome, '.operation-lock')), false);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('duplicate watchers cannot enter until the owner lifetime ends, then restart succeeds', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-watcher-single-'));
  try {
    let release, entered = 0;
    const waiting = new Promise(resolve => { release = resolve; });
    const first = controller.withWatcherLease({ home }, async () => { entered++; await waiting; return 'first'; });
    const duplicate = await controller.withWatcherLease({ home }, () => { entered++; });
    assert.equal(duplicate.busy, true); assert.equal(entered, 1);
    release(); assert.equal(await first, 'first');
    assert.equal(await controller.withWatcherLease({ home }, () => 'restarted'), 'restarted');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
