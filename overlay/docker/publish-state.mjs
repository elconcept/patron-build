#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { postgresBundleLabel, postgresModulePath, validateReleaseSchema } from './postgres.mjs';
import { assertCompleteOverlays, assertBuildProvenance, assertCompletePair, currentRecipeRevision, requireCompleteRelease } from './release-guard.mjs';

const sha = /^[0-9a-f]{40}$/;
const digest = /^sha256:[0-9a-f]{64}$/;
const pairTag = /^sha-[0-9a-f]{20}$/;
const repositoryPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const pairRoles = ['backend', 'frontend'];
const releaseRoles = [...pairRoles, 'operator'];
const hash = source => crypto.createHash('sha256').update(source).digest('hex');

function postgresRelease({ migrationBundle, migrationSource, upstreamRevision, backend }) {
  if (!migrationBundle || typeof migrationSource !== 'string' || !migrationSource) throw new Error('Missing PostgreSQL release artifacts');
  const postgres = { bundle: migrationBundle, sha256: hash(JSON.stringify(migrationBundle)),
    module: { path: postgresModulePath, sha256: hash(migrationSource) } };
  validateReleaseSchema({ upstreamRevision, postgres });
  if (backend?.Config?.Labels?.[postgresBundleLabel] !== postgres.sha256) {
    throw new Error('PostgreSQL bundle checksum does not match the backend image');
  }
  return postgres;
}

function checkPostgresRelease(pair, migrationSource) {
  validateReleaseSchema(pair);
  const module = pair.postgres.module;
  if (module?.path !== postgresModulePath || !/^[0-9a-f]{64}$/.test(module.sha256 || '') ||
      (migrationSource !== undefined && module.sha256 !== hash(migrationSource))) {
    throw new Error('Invalid PostgreSQL module provenance');
  }
}

export function verifyStagedImages({ tag, repository, sourceLock, images, overlayReport, retained }) {
  const sources = Object.fromEntries(sourceLock.trim().split(/\r?\n/).map(line => line.split(/\s+/)));
  if (!pairTag.test(tag) || !sha.test(sources.recipe || '') || !sha.test(sources.patron || '')) {
    throw new Error('Invalid release source provenance');
  }
  assertCompleteOverlays(overlayReport);
  for (const role of releaseRoles) {
    const image = images.find(item => item.RepoTags?.includes(`${repository}:${role}-${tag}`));
    const labels = image?.Config?.Labels;
    const revision = role === 'operator' ? sources.recipe : sources.patron;
    if (image?.Os !== 'linux' || image?.Architecture !== 'amd64' || !digest.test(image.Id || '') ||
        labels?.['io.patron.image.role'] !== role || labels?.['org.opencontainers.image.revision'] !== revision ||
        labels?.['org.opencontainers.image.version'] !== tag ||
        (role !== 'operator' && labels?.['io.patron.overlay.mode'] !== overlayReport.mode)) {
      throw new Error(`Staged ${role} image does not match the release`);
    }
    if (retained[role] && !image.RepoDigests?.includes(`${repository}@${retained[role]}`)) {
      throw new Error(`Staged ${role} image does not match its immutable registry digest`);
    }
  }
}

