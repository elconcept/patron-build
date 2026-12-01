const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const engine = require('./engine.cjs');

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-overlay-test-'));
  const resources = path.join(root, 'resources');
  fs.mkdirSync(path.join(resources, 'backend/dist'), { recursive: true });
  fs.writeFileSync(path.join(resources, 'backend/dist/a.js'), '// header\n// old behavior\n// footer\n');
  fs.writeFileSync(path.join(resources, 'backend/dist/b.js'), '// second old\n');
  return { root, resources, recipes: { backend: [
    { path: 'a.js', hunks: [{ before: '// header\n// old behavior\n// footer\n', after: '// header\n// new behavior\n// footer\n' }] },
    { path: 'b.js', hunks: [{ before: '// second old\n', after: '// second new\n' }] },
  ] } };
}

test('regenerates from new upstream files and preserves unrelated changes', () => {
  const f = fixture();
  try {
    const a = path.join(f.resources, 'backend/dist/a.js');
    fs.appendFileSync(a, '// new upstream functionality\n');
    engine.applyPlan(engine.planBackend(f.resources, f.recipes));
    assert.equal(fs.readFileSync(a, 'utf8'), '// header\n// new behavior\n// footer\n// new upstream functionality\n');
    assert.equal(engine.planBackend(f.resources, f.recipes).size, 0);
    // Simulate the next official installer replacing previously patched files.
    fs.writeFileSync(a, '// header\n// old behavior\n// footer\n// next upstream functionality\n');
    engine.applyPlan(engine.planBackend(f.resources, f.recipes));
    assert.match(fs.readFileSync(a, 'utf8'), /new behavior[\s\S]*next upstream functionality/);
  } finally { fs.rmSync(f.root, { recursive: true, force: true }); }
});

test('unknown upstream drift fails preflight without partially changing another file', () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.resources, 'backend/dist/b.js'), '// new incompatible implementation\n');
    assert.throws(() => engine.planBackend(f.resources, f.recipes), /incompatible/i);
    assert.match(fs.readFileSync(path.join(f.resources, 'backend/dist/a.js'), 'utf8'), /old behavior/);
  } finally { fs.rmSync(f.root, { recursive: true, force: true }); }
});

test('a known older overlay upgrades through its verified pristine content without restoring a stored module', () => {
  const f = fixture();
  try {
    const file = path.join(f.resources, 'backend/dist/a.js');
    const pristine = fs.readFileSync(file, 'utf8');
    const previous = '// header\n// prior customized behavior\n// footer\n';
    f.recipes.backend[0].previous = [{ configuredSha256: engine.sha256(previous), pristineSha256: engine.sha256(pristine), hunks: [{ before: pristine, after: previous }] }];
    fs.writeFileSync(file, previous);
    engine.applyPlan(engine.planBackend(f.resources, f.recipes));
    assert.equal(fs.readFileSync(file, 'utf8'), '// header\n// new behavior\n// footer\n');
    assert.equal(engine.planBackend(f.resources, f.recipes).size, 0);
    fs.writeFileSync(file, previous + '// unrelated unverified edit\n');
    assert.throws(() => engine.planBackend(f.resources, f.recipes), /incompatible/i);
    assert.equal(fs.readFileSync(file, 'utf8'), previous + '// unrelated unverified edit\n');
  } finally { fs.rmSync(f.root, { recursive: true, force: true }); }
});

test('a known prior customization is removed when the new recipe no longer needs it', () => {
  const f = fixture();
  try {
    const file = path.join(f.resources, 'backend/dist/a.js'), pristine = fs.readFileSync(file, 'utf8');
    const previous = pristine + '// retired customization\n';
    f.recipes.backend[0].hunks = [];
    f.recipes.backend[0].previous = [{ configuredSha256: engine.sha256(previous), pristineSha256: engine.sha256(pristine), hunks: [{ before: pristine, after: previous }] }];
    fs.writeFileSync(file, previous);
    engine.applyPlan(engine.planBackend(f.resources, f.recipes));
    assert.equal(fs.readFileSync(file, 'utf8'), pristine);
  } finally { fs.rmSync(f.root, { recursive: true, force: true }); }
});

