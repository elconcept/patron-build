import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  constants, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readdirSync, readFileSync, rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readSources } from './sources.mjs';

const contract = JSON.parse(readFileSync('policy/contract.json', 'utf8'));
const patches = ['docker.patch', 'url.patch', 'models.patch', 'schema.patch', 'index.patch', 'status-auth.patch', 'repertorium.patch'].map(p => resolve('changes', p));
const scripts = ['ui-i18n-pl.mjs', 'hide-mcp-warning-banner.mjs', 'cloud-consent-ui.mjs'].map(s => resolve('changes', s));
const copies = new Map([
  ['backend/src/lib/retrieval/server-index.ts', 'changes/server-index.ts'],
  ['backend/ocr.cjs', 'changes/ocr.cjs'],
  ['backend/src/lib/llm/catalog.ts', 'changes/catalog.ts'],
  ['frontend/src/app/components/assistant/catalog.ts', 'changes/catalog.ts'],
  ['frontend/public-origin.cjs', 'changes/public-origin.cjs'],
  ['frontend/.patron-workflows.input', 'patron/backend/src/lib/builtinWorkflows.ts'],
]);
const hash = data => createHash('sha256').update(data).digest('hex');
const git = (cwd, args, env = {}) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
  cwd, encoding:'utf8', env: { ...process.env, ...env }, maxBuffer: 16 * 1024 * 1024,
});
const list = text => text.split('\0').filter(Boolean);

export function recipe() {
  // Fingerprint of the approved upstream deviations and policy contract.
  return hash(git('.', ['ls-tree', '-rz', 'HEAD', '--', 'changes', 'policy', 'UPSTREAM-EXCEPTIONS.md']));
}

function readInput(dir, name) {
  const [file, section] = name.split('#');
  const path = join(dir, file);
  assert.ok(lstatSync(path).isFile(), 'Expected a regular file: ' + path);
  const bytes = readFileSync(path);
  if (!section) return bytes;
  const text = bytes.toString('utf8');
  const heading = '## ' + section + '\n';
  const start = text.indexOf(heading);
  const end = text.indexOf('\n## ', start + heading.length);
  assert.ok(start >= 0 && start === text.lastIndexOf(heading) && end > start, 'Review ' + name);
  return text.slice(start, end);
}

export function checkInputs(upstream, changes = 'changes') {
  assert.deepEqual(Object.keys(contract.scope).sort(), ['CLOUD-CONSENT-UI','EMBED','HIDE-MCP-WARNING-BANNER','MODELS','NODE','OCR','PG-INDEX','PUBLIC-URL','REPERTORIUM','SCHEMA','SKILLS','STATUS-AUTH','UI-I18N-PL','URL','WORKFLOWS']);
  assert.ok(lstatSync(changes).isDirectory(), 'Expected changes directory');
  assert.deepEqual(readdirSync(changes).sort(), Object.keys(contract.changes).sort(), 'Unexpected changes directory contents');
  for (const [dir, files] of [[upstream, contract.instructions], [changes, contract.changes]]) {
    for (const [name, digest] of Object.entries(files)) {
      assert.equal(hash(readInput(dir, name)), digest, 'HARDGATE: review ' + name);
    }
  }
  for (const path of ['backend/Dockerfile.dockerignore', 'frontend/Dockerfile.dockerignore',
    'backend/mcp-bundled', 'backend/mcp-servers.docker.json', '.env', '.env.docker']) {
    assert.ok(!existsSync(join(upstream,path)), 'Unexpected build input: ' + path);
  }
  const test = readInput(upstream, 'frontend/src/app/components/workflows/builtinWorkflows-parity.test.ts');
  assert.match(test.toString(), /from "(?:\.\.\/){5}backend\/src\/lib\/builtinWorkflows"/);
  readInput(upstream, 'backend/src/lib/builtinWorkflows.ts');
}

