import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const url = new URL('./publish-state.mjs', import.meta.url);
async function implementation() {
  assert.ok(existsSync(url), 'Completed-pair publication is not implemented');
  return import(url.href);
}
const hex = c => c.repeat(40);
const digest = c => 'sha256:' + c.repeat(64);
function input() {
  const tag = 'sha-' + 'c'.repeat(20);
  return {
    tag, sourceLock: 'recipe ' + hex('a') + '\npatron ' + hex('b') + '\n',
    overlayReport: { schemaVersion: 1, mode: 'complete', overlays: [] },
    updaterSource: 'export async function run() {}',
    images: ['backend', 'frontend'].map((role, i) => ({
      Id: digest(String(i + 1)),
      RepoTags: ['test-owner/patron:' + role + '-' + tag],
      RepoDigests: ['test-owner/patron@' + digest(String(i + 3))],
      Config: { Labels: { 'org.opencontainers.image.version': tag,
        'org.opencontainers.image.revision': hex('b'), 'io.patron.image.role': role } },
    })),
    publishedAt: '2026-11-29T10:00:00.000Z',
  };
}

test('manifest is created only for a matching complete image pair', async () => {
  const { makePair } = await implementation();
  const pair = makePair(input());
  assert.equal(pair.pairTag, input().tag);
  assert.equal(pair.recipeRevision, hex('a'));
  assert.equal(pair.upstreamRevision, hex('b'));
  assert.equal(pair.images.backend.digest, digest('3'));
  assert.equal(pair.images.frontend.digest, digest('4'));
  assert.match(pair.updater.sha256, /^[0-9a-f]{64}$/);
});

test('missing image, wrong source revision and mixed version are rejected', async () => {
  const { makePair } = await implementation();
  const missing = input(); missing.images.pop();
  assert.throws(() => makePair(missing), /pair|image/i);
  const mixed = input(); mixed.images[1].Config.Labels['org.opencontainers.image.version'] = 'sha-' + 'd'.repeat(20);
  assert.throws(() => makePair(mixed), /version|pair/i);
  const wrong = input(); wrong.images[1].Config.Labels['org.opencontainers.image.revision'] = hex('e');
  assert.throws(() => makePair(wrong), /revision/i);
});

test('a skipped overlay is carried publicly without being called complete', async () => {
  const { makePair } = await implementation();
  const data = input();
  data.overlayReport = {schemaVersion:1,mode:'partial',overlays:[{id:'web-origin',status:'skipped',reason:'application_failed',changedFiles:[]}]};
  const pair = makePair(data);
  assert.equal(pair.overlays.mode, 'partial');
  assert.equal(pair.overlays.overlays[0].status, 'skipped');
});

function fakeGithub(initialHead=null) {
  const calls = [];
  let head = initialHead;
  const trees = new Map();
  return {
    calls,
    request: async (method, route, body) => {
      calls.push({method,route,body});
      if (method === 'GET' && route.includes('/git/ref/')) {
        if (!head) { const e = new Error('not found'); e.status = 404; throw e; }
        return {object:{sha:head}};
      }
      if (method === 'GET' && route.includes('/git/commits/')) return {tree:{sha:'old-tree'}};
      if (method === 'POST' && route.endsWith('/git/trees')) {
        trees.set('new-tree',body.tree);
        return {sha:'new-tree'};
      }
      if (method === 'POST' && route.endsWith('/git/commits')) return {sha:'new-head'};
      if (method === 'POST' && route.endsWith('/git/refs')) {head=body.sha;return {object:{sha:head}};}
      if (method === 'PATCH' && route.includes('/git/refs/')) {head=body.sha;return {object:{sha:head}};}
      throw new Error('Unexpected request');
    },
  };
}

test('publishing changes the state ref only after writing both manifest and heartbeat', async () => {
  const { makePair, publishState } = await implementation();
  const github=fakeGithub();
  await publishState({github,repository:'test-owner/recipe',pair:makePair(input()),now:'2026-11-29T10:00:00.000Z'});
  const tree=github.calls.find(x=>x.route.endsWith('/git/trees')).body.tree;
  assert.deepEqual(tree.map(x=>x.path).sort(),['state/heartbeat.json','state/pair.json']);
  assert.ok(github.calls.at(-1).route.endsWith('/git/refs'));
  assert.equal(github.calls.find(x=>x.route.endsWith('/git/commits')).body.parents.length,0);
});

test('heartbeat-only update preserves the previous pair and records real repository activity', async () => {
  const { publishState } = await implementation();
  const github=fakeGithub('existing-head');
  await publishState({github,repository:'test-owner/recipe',now:'2026-11-29T10:00:00.000Z'});
  const tree=github.calls.find(x=>x.route.endsWith('/git/trees')).body.tree;
  assert.deepEqual(tree.map(x=>x.path),['state/heartbeat.json']);
  assert.equal(github.calls.find(x=>x.route.endsWith('/git/trees')).body.base_tree,'old-tree');
  assert.deepEqual(github.calls.find(x=>x.route.endsWith('/git/commits')).body.parents,['existing-head']);
  assert.ok(github.calls.some(x=>x.route.endsWith('/git/commits')));
  assert.ok(github.calls.at(-1).route.endsWith('/git/refs/heads/automation-state'));
});


test('unchanged images can reuse state only when both registry digests and source provenance match', async () => {
  const { makePair, reusablePair } = await implementation();
  const data=input(), pair=makePair(data);
  const descriptors={backend:{Descriptor:{digest:digest('3')}},frontend:{Descriptor:{digest:digest('4')}}};
  const args={pair,tag:data.tag,sourceLock:data.sourceLock,descriptors,updaterSource:data.updaterSource};
  assert.equal(reusablePair(args),true);
  assert.equal(reusablePair({...args,pair:undefined}),false);
  assert.equal(reusablePair({...args,pair:{...pair,pairTag:'sha-'+'f'.repeat(20)}}),false);
  assert.equal(reusablePair({...args,descriptors:{...descriptors,backend:{Descriptor:{digest:digest('5')}}}}),false);
});

test('retry after a failed state ref publication publishes the completed pair again', async () => {
  const { makePair, publishState } = await implementation();
  const github=fakeGithub(),request=github.request;
  let fail=true;
  github.request=async(method,route,body)=>{
    if(fail&&method==='POST'&&route.endsWith('/git/refs')){fail=false;const error=new Error('temporary state publication failure');error.status=503;throw error;}
    return request(method,route,body);
  };
  const pair=makePair(input());
  await assert.rejects(publishState({github,repository:'test-owner/recipe',pair}),/temporary/);
  assert.equal((await publishState({github,repository:'test-owner/recipe',pair})).pairPublished,true);
  assert.equal(github.calls.filter(x=>x.route.endsWith('/git/trees')).at(-1).body.tree.some(x=>x.path==='state/pair.json'),true);
});
