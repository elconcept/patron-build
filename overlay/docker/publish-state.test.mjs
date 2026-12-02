import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sourceOverlays, runtimeOverlays } from './overlays.mjs';

const url = new URL('./publish-state.mjs', import.meta.url);
async function implementation() {
  assert.ok(existsSync(url), 'Completed-pair publication is not implemented');
  return import(url.href);
}
const hex = c => c.repeat(40);
const digest = c => 'sha256:' + c.repeat(64);
// Fixture follows the recipe registry; invalid cases independently remove a required result.
const requiredOverlays=[...sourceOverlays,...runtimeOverlays].map(({id})=>id);
function input() {
  const tag = 'sha-' + 'c'.repeat(20);
  return {
    tag, sourceLock: 'recipe ' + hex('a') + '\npatron ' + hex('b') + '\n',
    overlayReport: { schemaVersion: 1, mode: 'complete', overlays: requiredOverlays.map(id=>({id,status:'applied'})) },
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

function operatorInput() {
  const data = input();
  for (const image of data.images) {
    image.Os = 'linux';
    image.Architecture = 'amd64';
    image.Config.Labels['io.patron.overlay.mode'] = 'complete';
  }
  data.requireOperator = true;
  data.operatorDescriptor = {
    Descriptor: { digest: digest('5') },
    SchemaV2Manifest: { config: { digest: digest('6') } },
  };
  data.images.push({
    Id: digest('6'),
    Os: 'linux',
    Architecture: 'amd64',
    RepoTags: ['test-owner/patron:operator-' + data.tag],
    RepoDigests: ['test-owner/patron@' + digest('5')],
    Config: { Labels: { 'org.opencontainers.image.version': data.tag,
      'org.opencontainers.image.revision': hex('a'), 'io.patron.image.role': 'operator' } },
  });
  return data;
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

test('a new manifest binds the third artifact to its registry manifest and config', async () => {
  const { makePair } = await implementation();
  const data = operatorInput();
  const pair = makePair(data);
  assert.deepEqual(Object.keys(pair.images).sort(), ['backend', 'frontend']);
  assert.deepEqual(pair.operator, {
    repository: 'test-owner/patron', tag: 'operator-' + data.tag,
    digest: digest('5'), configDigest: digest('6'),
  });
  assert.deepEqual(makePair({ ...data, operatorDescriptor: {
    Descriptor: data.operatorDescriptor.Descriptor, OCIManifest: data.operatorDescriptor.SchemaV2Manifest,
  } }).operator, pair.operator);
  assert.throws(() => makePair({ ...input(), requireOperator: true }), /operator image/i);
  assert.throws(() => makePair({ ...data, operatorDescriptor: undefined }), /operator manifest/i);
  assert.throws(() => makePair({ ...data, operatorDescriptor: [data.operatorDescriptor] }), /operator manifest/i);
  data.images[2].Config.Labels['org.opencontainers.image.revision'] = hex('b');
  assert.throws(() => makePair(data), /operator.*revision/i);
});

test('new releases bind the checksummed PostgreSQL catalog to the immutable backend and module', async () => {
  const { makePair } = await implementation();
  const { makeMigrationBundle, postgresBundleLabel, postgresModulePath } = await import('./postgres.mjs');
  const { createHash } = await import('node:crypto');
  const sha256 = contents => createHash('sha256').update(contents).digest('hex');
  const data = operatorInput();
  const migrationBundle = makeMigrationBundle(hex('b'), [['001_fixture.sql', '-- UP\nSELECT 1;\n-- DOWN\nSELECT 2;']]);
  const migrationSource = 'export const fixture = true;';
  assert.throws(() => makePair({ ...data, requirePostgres: true }), /PostgreSQL/);
  const bundleHash = sha256(JSON.stringify(migrationBundle));
  data.images[0].Config.Labels[postgresBundleLabel] = bundleHash;
  const pair = makePair({ ...data, requirePostgres: true, migrationBundle, migrationSource });
  assert.deepEqual(pair.postgres, { bundle: migrationBundle, sha256: bundleHash,
    module: { path: postgresModulePath, sha256: sha256(migrationSource) } });
  data.images[0].Config.Labels[postgresBundleLabel] = '0'.repeat(64);
  assert.throws(() => makePair({ ...data, migrationBundle, migrationSource }), /PostgreSQL.*image/);
});

test('new pair preparation rejects operator digest, config, platform and repository mismatches', async () => {
  const { makePair } = await implementation();
  const variants = [
    (data, image) => { image.RepoDigests = ['test-owner/patron@' + digest('7')]; },
    (data, image) => { image.Id = digest('7'); },
    (data, image) => { image.Architecture = 'arm64'; },
    (data, image) => { image.RepoTags = ['other-owner/patron:operator-' + data.tag]; },
  ];
  for (const mutate of variants) {
    const data = operatorInput();
    mutate(data, data.images[2]);
    assert.throws(() => makePair(data), /operator/i);
  }
});

test('operator publication accepts the containerd manifest ID while retaining the registry config digest', async () => {
  const { makePair } = await implementation();
  const data = operatorInput();
  // CI run 46224734184 reported these distinct BuildKit manifest and config digests.
  const manifestDigest = 'sha256:8a061bd917de61965d8a8312dfd193d2304a59c151c21e0bccbf0dc32d8702da';
  const configDigest = 'sha256:d07bddf9833cef4c68dc10b9f53fc9e3adcbd2f23d344d828568d0b3cae6d5c5';
  const operator = data.images[2];
  operator.Id = manifestDigest;
  operator.Descriptor = { digest: manifestDigest, mediaType: 'application/vnd.oci.image.manifest.v1+json' };
  operator.RepoDigests = [`test-owner/patron@${manifestDigest}`];
  data.operatorDescriptor = { Descriptor: operator.Descriptor, OCIManifest: { config: { digest: configDigest } } };

  assert.deepEqual(makePair(data).operator, {
    repository: 'test-owner/patron', tag: 'operator-' + data.tag, digest: manifestDigest, configDigest,
  });
  operator.Descriptor = { ...operator.Descriptor, digest: digest('7') };
  assert.throws(() => makePair(data), /Unverified operator manifest or config digest/);
});

test('staged releases require a unified overlay mode and the retained immutable digest', async () => {
  const { verifyStagedImages } = await implementation();
  const data = { ...operatorInput(), repository: 'test-owner/patron',
    retained: { backend: digest('3'), frontend: null, operator: null } };
  assert.doesNotThrow(() => verifyStagedImages(data));
  assert.throws(() => verifyStagedImages({ ...data, retained: { ...data.retained, backend: digest('7') } }), /backend.*digest/);
  data.images[1].Config.Labels['io.patron.overlay.mode'] = 'upstream-fallback';
  assert.throws(() => verifyStagedImages(data), /Staged frontend/);
});

test('registry scan distinguishes absence from registry failure and guards planned tags', t => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'patron-registry-tag-plan-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  writeFileSync(path.join(directory, 'tag'), input().tag + '\n');
  writeFileSync(path.join(directory, 'docker'), `#!/bin/sh
[ "$1:$2:$3:$4:$5" = 'buildx:imagetools:inspect:--format:{{json .Manifest}}' ] || exit 2
case "$6:$REGISTRY_STATE" in
  *:frontend-*:before) printf 'ERROR: docker.io/%s: not found\\n' "$6" >&2; exit 1 ;;
  *:frontend-*:denied) printf 'ERROR: registry authorization failed\\n' >&2; exit 1 ;;
  *) printf '{"digest":"${digest('3')}"}\\n' ;;
esac
`, { mode: 0o700 });
  const invoke = (mode, registryState) => spawnSync(process.execPath, [fileURLToPath(url), mode, directory], {
    encoding: 'utf8', env: { ...process.env, PATH: directory + path.delimiter + process.env.PATH,
      REGISTRY_STATE: registryState, DOCKERHUB_USERNAME: 'test-owner' },
  });
  const scan = invoke('scan', 'before');
  assert.equal(scan.status, 0, scan.stderr);
  assert.deepEqual(JSON.parse(readFileSync(path.join(directory, 'registry-images.json'), 'utf8')),
    { backend: digest('3'), frontend: null, operator: digest('3') });
  assert.equal(invoke('guard', 'before').status, 0);
  const changed = invoke('guard', 'after');
  assert.notEqual(changed.status, 0);
  assert.match(changed.stderr, /tags changed/);
  const denied = invoke('scan', 'denied');
  assert.notEqual(denied.status, 0);
  assert.match(denied.stderr, /Unable to determine immutable tag status/);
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

test('incomplete source or OCR overlays cannot prepare or reuse a release', async () => {
  const { makePair, reusablePair } = await implementation();
  for(const mutate of [r=>{r.mode='partial';},r=>{r.mode='upstream-fallback';},r=>{r.overlays=r.overlays.filter(x=>x.id!=='web-auth');},r=>{r.overlays=r.overlays.filter(x=>x.id!=='local-ocr-runtime');},r=>{r.overlays[0].status='skipped';}]){
    const data=input();mutate(data.overlayReport);
    assert.throws(()=>makePair(data),/complete|overlay/i);
    const valid=input();const pair=makePair(valid);pair.overlays=data.overlayReport;
    const descriptors={backend:{Descriptor:{digest:digest('3')}},frontend:{Descriptor:{digest:digest('4')}}};
    assert.equal(reusablePair({...valid,pair,descriptors}),false);
  }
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
  const { makePair, publishState } = await implementation();
  const github=fakeGithub('existing-head');
  await publishState({github,repository:'test-owner/recipe',verifiedPair:makePair(input()),now:'2026-11-29T10:00:00.000Z'});
  const tree=github.calls.find(x=>x.route.endsWith('/git/trees')).body.tree;
  assert.deepEqual(tree.map(x=>x.path),['state/heartbeat.json']);
  assert.equal(github.calls.find(x=>x.route.endsWith('/git/trees')).body.base_tree,'old-tree');
  assert.deepEqual(github.calls.find(x=>x.route.endsWith('/git/commits')).body.parents,['existing-head']);
  assert.ok(github.calls.some(x=>x.route.endsWith('/git/commits')));
  assert.ok(github.calls.at(-1).route.endsWith('/git/refs/heads/automation-state'));
});

test('state and heartbeat refuse incomplete release evidence before any GitHub request',async()=>{
  const { makePair, publishState }=await implementation();
  const pair=makePair(input());pair.overlays.overlays.pop();
  for(const evidence of [{pair},{verifiedPair:pair},{}]){
    const github=fakeGithub();
    await assert.rejects(publishState({github,repository:'test-owner/recipe',...evidence}),/complete|overlay|evidence/i);
    assert.equal(github.calls.length,0);
  }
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

test('operator-enabled state reuse verifies both digests and rejects legacy state', async () => {
  const { makePair, reusablePair } = await implementation();
  const data = operatorInput(), pair = makePair(data);
  const descriptors = { backend: { Descriptor: { digest: digest('3') } },
    frontend: { Descriptor: { digest: digest('4') } }, operator: data.operatorDescriptor };
  const args = { pair, tag: data.tag, sourceLock: data.sourceLock, descriptors,
    updaterSource: data.updaterSource, requireOperator: true };
  assert.equal(reusablePair(args), true);
  assert.equal(reusablePair({ ...args, pair: makePair(input()) }), false);
  assert.equal(reusablePair({ ...args, descriptors: { ...descriptors, operator: undefined } }), false);
  assert.equal(reusablePair({ ...args, descriptors: { ...descriptors,
    operator: { ...data.operatorDescriptor, Descriptor: { digest: digest('7') } } } }), false);
  assert.equal(reusablePair({ ...args, descriptors: { ...descriptors, operator: {
    Descriptor: { digest: digest('5') }, OCIManifest: { config: { digest: digest('7') } },
  } } }), false);
});

test('new publication refuses a missing operator before changing GitHub state', async () => {
  const { makePair, publishState } = await implementation();
  const github = fakeGithub();
  const args = { github, repository: 'test-owner/recipe', requireOperator: true };
  await assert.rejects(publishState({ ...args, pair: makePair(input()) }), /operator/i);
  assert.equal(github.calls.length, 0);
  const pair = makePair(operatorInput());
  await publishState({ ...args, pair });
  const tree = github.calls.find(x => x.route.endsWith('/git/trees')).body.tree;
  assert.deepEqual(JSON.parse(tree.find(x => x.path === 'state/pair.json').content).operator, pair.operator);
});

test('a failed operator upload leaves moving application tags and publication untouched', t => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'patron-publish-failure-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q', directory]);
  const commands = path.join(directory, 'bin');
  mkdirSync(commands);
  mkdirSync(path.join(directory, 'build-output'));
  const { tag } = input();
  writeFileSync(path.join(directory, 'build-output/tag'), tag + '\n');
  writeFileSync(path.join(directory, 'build-output/registry-images.json'),
    JSON.stringify({ backend: null, frontend: null, operator: null }));
  const commandLog = path.join(directory, 'commands.log');
  const mock = (name, script) => writeFileSync(path.join(commands, name), '#!/bin/sh\n' + script, { mode: 0o700 });
  mock('curl', 'cat >/dev/null\nprintf "{}\\n"\n');
  const jq = execFileSync('which', ['jq'], { encoding: 'utf8' }).trim();
  mock('jq', `case "$1" in -r) exec '${jq}' "$@" ;; *) cat >/dev/null; printf 'fixture\\n' ;; esac\n`);
  mock('node', 'printf "node %s\\n" "$*" >> "$COMMAND_LOG"\n');
  mock('docker', `printf 'docker %s\\n' "$*" >> "$COMMAND_LOG"
case "$1:$2" in push:*:operator-*) exit 1 ;; esac
`);
  const script = fileURLToPath(new URL('../../scripts/publish.sh', import.meta.url));
  const result = spawnSync('bash', [script], { cwd: directory, encoding: 'utf8', env: {
    ...process.env, PATH: commands + path.delimiter + process.env.PATH,
    COMMAND_LOG: commandLog, DOCKERHUB_USERNAME: 'test-owner', DOCKERHUB_TOKEN: 'fixture',
  } });

  const calls = readFileSync(commandLog, 'utf8').trim().split('\n');
  assert.deepEqual(calls, ['node overlay/docker/release-guard.mjs build-output','node overlay/docker/publish-state.mjs guard build-output',
    ...['backend', 'frontend', 'operator'].map(role => `docker push test-owner/patron:${role}-${tag}`)]);
  assert.equal(result.status, 1);
});

function mockedBuild(t, roles, failRecovery = false, reportOverride) {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'patron-build-recovery-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const commands = path.join(directory, 'bin');
  mkdirSync(commands);
  mkdirSync(path.join(directory, 'overlay', 'docker'), { recursive: true });
  for(const name of ['release-guard.mjs','overlays.mjs'])writeFileSync(path.join(directory,'overlay/docker',name),readFileSync(new URL(name,import.meta.url)));
  const commandLog = path.join(directory, 'commands.log');
  writeFileSync(commandLog, '');
  const registry = JSON.stringify(Object.fromEntries(['backend', 'frontend', 'operator'].map((role, index) =>
    [role, roles.includes(role) ? digest(String(index + 3)) : null])));
  const mock = (name, script) => writeFileSync(path.join(commands, name), '#!/bin/sh\n' + script, { mode: 0o700 });
  mock('git', `case "$*" in
  'rev-parse --show-toplevel') pwd ;; 'rev-parse HEAD') echo '${hex('a')}' ;;
  'ls-remote '*) echo '${hex('b')}    HEAD' ;; 'archive '*) printf 'archive' ;;
  'init -q '*) mkdir -p "$3" ;;
esac
`);
  mock('node', `printf 'node %s\\n' "$*" >> "$COMMAND_LOG"
case "$1" in */release-guard.mjs) exec '${process.execPath}' "$@" ;; esac
case "$2" in
  scan) printf '%s\\n' '$REGISTRY' > "$3/registry-images.json" ;;
  reuse) exit 1 ;;
esac
`.replace('$REGISTRY', registry));
  mock('docker', `printf 'docker %s\\n' "$*" >> "$COMMAND_LOG"
case "$1:$2" in
  manifest:inspect) echo 'fixture manifest' ;;
  pull:*) exit ${failRecovery ? 1 : 0} ;;
  create:*) echo 'fixture-probe' ;;
  cp:*) printf '%s\\n' '${JSON.stringify(reportOverride||input().overlayReport)}' > "$3" ;;
  image:inspect) printf '[]\\n' ;;
  build:*) cat >/dev/null ;;
esac
`);
  writeFileSync(path.join(directory, 'overlay/docker/build-pair.sh'), `#!/bin/bash
printf 'build-pair %s %s\\n' "$PATRON_BUILD_BACKEND" "$PATRON_BUILD_FRONTEND" >> "$COMMAND_LOG"
printf '%s\\n' '${JSON.stringify(reportOverride||input().overlayReport)}' > "$3/overlays.json"
`);
  mock('curl', 'cat >/dev/null\nprintf "{}\\n"\n');
  const jq = execFileSync('which', ['jq'], { encoding: 'utf8' }).trim();
  mock('jq', `case "$1" in -n|-e|-er) cat >/dev/null; printf 'fixture\\n' ;; *) exec '${jq}' "$@" ;; esac\n`);
  const env = { ...process.env, PATH: commands + path.delimiter + process.env.PATH,
    COMMAND_LOG: commandLog, DOCKERHUB_USERNAME: 'test-owner', DOCKERHUB_TOKEN: 'fixture', PUBLISH_IMAGES: 'true' };
  const run = name => spawnSync('bash', [fileURLToPath(new URL('../../scripts/' + name, import.meta.url))],
    { cwd: directory, env, encoding: 'utf8' });
  return { run, commands: () => readFileSync(commandLog, 'utf8').trim().split('\n') };
}

test('already-current inspects both retained reports and incomplete images cannot bypass the push guard',t=>{
  for(const mode of ['complete','partial','upstream-fallback']){
    const data=input().overlayReport;data.mode=mode;
    const fixture=mockedBuild(t,['backend','frontend','operator'],false,data);
    const built=fixture.run('build.sh');
    assert.equal(built.status,mode==='complete'?0:1,built.stderr);
    const log=fixture.commands();
    assert.ok(log.filter(line=>line.startsWith('docker cp ')&&line.includes('/app/overlay-status.json')).length>=3);
    assert.ok(!log.some(line=>line.startsWith('build-pair ')||line.startsWith('docker build ')));
    if(mode!=='complete'){
      assert.equal(fixture.run('publish.sh').status,1);
      assert.ok(!fixture.commands().some(line=>line.startsWith('docker push ')));
    }
  }
});

test('a fresh production build cannot return success after fallback or a missing required overlay',t=>{
  for(const mutate of [r=>{r.mode='upstream-fallback';},r=>{r.overlays=r.overlays.filter(x=>x.id!=='web-auth');}]){
    const data=input().overlayReport;mutate(data);const fixture=mockedBuild(t,[],false,data);
    assert.equal(fixture.run('build.sh').status,1);
    assert.ok(fixture.commands().some(line=>line==='build-pair true true'));
    assert.ok(!fixture.commands().some(line=>line.startsWith('docker push ')));
  }
});

test('a complete confirmed release with a recovery failure triggers no replacement build', t => {
  const fixture = mockedBuild(t, ['backend', 'frontend', 'operator'], true);
  assert.equal(fixture.run('build.sh').status, 1);
  assert.ok(fixture.commands().some(line => line.startsWith('docker pull ')));
  assert.ok(fixture.commands().every(line => !/^(?:docker (?:build|push) |build-pair )/.test(line)));
});

for (const roles of [['backend'], ['backend', 'frontend']]) {
  test(`partial publication retains ${roles.join(' and ')} while uploading only absent immutable roles`, t => {
    const fixture = mockedBuild(t, roles);
    const built = fixture.run('build.sh');
    assert.equal(built.status, 0, built.stderr);
    const publication = fixture.run('publish.sh');
    assert.equal(publication.status, 0, publication.stderr);
    const log = fixture.commands();
    assert.equal(log.includes('build-pair false true'), roles.length === 1);
    const immutablePushes = log.filter(line => line.startsWith('docker push ') && !line.endsWith('-latest'));
    assert.deepEqual(immutablePushes.map(line => line.split(':')[1].split('-sha-')[0]),
      roles.length === 1 ? ['frontend', 'operator'] : ['operator']);
  });
}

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
