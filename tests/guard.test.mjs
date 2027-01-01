import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkInputs, prepare, verifyChanges, recipe } from '../tools/guard.mjs';

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'patron-test-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  return dir;
}

test('closed inputs reject an additional patch, omissions, tampering and symlinks', t => {
  const patches = join(scratch(t), 'changes');
  cpSync('changes', patches, {recursive:true});
  checkInputs('patron', patches);
  const added = join(patches, 'extra.patch');
  writeFileSync(added, '');
  assert.throws(() => checkInputs('patron', patches), /changes/);
  rmSync(added);
  const url = join(patches, 'url.patch');
  appendFileSync(url, '\n');
  assert.throws(() => checkInputs('patron', patches), /url.patch/);
  rmSync(url);
  assert.throws(() => checkInputs('patron', patches), /changes/);
  symlinkSync(resolve('changes/url.patch'), url);
  assert.throws(() => checkInputs('patron', patches), /url.patch/);
});

test('a fresh checkout contains only the approved edits and an exact workflow copy', t => {
  const candidate = join(scratch(t), 'copy');
  const before = execFileSync('git', ['-C','patron','status','--porcelain','--ignored']);
  prepare(candidate);
  assert.throws(() => prepare(candidate), /exist/);
  verifyChanges(candidate);
  for (const [from,to] of [
    ['patron/backend/src/lib/builtinWorkflows.ts','frontend/.patron-workflows.input'],
    ['changes/catalog.ts','frontend/src/app/components/assistant/catalog.ts'],
    ['changes/catalog.ts','backend/src/lib/llm/catalog.ts'],
  ]) assert.deepEqual(readFileSync(join(candidate,to)), readFileSync(from));
  assert.deepEqual(execFileSync('git', ['-C','patron','status','--porcelain','--ignored']), before);
  const extra = join(candidate,'frontend/.env');
  writeFileSync(extra, 'EXTRA=1');
  assert.throws(() => verifyChanges(candidate), /unexpected/i);
  rmSync(extra);
  appendFileSync(join(candidate,'backend/src/lib/llm/openai.ts'), '\n');
  execFileSync('git', ['-C',candidate,'add','backend/src/lib/llm/openai.ts']);
  assert.throws(() => verifyChanges(candidate), /openai.ts/);
  appendFileSync(join(candidate,'backend/Dockerfile'), '\n');
  assert.throws(() => checkInputs(candidate), /Dockerfile/);
  assert.ok(existsSync(join(candidate,'frontend/Dockerfile')));
});

test('drift in build instructions or the cross-context import blocks preparation', t => {
  const copy = join(scratch(t), 'upstream');
  cpSync('patron', copy, {recursive: true, filter: path => !path.endsWith('/.git')});
  for (const name of ['backend/schema.sql','backend/migrations/011_installed_skills.sql',
    'deploy/README.md','docker-compose.yml','scripts/bundle-mcp.cjs',
    'frontend/src/app/components/workflows/builtinWorkflows-parity.test.ts', 'frontend/tsconfig.json']) {
    const file = join(copy,name);
    const original = readFileSync(file);
    appendFileSync(file, '\n');
    assert.throws(() => checkInputs(copy), e => e.message.includes(name));
    writeFileSync(file,original);
  }
  writeFileSync(join(copy,'README.md'), 'No production instructions');
  assert.throws(() => checkInputs(copy), /README.md/);
});

test('recipe fingerprint covers only approved deviations and policy, not infra or moving inputs', t => {
  const dir = scratch(t);
  const git = (...args) => execFileSync('git', ['-C',dir, ...args]);
  const fingerprint = () => execFileSync('node', [resolve('tools/guard.mjs'), '--recipe'], {cwd:dir,encoding:'utf8'}).trim();
  const commit = () => {
    git('add','.');
    git('-c','user.name=Test','-c','user.email=test@example.invalid','-c','core.hooksPath=/dev/null','commit','-qm','fixture');
  };
  git('init','-q');
  cpSync('policy',join(dir,'policy'),{recursive:true});
  commit();
  const first = fingerprint();
  assert.match(first, /^[a-f0-9]{64}$/);
  writeFileSync(join(dir,'sources.lock.json'),'{}');
  writeFileSync(join(dir,'release.json'),'{}');
  git('add','sources.lock.json','release.json');
  git('update-index','--add','--cacheinfo','160000','a'.repeat(40),'patron');
  const save = () => git('-c','user.name=Test','-c','user.email=test@example.invalid',
    '-c','core.hooksPath=/dev/null','commit','-qm','source pointers');
  save();
  assert.equal(first, fingerprint());
  git('update-index','--cacheinfo','160000','b'.repeat(40),'patron');
  save();
  assert.equal(first, fingerprint());
  for (const name of ['package.json','.github/workflows/patron.yml','tools/publish.sh',
    'tools/build.sh','tools/guard.mjs','tests/guard.test.mjs','AGENTS.md',
    'runtime/up.mjs','runtime/db/initialize.sh','runtime/db/inputs.mjs',
    'runtime/gateway/nginx.conf','compose.yaml']) {
    const file = join(dir,name);
    mkdirSync(dirname(file), {recursive:true});
    writeFileSync(file, 'changed');
    commit();
    assert.equal(first, fingerprint(), name);
  }
  appendFileSync(join(dir,'policy/contract.json'),'\n');
  commit();
  assert.notEqual(first, fingerprint(), 'policy/contract.json');
  for (const name of ['changes/models.patch','UPSTREAM-EXCEPTIONS.md']) {
    const before = fingerprint();
    const file = join(dir,name);
    mkdirSync(dirname(file), {recursive:true});
    writeFileSync(file, 'changed');
    commit();
    assert.notEqual(before, fingerprint(), name);
  }
  assert.match(recipe(), /^[a-f0-9]{64}$/);
});
