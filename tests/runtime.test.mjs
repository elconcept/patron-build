import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resources } from './e2e/instance.mjs';

const project = 'patron-e2e-' + 'b'.repeat(24);
function state(volumes = '',network = '',containers = '') {
  return (...args) => {
    const prefix = args.join(' ');
    if (prefix.startsWith('volume ls ')) return volumes;
    if (prefix.startsWith('network ls ')) return network;
    if (prefix.startsWith('ps ')) return containers;
    throw new Error('Unexpected Docker invocation');
  };
}

test('isolation refuses non-test names before contacting the Docker daemon', () => {
  for (const id of ['patron-dev','patron-local','patron-e2e',project + '/..',project + '-a','',undefined]) {
    assert.throws(() => resources(id,assert.fail),/project/);
  }
});

test('isolation recognizes new projects and checks labels on existing resources', () => {
  const volume = project + '_db-data';
  const network = project + '_default';
  const container = project + '-db-1';
  assert.equal(resources(project,state()),false);
  for (const [v,n,c] of [[volume,'',''],['',network,''],['','',container]]) {
    const entry = name => name ? name + ' ' + project + '\n' : '';
    assert.equal(resources(project,state(entry(v),entry(n),entry(c))),true);
    assert.throws(() => resources(project,state(v,n,c)));
    assert.throws(() => resources(project,state(...[v,n,c].map(x => x ? x + ' patron-dev' : ''))));
  }
  assert.throws(() => resources(project,state('patron-dev_db-data ' + project)));
});

test('existing trial configuration is never reused, even in local mode', async t => {
  const { trialStacks } = await import('../runtime/up.mjs');
  const { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const before = process.cwd();
  const temp = mkdtempSync(join(tmpdir(),'patron-isolation-'));
  t.after(() => { process.chdir(before);rmSync(temp,{recursive:true,force:true}); });
  process.chdir(temp);
  const dir = join('.work',project);
  mkdirSync(dir,{recursive:true});
  const file = join(dir,'.env');
  writeFileSync(file,'keep me');
  assert.throws(() => trialStacks({project:'patron-dev',host:{}}),/project/);
  assert.throws(() => trialStacks({project,host:{}}),/already exists/);
  assert.equal(readFileSync(file,'utf8'),'keep me');
});

test('reject a false CI identity before using Docker or creating a local stack', async () => {
  const { isolate } = await import('./e2e/instance.mjs');
  assert.throws(() => isolate({host:{GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'pull_request',PATH:process.env.PATH}}),/acceptance|env/);
  assert.throws(() => isolate({host:{GITHUB_ACTIONS:'true'},local:true}),/local/);
});

test('trial stack refuses tags and unrelated digests before touching Docker', async () => {
  const { trialStacks } = await import('../runtime/up.mjs');
  const host = {DOCKERHUB_USERNAME:'sample',EXPECTED_BACKEND_DIGEST:'sha256:'+'1'.repeat(64),
    EXPECTED_FRONTEND_DIGEST:'sha256:'+'2'.repeat(64)};
  const options = {host,project};
  const candidate = {PATRON_BACKEND_IMAGE:'sample/patron@'+host.EXPECTED_BACKEND_DIGEST,
    PATRON_FRONTEND_IMAGE:'sample/patron@'+host.EXPECTED_FRONTEND_DIGEST};
  for (const change of [
    {PATRON_BACKEND_IMAGE:'sample/patron:backend-latest'},
    {PATRON_FRONTEND_IMAGE:'sample/patron@sha256:'+'3'.repeat(64)},
    {PATRON_FRONTEND_IMAGE:'other/patron@'+host.EXPECTED_FRONTEND_DIGEST},
    {OPENAI_API_KEY:'synthetic'},
  ]) assert.throws(() => trialStacks({...options,candidate:{...candidate,...change}}),/trial pair/);
});