function checkSourceTree(sha) {
  for (const entry of list(git('patron', ['ls-tree','-rz',sha]))) {
    assert.match(entry, /^100(?:644|755) blob [0-9a-f]{40}\t[^\r\n\t]+$/, 'Unexpected upstream file mode or path');
    const path = entry.split('\t')[1];
    if (path !== '.gitattributes') assert.doesNotMatch(path, /(^|\/)\.gitattributes$/);
  }
}

// Recompute the expected blobs from the pristine commit in a second index.
// An extra line inside a permitted file must also fail.
export function verifyChanges(dir) {
  assert.equal(git(dir, ['rev-parse','HEAD']).trim(), readSources().patron);
  const status = git(dir, ['diff','--cached','--name-status','--no-renames','HEAD']);
  assert.deepEqual(status.trimEnd().split('\n').map(s => s.replace('\t', ' ')).sort(),
    [...new Set(Object.values(contract.scope).flat())].sort(), 'Unexpected change scope');
  assert.equal(git(dir, ['diff','--name-only']), '', 'Unexpected unstaged edits');
  assert.equal(git(dir, ['ls-files','--others','-z']), '', 'Unexpected files (including ignored files)');
  const temp = mkdtempSync(join(tmpdir(), 'patron-index-'));
  try {
    const env = { GIT_INDEX_FILE: join(temp,'index') };
    const work = join(temp,'work');
    mkdirSync(work);
    git(dir, ['read-tree','HEAD'], env);
    git(dir, ['apply','--cached','--whitespace=error', ...patches], env);
    git(dir, ['checkout-index','-a','--prefix=' + work + '/'], env);
    for (const [dest, source] of copies) {
      assert.deepEqual(readInput(dir,dest), readFileSync(source), 'Unexpected copy: ' + dest);
      copyFileSync(source, join(work, dest));
    }
    for (const script of scripts) {
      execFileSync(process.execPath, [script, work, '--strict'], { stdio: 'pipe' });
    }
    const workEnv = { ...env, GIT_WORK_TREE: work };
    git(dir, ['add','-A'], workEnv);
    const expected = git(dir, ['write-tree'], workEnv).trim();
    assert.equal(git(dir, ['diff','--cached','--name-only',expected]), '');
  } finally {
    rmSync(temp, {recursive:true, force:true});
  }
}

export function prepare(target) {
  const dir = resolve(target);
  const { patron: sha } = readSources();
  checkSourceTree(sha);
  checkInputs('patron');
  mkdirSync(dir, {mode:0o700});
  try {
    git(dir, ['init','--quiet']);
    git(dir, ['fetch','--quiet','--depth=1','--no-tags',resolve('patron'),sha]);
    git(dir, ['checkout','--quiet','--detach',sha]);
    checkInputs(dir);
    git(dir, ['apply','--check','--index','--whitespace=error', ...patches]);
    git(dir, ['apply','--index','--whitespace=error', ...patches]);
    for (const [dest, source] of copies) {
      copyFileSync(source, join(dir,dest), constants.COPYFILE_EXCL);
      git(dir, ['add','-f','--',dest]);
    }
    for (const script of scripts) {
      execFileSync(process.execPath, [script, dir, '--strict'], { stdio: 'pipe' });
    }
    git(dir, ['add','-u']);
    verifyChanges(dir);
  } catch (error) {
    rmSync(dir, {recursive:true, force:true});
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2];
  assert.ok(process.argv.length <= 3);
  if (arg === '--recipe') console.log(recipe());
  else {
    const temp = arg ? null : mkdtempSync(join(tmpdir(), 'patron-guard-'));
    try {
      prepare(arg || join(temp, 'patron'));
      console.log('HARDGATE OK — verified URL, MODELS, NODE, WORKFLOWS, SCHEMA, SKILLS, EMBED, OCR, PG-INDEX, PUBLIC-URL, REPERTORIUM, STATUS-AUTH, UI-I18N-PL, HIDE-MCP-WARNING-BANNER, CLOUD-CONSENT-UI and clean submodule.');
    } finally {
      if (temp) rmSync(temp, {recursive:true, force:true});
    }
  }
}
