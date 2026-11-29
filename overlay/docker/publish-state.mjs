#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const sha = /^[0-9a-f]{40}$/;
const digest = /^sha256:[0-9a-f]{64}$/;
const repositoryPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function makePair({ tag, sourceLock, overlayReport, images, updaterSource, publishedAt = new Date().toISOString() }) {
  if (!/^sha-[0-9a-f]{20}$/.test(tag)) throw new Error('Invalid pair tag');
  const sources = Object.fromEntries(sourceLock.trim().split(/\r?\n/).map(line => line.split(/\s+/)));
  if (!sha.test(sources.recipe || '') || !sha.test(sources.patron || '')) throw new Error('Invalid source revision');
  if (!Array.isArray(images) || images.length !== 2) throw new Error('A complete image pair is required');
  const pairImages = {};
  let repository;
  for (const role of ['backend', 'frontend']) {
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
  if (!['complete', 'partial', 'upstream-fallback'].includes(overlayReport?.mode)) throw new Error('Missing overlay compatibility report');
  const overlays = (overlayReport.overlays || []).map(item => {
    if (!/^[a-z][a-z0-9-]*$/.test(item.id) || !['applied', 'already-satisfied', 'skipped'].includes(item.status)) throw new Error('Invalid overlay compatibility result');
    return { id: item.id, status: item.status, ...(item.reason ? { reason: String(item.reason).replace(/[^a-z_]/g, '').slice(0,80) } : {}) };
  });
  return { schemaVersion: 1, pairTag: tag, recipeRevision: sources.recipe, upstreamRevision: sources.patron,
    publishedAt, images: pairImages, overlays: { mode: overlayReport.mode, overlays },
    updater: { path: 'overlay/docker/reconcile.mjs', sha256: crypto.createHash('sha256').update(updaterSource).digest('hex') } };
}

export function reusablePair({pair,tag,sourceLock,descriptors,updaterSource}) {
  const sources=Object.fromEntries(sourceLock.trim().split(/\r?\n/).map(line=>line.split(/\s+/)));
  if(pair?.schemaVersion!==1||pair.pairTag!==tag||pair.recipeRevision!==sources.recipe||pair.upstreamRevision!==sources.patron)return false;
  if(!['complete','partial','upstream-fallback'].includes(pair.overlays?.mode))return false;
  if(pair.updater?.path!=='overlay/docker/reconcile.mjs'||pair.updater.sha256!==crypto.createHash('sha256').update(updaterSource).digest('hex'))return false;
  return ['backend','frontend'].every(role=>pair.images?.[role]?.tag===role+'-'+tag&&
    digest.test(pair.images[role].digest||'')&&pair.images[role].digest===descriptors[role]?.Descriptor?.digest);
}

export async function publishState({ github, repository, pair, now = new Date().toISOString() }) {
  if (!repositoryPattern.test(repository)) throw new Error('Invalid recipe repository');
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, output = 'build-output'] = process.argv.slice(2);
  if (mode === 'prepare') {
    const input = async file => fs.readFile(path.join(output,file),'utf8');
    const pair=makePair({tag:(await input('tag')).trim(),sourceLock:await input('sources.lock'),
      overlayReport:JSON.parse(await input('overlays.json')),images:JSON.parse(await input('published-images.json')),
      updaterSource:await fs.readFile(new URL('./reconcile.mjs',import.meta.url),'utf8')});
    await fs.writeFile(path.join(output,'pair.json'),JSON.stringify(pair,null,2)+'\n');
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
      const descriptors=Object.fromEntries(['backend','frontend'].map(role=>[role,JSON.parse(execFileSync('docker',
        ['manifest','inspect','--verbose',imageRepository+':'+role+'-'+tag],{encoding:'utf8',stdio:['ignore','pipe','pipe']}))]));
      if(['backend','frontend'].some(role=>pair.images?.[role]?.repository!==imageRepository)||!reusablePair({pair,tag,descriptors,
        sourceLock:await fs.readFile(path.join(output,'sources.lock'),'utf8'),updaterSource:await fs.readFile(new URL('./reconcile.mjs',import.meta.url),'utf8')}))throw new Error('Stale state');
      await fs.writeFile(path.join(output,'pair.json'),JSON.stringify(pair,null,2)+'\n');
      console.log('Reused verified completed pair state: '+tag);
    } catch { console.log('Recovering completed pair state from existing immutable images.');process.exitCode=1; }
  } else if (mode === 'publish' || mode === 'heartbeat') {
    let pair;
    if(mode==='publish')pair=JSON.parse(await fs.readFile(path.join(output,'pair.json'),'utf8'));
    const result=await publishState({github:githubClient(process.env.GITHUB_TOKEN),
      repository:process.env.GITHUB_REPOSITORY || process.env.SOURCE_REPOSITORY,pair});
    console.log(JSON.stringify(result));
  } else throw new Error('Usage: publish-state.mjs prepare|reuse|publish|heartbeat [OUTPUT_DIR]');
}