test('ASAR bootstrap preserves strict mode, unrelated bytes, offsets and integrity', () => {
  const files = {
    'package.json': JSON.stringify({ name: 'patron-desktop', version: '9.9.9', main: 'main.js' }),
    'main.js': '"use strict";\nconsole.log("new upstream main");\n',
    'nested/other.js': Buffer.from([0, 1, 255, 2, 3]),
  };
  const raw = engine.createArchive(files);
  const injected = engine.injectBootstrap(raw, '/persistent/overlay/bootstrap.cjs');
  const archive = engine.readArchive(injected);
  assert.equal(archive.read('package.json').toString(), files['package.json']);
  assert.deepEqual(archive.read('nested/other.js'), files['nested/other.js']);
  assert.match(archive.read('main.js').toString(), /^"use strict";\n\/\* patron-overlay-bootstrap/);
  assert.ok(archive.read('main.js').toString().endsWith('console.log("new upstream main");\n'));
  assert.equal(archive.entry('main.js').integrity.hash, engine.sha256(archive.read('main.js')));
  assert.deepEqual(engine.injectBootstrap(injected, '/persistent/overlay/bootstrap.cjs'), injected);
});

test('Electron startup reads the physical ASAR through original-fs without changing global ASAR behavior', () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.resources, 'app.asar'), engine.createArchive({ 'package.json': '{"version":"2.0.0","main":"main.js"}', 'main.js': 'console.log("upstream");' }));
    const source = fs.readFileSync(path.join(__dirname, 'engine.cjs'), 'utf8');
    const loaded = { exports: {} }, electronProcess = { versions: { electron: '35.7.5' } };
    require('node:vm').runInNewContext(source, { module: loaded, process: electronProcess, Buffer, __dirname,
      require: name => name === 'original-fs' ? fs : name === 'node:fs' ? { ...fs, readFileSync(file, ...args) {
        if (String(file).endsWith('app.asar')) throw Object.assign(Error('Electron virtual ASAR directory'), { code: 'EISDIR' });
        return fs.readFileSync(file, ...args);
      } } : require(name),
    });
    assert.equal(loaded.exports.versionOf(f.resources), '2.0.0');
    assert.equal(electronProcess.noAsar, undefined);
  } finally { fs.rmSync(f.root, { recursive: true, force: true }); }
});

test('bootstrap accepts a standard relative package.main without changing its metadata', () => {
  const raw = engine.createArchive({ 'package.json': '{"version":"2.0.0","main":"./main.js"}', 'main.js': '"use strict"; globalThis.newVersion=true;' });
  const patched = engine.injectBootstrap(raw, '/external/bootstrap.cjs');
  assert.equal(engine.readArchive(patched).read('package.json').toString(), '{"version":"2.0.0","main":"./main.js"}');
  assert.match(engine.readArchive(patched).read('main.js').toString(), /patron-overlay-bootstrap/);
});

test('unsupported bootstrap layout preserves all new upstream files and reports fail-open', () => {
  const f = fixture();
  try {
    const home = path.join(f.root, 'overlay'); fs.mkdirSync(home);
    fs.writeFileSync(path.join(home, 'recipes.json'), JSON.stringify({ ...f.recipes, revision: 'test' }));
    const original = engine.createArchive({ 'package.json': '{"version":"2.0.0","main":"unpacked-main.js"}', 'other.js': 'new upstream code' });
    fs.writeFileSync(path.join(f.resources, 'app.asar'), original);
    const state = engine.repair({ home, installRoot: f.root, userData: path.join(f.root, 'profile') });
    assert.equal(state.compatible, false); assert.equal(state.bootstrapInstalled, false);
    assert.equal(state.upstreamVersion, '2.0.0');
    assert.match(fs.readFileSync(path.join(f.resources, 'backend/dist/a.js'), 'utf8'), /old behavior/);
    assert.deepEqual(fs.readFileSync(path.join(f.resources, 'app.asar')), original);
    const packed = engine.createArchive({ 'package.json': '{"version":"2.1.0","main":"./main.js"}', 'main.js': 'new upstream main' });
    const archive = engine.readArchive(packed); archive.entry('main.js').unpacked = true;
    const header = Buffer.from(JSON.stringify(archive.header)), padded = (header.length + 3) & ~3;
    const unpacked = Buffer.alloc(16 + padded + packed.length - archive.start);
    unpacked.writeUInt32LE(4, 0); unpacked.writeUInt32LE(8 + padded, 4);
    unpacked.writeUInt32LE(4 + padded, 8); unpacked.writeUInt32LE(header.length, 12);
    header.copy(unpacked, 16); packed.subarray(archive.start).copy(unpacked, 16 + padded);
    fs.writeFileSync(path.join(f.resources, 'app.asar'), unpacked);
    const unsupported = engine.repair({ home, installRoot: f.root, userData: path.join(f.root, 'profile') });
    assert.equal(unsupported.bootstrapInstalled, false); assert.equal(unsupported.upstreamVersion, '2.1.0');
    assert.deepEqual(fs.readFileSync(path.join(f.resources, 'app.asar')), unpacked);
    assert.match(fs.readFileSync(path.join(f.resources, 'backend/dist/a.js'), 'utf8'), /old behavior/);
  } finally { fs.rmSync(f.root, { recursive: true, force: true }); }
});

