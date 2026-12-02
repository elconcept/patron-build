#!/usr/bin/env node
// Publication requires the complete overlay contract from this exact recipe.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sourceOverlays, runtimeOverlays } from './overlays.mjs';

const recipeRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
export const sourceOverlayIds=Object.freeze(sourceOverlays.map(item=>item.id));
export const runtimeOverlayIds=Object.freeze(runtimeOverlays.map(item=>item.id));
const required=[...sourceOverlayIds,...runtimeOverlayIds];
const sha256=value=>createHash('sha256').update(value).digest('hex');
export const currentRecipeRevision=()=>execFileSync('git',['rev-parse','HEAD'],{cwd:recipeRoot,encoding:'utf8'}).trim();
const projection=report=>report.overlays.map(({id,status,reason})=>({id,status,...(reason?{reason}:{})})).sort((a,b)=>a.id.localeCompare(b.id));

export function assertCompleteOverlays(report,{ids=required,requireSchema=true}={}){
  if(requireSchema)assert.equal(report?.schemaVersion,1,'Missing overlay report schema');
  assert.equal(report?.mode,'complete','All required overlays must be complete before publication');
  assert.ok(Array.isArray(report.overlays),'Missing overlay results');
  assert.deepEqual(report.overlays.map(item=>item.id).sort(),[...ids].sort(),'Required overlay set is incomplete or duplicated');
  for(const item of report.overlays)
    assert.ok(['applied','already-satisfied'].includes(item.status),'Required overlay did not pass: '+item.id);
  return projection(report);
}

export function assertBuildProvenance({sourceLock,tag,recipeRevision}){
  const entries=sourceLock.trim().split(/\r?\n/).map(line=>line.split(/\s+/));
  assert.ok(entries.every(entry=>entry.length===2),'Invalid build source lock');
  assert.equal(new Set(entries.map(([name])=>name)).size,entries.length,'Duplicate build source');
  const sources=Object.fromEntries(entries);
  assert.match(recipeRevision,/^[0-9a-f]{40}$/,'Invalid checkout recipe revision');
  assert.equal(sources.recipe,recipeRevision,'Build recipe does not match the current checkout');
  assert.match(sources.patron||'',/^[0-9a-f]{40}$/,'Invalid upstream source revision');
  assert.equal(tag,'sha-'+sha256(sourceLock).slice(0,20),'Pair tag does not match the source lock');
  return {recipeRevision,upstreamRevision:sources.patron,tag};
}

export function assertCompletePair(pair,provenance){
  assert.equal(pair?.schemaVersion,1,'Missing completed pair evidence');
  assert.equal(pair.recipeRevision,provenance.recipeRevision,'Completed pair uses another recipe');
  assert.equal(pair.upstreamRevision,provenance.upstreamRevision,'Completed pair uses another upstream');
  assert.equal(pair.pairTag,provenance.tag,'Completed pair uses another source lock');
  return assertCompleteOverlays(pair.overlays,{requireSchema:false});
}

async function optionalJson(file){
  try{return JSON.parse(await fs.readFile(file,'utf8'));}
  catch(error){if(error.code==='ENOENT')return undefined;throw error;}
}

export async function requireCompleteRelease(output,{recipeRevision=currentRecipeRevision(),requirePair=false,requireSplitReports=false}={}){
  const read=name=>fs.readFile(path.join(output,name),'utf8');
  const provenance=assertBuildProvenance({sourceLock:await read('sources.lock'),tag:(await read('tag')).trim(),recipeRevision});
  const pair=await optionalJson(path.join(output,'pair.json'));
  const pairReport=pair===undefined?undefined:assertCompletePair(pair,provenance);
  if(requirePair)assert.ok(pair,'A completed pair is required before state or heartbeat publication');
  // Retained releases read this actual report from both immutable images and
  // compare the bytes in build.sh. A pair.json/marker alone is never sufficient.
  const report=JSON.parse(await read('overlays.json'));
  const combined=assertCompleteOverlays(report);
  if(pairReport)assert.deepEqual(combined,pairReport,'Completed pair and actual overlay report disagree');
  const source=await optionalJson(path.join(output,'source-overlays.json'));
  const runtime=await optionalJson(path.join(output,'runtime-overlays.json'));
  if(requireSplitReports||source!==undefined||runtime!==undefined){
    const sourceResults=assertCompleteOverlays(source,{ids:sourceOverlayIds});
    const runtimeResults=assertCompleteOverlays(runtime,{ids:runtimeOverlayIds});
    assert.deepEqual([...sourceResults,...runtimeResults].sort((a,b)=>a.id.localeCompare(b.id)),combined,'Source/runtime reports disagree with the actual combined report');
  }
  return {...provenance,pair,sourceOverlayIds,runtimeOverlayIds};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [output='build-output',flag]=process.argv.slice(2);
  if(flag!==undefined&&flag!=='--require-pair')throw new Error('Use release-guard.mjs OUTPUT [--require-pair]');
  const result=await requireCompleteRelease(output,{requirePair:flag==='--require-pair'});
  console.log('Complete release verified: '+result.tag+' ('+result.recipeRevision+')');
}
