import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readSources } from '../tools/sources.mjs';
import { recipe } from '../tools/guard.mjs';
import { buildReceipt, expectedPair, readReceipt } from '../tools/receipt.mjs';

const env = {
  IMAGE_TAG:'sha-' + 'a'.repeat(24),
  BACKEND_DIGEST:'sha256:' + 'b'.repeat(64),
  FRONTEND_DIGEST:'sha256:' + 'c'.repeat(64),
  GITHUB_RUN_ID:'123456789', GITHUB_RUN_ATTEMPT:'2',
  DOCKERHUB_TOKEN:'must-never-appear', NEXT_PUBLIC_API_BASE_URL:'https://hidden.invalid',
};
const sources = readSources();
const hash = recipe();
const commit = 'd'.repeat(40);
const create = (override={}) => buildReceipt({...env,...override}, sources, hash, commit);

test('the public receipt ties the complete source set and recipe to two different digests', () => {
  const data = create();
  assert.deepEqual(data, {
    tag:env.IMAGE_TAG, backend_digest:env.BACKEND_DIGEST, frontend_digest:env.FRONTEND_DIGEST,
    sources, recipe:hash, build_commit:commit,
    run:'https://github.com/elconcept/patron-build/actions/runs/123456789/attempts/2',
  });
  assert.doesNotMatch(JSON.stringify(data), /must-never|hidden|SUPABASE|DOCKERHUB/);
  assert.deepEqual(expectedPair(data, env.IMAGE_TAG, sources, hash), {
    backend_digest:env.BACKEND_DIGEST, frontend_digest:env.FRONTEND_DIGEST,
  });
  assert.equal(Object.keys(data.sources.mcp).length, 7);
});

test('no prior receipt or a new edition requires verification, conflicting evidence is rejected', () => {
  const data = create();
  assert.equal(expectedPair(null, env.IMAGE_TAG, sources, hash), null);
  const next = 'sha-' + '0'.repeat(24);
  assert.equal(expectedPair(data, next, sources, hash), null);
  for (const bad of [
    {...data, recipe:'f'.repeat(64)}, {...data, sources:{...sources,patron:'1'.repeat(40)}},
    {...data, sources:{...sources,mcp:{...sources.mcp,saos:'2'.repeat(40)}}},
    {...data, run:'https://example.invalid/'}, {...data, frontend_digest:''},
    {...data, private_input:'forbidden'}, {...data, sources:{...sources,mcp:{}}},
    {...data, run:data.run + '?secret'}, {...data, tag: [env.IMAGE_TAG]},
  ]) assert.throws(() => expectedPair(bad, env.IMAGE_TAG, sources, hash));
});

test('refuse wrong tag, digests, commit, recipe, run identifiers and duplicate images', () => {
  for (const fields of [
    {GITHUB_RUN_ID:'1\nextra=secret'}, {GITHUB_RUN_ATTEMPT:'0'}, {IMAGE_TAG:'latest'},
    {BACKEND_DIGEST:'sha256:abc'}, {FRONTEND_DIGEST:env.BACKEND_DIGEST},
    {BACKEND_DIGEST:[env.BACKEND_DIGEST]}, {FRONTEND_DIGEST:env.FRONTEND_DIGEST+'\n'},
  ]) assert.throws(() => create(fields));
  assert.throws(() => buildReceipt(env, sources, 'bad', commit));
  assert.throws(() => buildReceipt(env, sources, hash, 'HEAD'));
});

test('read only regular, valid receipts and distinguish them from absence', t => {
  const dir = mkdtempSync(join(tmpdir(), 'receipt-'));
  t.after(() => rmSync(dir, {recursive:true,force:true}));
  const file = join(dir,'release.json');
  assert.equal(readReceipt(file), null);
  for (const value of ['null', '[]', '{}', 'invalid']) {
    writeFileSync(file, value);
    assert.throws(() => readReceipt(file));
  }
  writeFileSync(file, JSON.stringify(create()));
  assert.deepEqual(readReceipt(file),create());
  const link = join(dir,'symlink');
  symlinkSync(file,link);
  assert.throws(() => readReceipt(link));
});