function immutableTagDigest(reference) {
  // Buildx uses the configured registry login and distinguishes a missing
  // reference from failed authentication, transport, or registry responses.
  let manifest;
  try {
    manifest = execFileSync('docker', ['buildx', 'imagetools', 'inspect', '--format', '{{json .Manifest}}', reference],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
  } catch (error) {
    const diagnostic = String(error.stderr || '').trim();
    if ([reference, 'docker.io/' + reference].some(ref => diagnostic === `ERROR: ${ref}: not found`)) return null;
    throw new Error('Unable to determine immutable tag status: ' + reference);
  }
  const registryDigest = JSON.parse(manifest)?.digest;
  if (!digest.test(registryDigest || '')) throw new Error('Invalid immutable tag digest: ' + reference);
  return registryDigest;
}

function operatorDigests(descriptor) {
  const manifestDigest = descriptor?.Descriptor?.digest;
  const configDigest = (descriptor?.SchemaV2Manifest ?? descriptor?.OCIManifest)?.config?.digest;
  if (!digest.test(manifestDigest || '') || !digest.test(configDigest || '')) return undefined;
  return { digest: manifestDigest, configDigest };
}

function verifiedOperator({ images, repository, tag, recipeRevision, descriptor }) {
  const operatorTag = 'operator-' + tag;
  const image = images.find(item => item.RepoTags?.includes(`${repository}:${operatorTag}`));
  if (!image) throw new Error('Missing operator image in the pair repository');
  if (image.Os !== 'linux' || image.Architecture !== 'amd64') throw new Error('Invalid operator image platform');
  const labels = image.Config?.Labels || {};
  if (labels['org.opencontainers.image.revision'] !== recipeRevision) throw new Error('Operator recipe revision mismatch');
  if (labels['org.opencontainers.image.version'] !== tag || labels['io.patron.image.role'] !== 'operator') {
    throw new Error('Operator image role or pair version mismatch');
  }
  const remote = operatorDigests(descriptor);
  // The containerd image store reports its target manifest as Id; the classic
  // store reports the image config as Id and has no target Descriptor.
  const matchesLocalImage = remote && (image.Descriptor
    ? image.Descriptor.digest === remote.digest && [remote.digest, remote.configDigest].includes(image.Id)
    : image.Id === remote.configDigest);
  if (!matchesLocalImage || !image.RepoDigests?.includes(`${repository}@${remote.digest}`)) {
    throw new Error('Unverified operator manifest or config digest');
  }
  return { repository, tag: operatorTag, ...remote };
}

function validOperatorReference(operator, repository, tag) {
  return pairTag.test(tag || '') && repositoryPattern.test(repository || '') && operator?.repository === repository &&
    operator.tag === 'operator-' + tag && digest.test(operator.digest || '') && digest.test(operator.configDigest || '');
}

export function makePair({ tag, sourceLock, overlayReport, images, operatorDescriptor, requireOperator = false,
  migrationBundle, migrationSource, requirePostgres = false,
  updaterSource, publishedAt = new Date().toISOString() }) {
  if (!pairTag.test(tag)) throw new Error('Invalid pair tag');
  const sources = Object.fromEntries(sourceLock.trim().split(/\r?\n/).map(line => line.split(/\s+/)));
  if (!sha.test(sources.recipe || '') || !sha.test(sources.patron || '')) throw new Error('Invalid source revision');
  if (!Array.isArray(images) || ![2, 3].includes(images.length)) throw new Error('A complete image pair is required');
  if (requireOperator && images.length !== 3) throw new Error('Missing operator image');
  const pairImages = {};
  let repository;
  for (const role of pairRoles) {
    const item = images.find(image => image.RepoTags?.some(value => value.endsWith(':' + role + '-' + tag)));
    if (!item) throw new Error('Missing pair image: ' + role);
    const tagged = item.RepoTags.find(value => value.endsWith(':' + role + '-' + tag));
    const repo = tagged.slice(0, tagged.lastIndexOf(':'));
    if (!repositoryPattern.test(repo) || (repository && repository !== repo)) throw new Error('Image repository mismatch');
    repository = repo;
    const labels = item.Config?.Labels || {};
    if (labels['org.opencontainers.image.version'] !== tag) throw new Error('Mixed pair versions');
    if (labels['org.opencontainers.image.revision'] !== sources.patron) throw new Error('Mixed upstream revisions');
    if (labels['io.patron.image.role'] !== role) throw new Error('Image role mismatch');
    const manifests = [...new Set((item.RepoDigests || []).filter(x => x.startsWith(repo + '@')).map(x => x.slice(repo.length + 1)))];
    if (manifests.length !== 1 || !digest.test(manifests[0])) throw new Error('Unverified image manifest');
    pairImages[role] = { repository: repo, tag: role + '-' + tag, digest: manifests[0] };
  }
  assertCompleteOverlays(overlayReport);
  const overlays = (overlayReport.overlays || []).map(item => {
    if (!/^[a-z][a-z0-9-]*$/.test(item.id) || !['applied', 'already-satisfied', 'skipped'].includes(item.status)) throw new Error('Invalid overlay compatibility result');
    return { id: item.id, status: item.status, ...(item.reason ? { reason: String(item.reason).replace(/[^a-z_]/g, '').slice(0,80) } : {}) };
  });
  const operator = images.length === 3 ? verifiedOperator({ images, repository, tag,
    recipeRevision: sources.recipe, descriptor: operatorDescriptor }) : undefined;
  const postgres = requirePostgres || migrationBundle ? postgresRelease({ migrationBundle, migrationSource,
    upstreamRevision: sources.patron, backend: images.find(image => image.RepoTags?.includes(`${repository}:backend-${tag}`)) }) : undefined;
  return { schemaVersion: 1, pairTag: tag, recipeRevision: sources.recipe, upstreamRevision: sources.patron,
    publishedAt, images: pairImages, overlays: { mode: overlayReport.mode, overlays },
    ...(operator ? { operator } : {}),
    ...(postgres ? { postgres } : {}),
    updater: { path: 'overlay/docker/reconcile.mjs', sha256: crypto.createHash('sha256').update(updaterSource).digest('hex') } };
}

export function reusablePair({pair,tag,sourceLock,descriptors,updaterSource,requireOperator=false,requirePostgres=false,migrationSource}) {
  const sources=Object.fromEntries(sourceLock.trim().split(/\r?\n/).map(line=>line.split(/\s+/)));
  if(pair?.schemaVersion!==1||pair.pairTag!==tag||pair.recipeRevision!==sources.recipe||pair.upstreamRevision!==sources.patron)return false;
  try{assertCompleteOverlays(pair.overlays,{requireSchema:false});}catch{return false;}
  if(pair.updater?.path!=='overlay/docker/reconcile.mjs'||pair.updater.sha256!==crypto.createHash('sha256').update(updaterSource).digest('hex'))return false;
  const matchingPair = pairRoles.every(role => pair.images?.[role]?.tag === role + '-' + tag &&
    digest.test(pair.images[role].digest || '') && pair.images[role].digest === descriptors[role]?.Descriptor?.digest);
  if (!matchingPair) return false;
  if (requirePostgres || pair.postgres !== undefined) {
    try { checkPostgresRelease(pair, migrationSource); } catch { return false; }
  }
  if (!requireOperator && pair.operator === undefined) return true;
  const remote = operatorDigests(descriptors.operator);
  return Boolean(validOperatorReference(pair.operator, pair.images.backend.repository, tag) && remote &&
    pair.operator.digest === remote.digest && pair.operator.configDigest === remote.configDigest);
}

export async function publishState({ github, repository, pair, verifiedPair, requireOperator = false, requirePostgres = false, now = new Date().toISOString() }) {
  if (!repositoryPattern.test(repository)) throw new Error('Invalid recipe repository');
  const evidence=pair||verifiedPair;
  if(!evidence)throw new Error('Completed release evidence is required before state or heartbeat publication');
  assertCompleteOverlays(evidence.overlays,{requireSchema:false});
  if ((requireOperator || pair?.operator !== undefined) &&
    !validOperatorReference(pair?.operator, pair?.images?.backend?.repository, pair?.pairTag)) {
    throw new Error('Completed state requires a verified operator image reference');
  }
  if (requirePostgres || pair?.postgres !== undefined) checkPostgresRelease(pair);
  const prefix = '/repos/' + repository;
  const branch = 'automation-state';
  let head;
  try { head = (await github.request('GET', prefix + '/git/ref/heads/' + branch)).object.sha; }
  catch (error) { if (error.status !== 404) throw error; }
  const base = head ? (await github.request('GET', prefix + '/git/commits/' + head)).tree.sha : undefined;
  const tree = [{ path: 'state/heartbeat.json', mode: '100644', type: 'blob',
    content: JSON.stringify({ schemaVersion:1, checkedAt:now },null,2) + '\n' }];
  if (pair) tree.push({ path:'state/pair.json',mode:'100644',type:'blob',content:JSON.stringify(pair,null,2)+'\n' });
  const createdTree = await github.request('POST', prefix + '/git/trees', { ...(base ? {base_tree:base} : {}), tree });
  const commit = await github.request('POST', prefix + '/git/commits', {
    message: pair ? 'Publish verified Patron pair ' + pair.pairTag : 'Refresh Patron upstream automation heartbeat',
    tree: createdTree.sha, parents: head ? [head] : [],
  });
  if (head) await github.request('PATCH', prefix + '/git/refs/heads/' + branch, {sha:commit.sha,force:false});
  else await github.request('POST', prefix + '/git/refs', {ref:'refs/heads/'+branch,sha:commit.sha});
  return { branch, commit: commit.sha, pairPublished: Boolean(pair) };
}

function githubClient(token) {
  if (!token) throw new Error('Missing Actions token');
  return { async request(method, route, body) {
    const response = await fetch('https://api.github.com' + route, {method,
      headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','content-type':'application/json'},
      ...(body ? {body:JSON.stringify(body)} : {}), signal:AbortSignal.timeout(30000)});
    if (!response.ok) {const error=new Error('GitHub state request failed: HTTP '+response.status);error.status=response.status;throw error;}
    return response.json();
  }};
}

function registryDescriptor(repository, role, tag) {
  return JSON.parse(execFileSync('docker', ['manifest', 'inspect', '--verbose', `${repository}:${role}-${tag}`],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 }));
}

