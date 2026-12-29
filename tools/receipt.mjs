import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { recipe } from './guard.mjs';
import { readSources, validateSources } from './sources.mjs';

const file = 'release.json';
const runs = 'https://github.com/elconcept/patron-build/actions/runs/';
const tagPattern = /^sha-[a-f0-9]{24}$/;
const digest = /^sha256:[a-f0-9]{64}$/;
const is = (value, pattern) => typeof value === 'string' && pattern.test(value);

function validate(data) {
  assert.deepEqual(Object.keys(data).sort(), [
    'backend_digest','build_commit','frontend_digest','recipe','run','sources','tag',
  ]);
  assert.ok(is(data.tag, tagPattern), 'Invalid release tag');
  assert.ok(is(data.backend_digest,digest) && is(data.frontend_digest,digest)
    && data.backend_digest !== data.frontend_digest, 'Invalid image pair');
  assert.ok(is(data.recipe,/^[0-9a-f]{64}$/) && is(data.build_commit,/^[0-9a-f]{40}$/),
    'Invalid build reference');
  assert.ok(typeof data.run === 'string' && data.run.startsWith(runs)
    && /^[1-9]\d*\/attempts\/[1-9]\d*$/.test(data.run.slice(runs.length)), 'Invalid Actions run');
  validateSources(data.sources);
  return data;
}

// Explicit fields only. URLs, keys and runtime parameters never enter the receipt.
export function buildReceipt(env, sources, hash, commit) {
  return validate({
    tag:env.IMAGE_TAG, backend_digest:env.BACKEND_DIGEST, frontend_digest:env.FRONTEND_DIGEST,
    sources, recipe:hash, build_commit:commit,
    run:runs + env.GITHUB_RUN_ID + '/attempts/' + env.GITHUB_RUN_ATTEMPT,
  });
}

export function readReceipt(path = file) {
  const stat = lstatSync(path,{throwIfNoEntry:false});
  if (!stat) return null;
  assert.ok(stat.isFile() && stat.size < 16384, 'Invalid release file');
  return validate(JSON.parse(readFileSync(path,'utf8')));
}

// A docs-only commit can move main. Compare build inputs, not the current HEAD.
export function expectedPair(previous, tag, sources, hash) {
  assert.ok(is(tag,tagPattern), 'Invalid edition tag');
  if (previous === null || validate(previous).tag !== tag) return null;
  assert.deepEqual(previous.sources, sources, 'Same tag with different sources');
  assert.equal(previous.recipe, hash, 'Same tag with a different recipe');
  return {backend_digest:previous.backend_digest, frontend_digest:previous.frontend_digest};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  assert.ok(process.argv.length === 3 && ['--check','--write'].includes(mode), 'Expected --check or --write');
  const sources = readSources();
  const hash = recipe();
  const expected = expectedPair(readReceipt(), process.env.IMAGE_TAG, sources, hash);
  if (mode === '--check') {
    for (const [key,value] of Object.entries(expected ?? {})) console.log(key + '=' + value);
  } else {
    const commit = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
    const data = buildReceipt(process.env, sources, hash, commit);
    if (expected) assert.deepEqual(expectedPair(data, data.tag, sources, hash), expected,
      'Refusing to replace recorded digests');
    writeFileSync(file, JSON.stringify(data,null,2) + '\n');
  }
}
