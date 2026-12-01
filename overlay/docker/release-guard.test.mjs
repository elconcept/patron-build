import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { requireCompleteRelease, currentRecipeRevision } from './release-guard.mjs';

const sourceIds=['web-origin','web-auth','project-chat-errors','models-and-providers','business-catalog','mcp-http-auth','ocr-source','storage-endpoints','server-retrieval','audit-timestamps'];
const report=ids=>({schemaVersion:1,mode:'complete',overlays:ids.map(id=>({id,status:'applied',changedFiles:['fixture']}))});
async function fixture(t){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'patron-release-guard-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const recipeRevision=currentRecipeRevision(),upstreamRevision='b'.repeat(40);
  const sourceLock=`recipe ${recipeRevision}\npatron ${upstreamRevision}\n`;
  const tag='sha-'+createHash('sha256').update(sourceLock).digest('hex').slice(0,20);
  const write=(name,value)=>fs.writeFile(path.join(directory,name),typeof value==='string'?value:JSON.stringify(value));
  const source=report(sourceIds),runtime=report(['local-ocr-runtime']);
  const combined=report([...sourceIds,'local-ocr-runtime']);
  const pair={schemaVersion:1,pairTag:tag,recipeRevision,upstreamRevision,overlays:{mode:'complete',overlays:combined.overlays.map(({id,status})=>({id,status}))}};
  await Promise.all([write('sources.lock',sourceLock),write('tag',tag+'\n'),write('source-overlays.json',source),write('runtime-overlays.json',runtime),write('overlays.json',combined)]);
  return {directory,write,source,runtime,combined,pair,recipeRevision,tag};
}

test('complete fresh reports bind all eleven overlays to the exact checkout and source fingerprint',async t=>{
  const f=await fixture(t);const result=await requireCompleteRelease(f.directory,{requireSplitReports:true});
  assert.equal(result.recipeRevision,f.recipeRevision);assert.equal(result.tag,f.tag);
  assert.deepEqual(result.sourceOverlayIds,sourceIds);assert.deepEqual(result.runtimeOverlayIds,['local-ocr-runtime']);
  await assert.rejects(requireCompleteRelease(f.directory,{recipeRevision:'a'.repeat(40)}),/recipe/);
  await f.write('tag','sha-'+'e'.repeat(20));
  await assert.rejects(requireCompleteRelease(f.directory),/source lock/);
});

test('complete labels cannot hide skipped, absent, duplicate or unrecognized overlay results',async t=>{
  for(const mutate of [r=>{r.mode='partial';},r=>{r.mode='upstream-fallback';},r=>{r.overlays=r.overlays.filter(x=>x.id!=='mcp-http-auth');},r=>{r.overlays.pop();},r=>{r.overlays[0].status='skipped';},r=>{r.overlays.push(r.overlays[0]);},r=>{r.overlays[0].id='unreviewed';}]){
    const f=await fixture(t);mutate(f.combined);await f.write('overlays.json',f.combined);
    await assert.rejects(requireCompleteRelease(f.directory),/complete|overlay/i);
  }
});

test('split reports must both exist and agree with the report actually included in the images',async t=>{
  const f=await fixture(t);f.source.overlays[0].status='already-satisfied';await f.write('source-overlays.json',f.source);
  await assert.rejects(requireCompleteRelease(f.directory),/disagree/);
  await fs.rm(path.join(f.directory,'runtime-overlays.json'));
  await assert.rejects(requireCompleteRelease(f.directory),/schema/);
});

test('already-current requires the retained image report and cannot trust a stale pair or marker alone',async t=>{
  const f=await fixture(t);
  await Promise.all(['source-overlays.json','runtime-overlays.json'].map(name=>fs.rm(path.join(f.directory,name))));
  await f.write('already-current','');await f.write('pair.json',f.pair);
  await requireCompleteRelease(f.directory,{requirePair:true});
  await assert.rejects(requireCompleteRelease(f.directory,{requireSplitReports:true}),/schema/);
  f.pair.recipeRevision='a'.repeat(40);await f.write('pair.json',f.pair);
  await assert.rejects(requireCompleteRelease(f.directory,{requirePair:true}),/another recipe/);
  f.pair.recipeRevision=f.recipeRevision;await f.write('pair.json',f.pair);
  await fs.rm(path.join(f.directory,'overlays.json'));
  await assert.rejects(requireCompleteRelease(f.directory,{requirePair:true}),/overlays\.json/);
});

test('pair preparation cannot replace actual build evidence or an agreeing completed pair for heartbeat',async t=>{
  const f=await fixture(t);
  await assert.rejects(requireCompleteRelease(f.directory,{requirePair:true}),/completed pair/);
  await f.write('pair.json',f.pair);await requireCompleteRelease(f.directory,{requirePair:true});
  f.pair.overlays.overlays[0].status='already-satisfied';await f.write('pair.json',f.pair);
  await assert.rejects(requireCompleteRelease(f.directory,{requirePair:true}),/disagree/);
});

test('production state and heartbeat entry points fail before network access on an incomplete build',async t=>{
  const f=await fixture(t);f.combined.overlays.pop();await f.write('overlays.json',f.combined);await f.write('pair.json',f.pair);
  const marker=path.join(f.directory,'network-called');
  const preload=path.join(f.directory,'deny-network.mjs');
  await fs.writeFile(preload,`import fs from 'node:fs';globalThis.fetch=()=>{fs.writeFileSync(${JSON.stringify(marker)},'called');throw new Error('unexpected network call');};`);
  for(const mode of ['publish','heartbeat']){
    const child=spawnSync(process.execPath,['--import',preload,fileURLToPath(new URL('./publish-state.mjs',import.meta.url)),mode,f.directory],{encoding:'utf8',env:{...process.env,GITHUB_TOKEN:'fixture',SOURCE_REPOSITORY:'test-owner/recipe'}});
    assert.notEqual(child.status,0);assert.match(child.stderr,/overlay set is incomplete/);
    await assert.rejects(fs.access(marker));
  }
});