test('bootstrap preserves same-line and comment-adjacent JavaScript directives', () => {
  const vm = require('node:vm');
  for (const prefix of ['"use strict"; ', '/* upstream notice */ "use strict"; ',
    '"custom directive"; "use strict"; ', '"use strict"\n', '#!/usr/bin/env node\n"use strict"; ',
    '"use strict"\n!function(){}(); ', '"use strict"\n++globalThis.counter; ', '"use strict"\n--globalThis.counter; ']) {
    const main = prefix + 'globalThis.strictMode=(function(){return this===undefined})();';
    const raw = engine.createArchive({ 'package.json': '{"version":"2.0.0","main":"main.js"}', 'main.js': main });
    const injected = engine.injectBootstrap(raw, '/external/bootstrap.cjs');
    const code = engine.readArchive(injected).read('main.js').toString();
    const context = { require: () => ({ install() {} }), counter: 0 };
    vm.runInNewContext(code, context);
    assert.equal(context.strictMode, true, prefix);
    assert.deepEqual(engine.injectBootstrap(injected, '/external/bootstrap.cjs'), injected);
  }
});

test('private environment is data and cannot override profile identity or process controls', () => {
  const env = engine.parsePrivateEnv('OPENAI_API_KEY="synthetic-key"\nPATRON_OCR_CMD="node relay.cjs {input}"\nPATRON_DB_PATH=evil\nNODE_OPTIONS=evil\nELECTRON_RUN_AS_NODE=0\n');
  assert.equal(env.OPENAI_API_KEY, 'synthetic-key');
  assert.equal(env.PATRON_OCR_CMD, 'node relay.cjs {input}');
  assert.equal(env.PATRON_DB_PATH, undefined);
  assert.equal(env.NODE_OPTIONS, undefined);
  assert.equal(env.ELECTRON_RUN_AS_NODE, undefined);
  const windowsCommand = String.raw`"C:\Program Files\nodejs\node.exe" "C:\Users\example\PatronOverlay\ocr\relay.cjs" {input}`;
  assert.equal(engine.parsePrivateEnv(engine.serializePrivateEnv({ PATRON_OCR_CMD: windowsCommand })).PATRON_OCR_CMD, windowsCommand);
});

test('private MCP authorization reaches only the explicit operator namespace', () => {
  const env = engine.parsePrivateEnv('PATRON_MCP_AUTHORIZATION="Bearer synthetic-mcp-key"\nRANDOM_AUTHORIZATION=ignored\nPATRON_MCP_=ignored\nNODE_OPTIONS=ignored\n');
  assert.deepEqual(env, { PATRON_MCP_AUTHORIZATION: 'Bearer synthetic-mcp-key' });
});

test('process lock remains held until an asynchronous installation completes', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-overlay-lock-'));
  try {
    let release;
    const running = engine.withLock({ home }, () => new Promise(resolve => { release = resolve; }));
    assert.deepEqual(engine.withLock({ home }, () => assert.fail('concurrent writer')), { busy: true });
    release('finished');
    assert.equal(await running, 'finished');
    assert.equal(engine.withLock({ home }, () => 'next writer'), 'next writer');
    await assert.rejects(engine.withLock({ home }, () => Promise.reject(Error('failure'))), /failure/);
    assert.equal(engine.withLock({ home }, () => 'released after failure'), 'released after failure');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('stale lock from a reused PID is reclaimed by process birth identity', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-overlay-pid-reuse-'));
  try {
    fs.mkdirSync(path.join(home, '.operation-lock'));
    fs.writeFileSync(path.join(home, '.operation-lock/owner.json'), JSON.stringify({ pid: process.pid, birth: 'a-different-process-incarnation', token: 'dead-generation', startedAt: 1 }));
    assert.equal(engine.withLock({ home }, () => 'recovered'), 'recovered');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