async function writePreparedPair(output, pair) {
  await fs.writeFile(path.join(output, 'operator-image.json'), JSON.stringify(pair.operator, null, 2) + '\n');
  await fs.writeFile(path.join(output, 'pair.json'), JSON.stringify(pair, null, 2) + '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, output = 'build-output'] = process.argv.slice(2);
  const input = file => fs.readFile(path.join(output, file), 'utf8');
  const readMigrationSource = () => fs.readFile(new URL('./postgres.mjs', import.meta.url), 'utf8');
  if (['scan', 'guard', 'verify-staged'].includes(mode)) {
    const tag = (await input('tag')).trim();
    const repository = process.env.DOCKERHUB_USERNAME + '/patron';
    if (!process.env.DOCKERHUB_USERNAME || !repositoryPattern.test(repository) || !pairTag.test(tag)) {
      throw new Error('Invalid release repository or tag');
    }
    if (mode === 'verify-staged') {
      const sourceLock = await input('sources.lock'), images = JSON.parse(await input('staged-images.json'));
      verifyStagedImages({ tag, repository, sourceLock, images, overlayReport: JSON.parse(await input('overlays.json')),
        retained: JSON.parse(await input('registry-images.json')) });
      const upstreamRevision = sourceLock.match(/^patron ([0-9a-f]{40})$/m)?.[1];
      postgresRelease({ migrationBundle: JSON.parse(await input('postgres-release.json')), migrationSource: await readMigrationSource(),
        upstreamRevision, backend: images.find(image => image.RepoTags?.includes(`${repository}:backend-${tag}`)) });
    } else {
      const observed = Object.fromEntries(releaseRoles.map(role => [role, immutableTagDigest(`${repository}:${role}-${tag}`)]));
      if (mode === 'scan') await fs.writeFile(path.join(output, 'registry-images.json'), JSON.stringify(observed) + '\n');
      else {
        const planned = JSON.parse(await input('registry-images.json'));
        if (releaseRoles.some(role => planned[role] !== observed[role])) {
          throw new Error('Immutable release tags changed since planning; retry with the current registry state');
        }
      }
    }
  } else if (mode === 'prepare') {
    await requireCompleteRelease(output);
    const tag = (await input('tag')).trim();
    const imageRepository = process.env.DOCKERHUB_USERNAME + '/patron';
    if (!process.env.DOCKERHUB_USERNAME || !repositoryPattern.test(imageRepository)) throw new Error('Invalid image repository');
    const pair=makePair({tag,sourceLock:await input('sources.lock'),
      overlayReport:JSON.parse(await input('overlays.json')),images:JSON.parse(await input('published-images.json')),
      updaterSource:await fs.readFile(new URL('./reconcile.mjs',import.meta.url),'utf8'),
      operatorDescriptor:registryDescriptor(imageRepository, 'operator', tag), requireOperator: true,
      migrationBundle: JSON.parse(await input('postgres-release.json')), migrationSource: await readMigrationSource(), requirePostgres: true});
    await writePreparedPair(output, pair);
    console.log('Completed pair manifest prepared: '+pair.pairTag);
  } else if (mode === 'reuse') {
    // Fast unchanged-source path. A missing/stale state is recovered from existing images by build.sh.
    try {
      const repository=process.env.SOURCE_REPOSITORY;
      if(!repositoryPattern.test(repository||''))throw new Error('Invalid repository');
      const response=await fetch('https://raw.githubusercontent.com/'+repository+'/automation-state/state/pair.json?check='+Date.now(),
        {cache:'no-store',signal:AbortSignal.timeout(30000)});
      if(!response.ok)throw new Error('State unavailable');
      const pair=await response.json(),tag=(await fs.readFile(path.join(output,'tag'),'utf8')).trim();
      const imageRepository=process.env.DOCKERHUB_USERNAME+'/patron';
      const descriptors=Object.fromEntries([...pairRoles,'operator'].map(role=>[role,registryDescriptor(imageRepository, role, tag)]));
      if(pairRoles.some(role=>pair.images?.[role]?.repository!==imageRepository)||!reusablePair({pair,tag,descriptors,
        sourceLock:await input('sources.lock'),updaterSource:await fs.readFile(new URL('./reconcile.mjs',import.meta.url),'utf8'),
        requireOperator:true,requirePostgres:true,migrationSource:await readMigrationSource()}))throw new Error('Stale state');
      assertCompletePair(pair,assertBuildProvenance({sourceLock:await input('sources.lock'),tag,recipeRevision:currentRecipeRevision()}));
      await writePreparedPair(output, pair);
      console.log('Reused verified completed pair state: '+tag);
    } catch { console.log('Recovering completed pair state from existing immutable images.');process.exitCode=1; }
  } else if (mode === 'publish' || mode === 'heartbeat') {
    const verified=await requireCompleteRelease(output,{requirePair:true});
    let pair;
    if(mode==='publish')pair=verified.pair;
    const result=await publishState({github:githubClient(process.env.GITHUB_TOKEN),
      repository:process.env.GITHUB_REPOSITORY || process.env.SOURCE_REPOSITORY,pair,verifiedPair:verified.pair,
      requireOperator:mode==='publish',requirePostgres:mode==='publish'});
    console.log(JSON.stringify(result));
  } else throw new Error('Usage: publish-state.mjs scan|guard|verify-staged|prepare|reuse|publish|heartbeat [OUTPUT_DIR]');
}

