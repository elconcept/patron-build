'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const runtime = require('./runtime.cjs');

test('private configuration overrides only the exact backend spawn after upstream defaults', () => {
  const config = { installRoot: '/installed' }, calls = [];
  const original = (...args) => { calls.push(args); return 'child'; };
  const spawn = runtime.backendSpawn(original, config, { OPENAI_API_KEY: 'synthetic', PATRON_OCR_CMD: 'relay {input}' });
  const backendOptions = { cwd: '/installed/resources/backend', env: { PATRON_OCR_CMD: 'bundled tesseract', PATRON_DB_PATH: 'preserved', ELECTRON_RUN_AS_NODE: '1' } };
  assert.equal(spawn('/installed/PATRON.exe', ['/installed/resources/backend/dist/index.js'], backendOptions), 'child');
  assert.equal(calls[0][2].env.PATRON_OCR_CMD, 'relay {input}');
  assert.equal(calls[0][2].env.PATRON_DB_PATH, 'preserved');
  assert.equal(backendOptions.env.PATRON_OCR_CMD, 'bundled tesseract');
  spawn('/installed/PATRON.exe', ['/installed/resources/frontend/server.js'], { env: {} });
  assert.equal(calls[1][2].env.OPENAI_API_KEY, undefined);
});

test('updater boundary delegates unrelated spawns and keeps official verification metadata', async () => {
  const delegated = [], launched = [];
  const updater = { installerPath: '/cache/official.exe', downloadedUpdateHelper: { downloadedFileInfo: { sha512: 'verified-sha512' }, versionInfo: { version: '2.0.0' } },
    spawnLog: async (...args) => { delegated.push(args); return 'upstream'; } };
  assert.equal(runtime.hookInstaller(updater, { installRoot: '/installed' }, job => { launched.push(job); return Promise.resolve('helper'); }), true);
  assert.equal(await updater.spawnLog('/other/executable', ['arg']), 'upstream');
  assert.equal(delegated.length, 1);
  assert.equal(await updater.spawnLog('/cache/official.exe', ['--updated', '--force-run', '/D=C:\\Patron']), 'helper');
  assert.deepEqual(launched[0].args, ['--updated', '/S', '/D=C:\\Patron']);
  assert.equal(launched[0].relaunch, true);
  assert.equal(launched[0].sha512, 'verified-sha512');
  assert.equal(launched[0].targetVersion, '2.0.0');
  assert.equal(launched[0].installer, '/cache/official.exe');
  await updater.spawnLog('/installed/resources/elevate.exe', ['/cache/official.exe', '--updated', '/S']);
  assert.equal(launched[1].elevated, true);
  assert.equal(launched[1].relaunch, false);
});

test('silent web-installer arguments keep package metadata and put the NSIS directory last', () => {
  assert.deepEqual(runtime.silentArgs(['--updated', '--force-run', '/D=C:\\Program Files\\Patron', '--package-file=C:\\cache\\package.7z', '/S']),
    ['--updated', '--package-file=C:\\cache\\package.7z', '/S', '/D=C:\\Program Files\\Patron']);
});

test('six-hour polling and idle automatic installation supersede only the upstream prompt', async () => {
  const updater = new EventEmitter(), intervals = [], state = [], installs = [];
  let clock = 0, idle = 0, checks = 0, prompts = 0, other = 0;
  updater.checkForUpdates = async () => { checks++; };
  updater.quitAndInstall = (...args) => installs.push(args);
  updater.on('update-downloaded', () => prompts++);
  updater.on('download-progress', () => other++);
  runtime.installPolicy(updater, { idleSeconds: () => idle, now: () => clock, state: patch => state.push(patch),
    setInterval: (fn, delay) => { intervals.push({ fn, delay }); return { unref() {} }; } });
  assert.equal(intervals[0].delay, 6 * 60 * 60 * 1000);
  await intervals[0].fn(); assert.equal(checks, 1);
  updater.emit('download-progress', {}); assert.equal(other, 1);
  updater.emit('update-downloaded', { version: '2.0.0' }); assert.equal(prompts, 0);
  assert.equal(installs.length, 0);
  clock = 60_000; intervals[1].fn(); assert.equal(installs.length, 0);
  idle = 61; intervals[1].fn(); assert.deepEqual(installs, [[true, true]]);
  intervals[1].fn(); assert.equal(installs.length, 1);
  assert.equal(state.at(-1).phase, 'applying-downloaded-update');
});

test('installer revalidation rejects changed executable and package bytes before running', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-installer-test-'));
  try {
    const installer = path.join(home, 'official.exe'); fs.writeFileSync(installer, 'official bytes');
    const digest = crypto.createHash('sha512').update('official bytes').digest('base64');
    await runtime.verifyInstaller({ installer, sha512: digest });
    fs.writeFileSync(installer, 'tampered bytes');
    await assert.rejects(runtime.verifyInstaller({ installer, sha512: digest }), /checksum/);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('helper waits for installer completion, repairs its replacement tree, and honors failure/relaunch', async () => {
  const events = [], job = { installer: '/official.exe', args: ['/S'], relaunch: true };
  const services = { verify: async () => events.push('verify'), waitForExit: async () => events.push('old-exit'),
    runInstaller: async () => { events.push('installer'); return 0; }, repair: () => events.push('repair-new-files'),
    shortcuts: () => events.push('shortcuts'), launch: () => events.push('launch-new-version'), state: () => {}, waitStable: async () => events.push('stable') };
  await runtime.executeUpdate(job, services);
  assert.deepEqual(events, ['verify', 'old-exit', 'installer', 'stable', 'repair-new-files', 'shortcuts', 'launch-new-version']);
  events.length = 0;
  await assert.rejects(runtime.executeUpdate(job, { ...services, runInstaller: async () => { events.push('installer-failed'); return 5; } }), /Installer exit/);
  assert.deepEqual(events, ['verify', 'old-exit', 'installer-failed']);
  events.length = 0;
  await runtime.executeUpdate({ ...job, relaunch: false }, services);
  assert.equal(events.includes('launch-new-version'), false);
  events.length = 0;
  await runtime.executeUpdate(job, { ...services, repair: () => { events.push('optional-layout-unsupported'); throw Error('Unknown future bootstrap layout'); } });
  assert.deepEqual(events, ['verify', 'old-exit', 'installer', 'stable', 'optional-layout-unsupported', 'shortcuts', 'launch-new-version']);
});
