import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { existsSync } from 'node:fs';

const runnerUrl = new URL('./apply-overlays.mjs', import.meta.url);
async function run(args) {
  assert.ok(existsSync(runnerUrl), 'The transactional overlay runner is not implemented');
  const { applyOverlays } = await import(runnerUrl.href);
  return applyOverlays(args);
}
async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'patron-overlays-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'upstream');
  await fs.mkdir(root);
  await fs.writeFile(path.join(root, 'app.txt'), 'upstream-v2\n');
  return { dir, root, reportPath: path.join(dir, 'report.json') };
}
async function command(f, name, source) {
  const file = path.join(f.dir, name + '.cjs');
  await fs.writeFile(file, source);
  return { command: process.execPath, args: [file, '{root}'] };
}

test('a failed optional overlay rolls back partial writes and permits the next overlay', async t => {
  const f = await fixture(t);
  const bad = await command(f, 'bad', "const fs=require('fs');const p=process.argv[2];fs.writeFileSync(p+'/app.txt','partial damage');fs.writeFileSync(p+'/stray.txt','bad');process.exit(2);");
  const good = await command(f, 'good', "const fs=require('fs');const p=process.argv[2];if(fs.readFileSync(p+'/app.txt','utf8')!=='upstream-v2\\n')process.exit(3);fs.writeFileSync(p+'/feature.txt','compatible');");
  const report = await run({ ...f, recipes: [{ id: 'drifted', commands: [bad] }, { id: 'compatible', commands: [good] }] });
  assert.equal(await fs.readFile(path.join(f.root, 'app.txt'), 'utf8'), 'upstream-v2\n');
  assert.equal(existsSync(path.join(f.root, 'stray.txt')), false);
  assert.equal(await fs.readFile(path.join(f.root, 'feature.txt'), 'utf8'), 'compatible');
  assert.deepEqual(report.overlays.map(x => [x.id, x.status]), [['drifted', 'skipped'], ['compatible', 'applied']]);
  assert.equal(report.mode, 'partial');
  assert.deepEqual(JSON.parse(await fs.readFile(f.reportPath, 'utf8')), report);
});

test('failed verification discards the proposed overlay', async t => {
  const f = await fixture(t);
  const apply = await command(f, 'apply', "require('fs').writeFileSync(process.argv[2]+'/app.txt','bad implementation');");
  const verify = await command(f, 'verify', 'process.exit(4);');
  const report = await run({ ...f, recipes: [{ id: 'feature', commands: [apply], verify: [verify] }] });
  assert.equal(await fs.readFile(path.join(f.root, 'app.txt'), 'utf8'), 'upstream-v2\n');
  assert.equal(report.overlays[0].status, 'skipped');
  assert.equal(report.overlays[0].reason, 'verification_failed');
});

test('upstream already satisfying a capability is retained when an old patch no longer applies', async t => {
  const f = await fixture(t);
  const old = await command(f, 'old-patch', 'process.exit(9);');
  const verify = await command(f, 'native-probe', "if(require('fs').readFileSync(process.argv[2]+'/app.txt','utf8')!=='upstream-v2\\n')process.exit(1);");
  const report = await run({ ...f, recipes: [{ id: 'already-upstream', commands: [old], verify: [verify] }] });
  assert.equal(report.overlays[0].status, 'already-satisfied');
  assert.equal(report.mode, 'complete');
  assert.equal(await fs.readFile(path.join(f.root, 'app.txt'), 'utf8'), 'upstream-v2\n');
});

test('idempotent rerun keeps the regenerated overlay without duplicating it', async t => {
  const f = await fixture(t);
  const apply = await command(f, 'idempotent', "const fs=require('fs');const p=process.argv[2]+'/app.txt';let s=fs.readFileSync(p,'utf8');if(!s.includes('feature'))fs.writeFileSync(p,s+'feature\\n');");
  const recipes = [{ id: 'feature', commands: [apply] }];
  const first = await run({ ...f, recipes });
  const second = await run({ ...f, recipes });
  assert.equal(first.overlays[0].status, 'applied');
  assert.equal(second.overlays[0].status, 'already-satisfied');
  assert.equal(await fs.readFile(path.join(f.root, 'app.txt'), 'utf8'), 'upstream-v2\nfeature\n');
});

test('runner preserves unrelated sources and excludes checkout/dependency state from candidate writes', async t => {
  const f = await fixture(t);
  await fs.mkdir(path.join(f.root, '.git'));
  await fs.writeFile(path.join(f.root, '.git', 'config'), 'original-git');
  await fs.mkdir(path.join(f.root, 'node_modules'));
  await fs.writeFile(path.join(f.root, 'node_modules', 'keep'), 'original-dep');
  const apply = await command(f, 'limited', "const fs=require('fs');const p=process.argv[2];if(fs.existsSync(p+'/.git')||fs.existsSync(p+'/node_modules'))process.exit(3);fs.writeFileSync(p+'/feature.txt','new');");
  const report = await run({ ...f, recipes: [{ id: 'feature', commands: [apply] }] });
  assert.equal(report.overlays[0].status, 'applied');
  assert.equal(await fs.readFile(path.join(f.root, '.git/config'), 'utf8'), 'original-git');
  assert.equal(await fs.readFile(path.join(f.root, 'node_modules/keep'), 'utf8'), 'original-dep');
});

test('subprocess output never becomes the compatibility report', async t => {
  const f = await fixture(t);
  const apply = await command(f, 'sensitive-error', "console.error('TEST_SECRET_VALUE');process.exit(7);");
  const report = await run({ ...f, recipes: [{ id: 'feature', commands: [apply] }] });
  assert.equal(JSON.stringify(report).includes('TEST_SECRET_VALUE'), false);
  assert.equal(report.overlays[0].reason, 'application_failed');
});

