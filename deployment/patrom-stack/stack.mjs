#!/usr/bin/env node
// Standalone lifecycle entry point. Private inputs are consumed only by Compose.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';

const execute=promisify(execFile);
// Stable bootstrap-to-runner protocol. A recipe may change its implementation,
// while retaining this small entry contract for previously installed bootstraps.
export const RUNNER_PROTOCOL=1;
const LIFECYCLE_API=1;
const PROJECT='patrom-stack';
const RECIPE='elconcept/patron-build';
const REPOSITORY='concept5400/patron';
const BOOTSTRAP_FILES=['deployment/patrom-stack/operator-launcher.mjs','deployment/patrom-stack/stack.sh'];
const POSTGRES_MODULE='overlay/docker/postgres.mjs';
const WRITERS=['gateway','frontend','backend'];
const WRITER_FORMAT='{"Id":{{json .Id}},"Name":{{json .Name}},"Image":{{json .Image}},"State":{"Status":{{json .State.Status}},"Health":{{if .State.Health}}{"Status":{{json .State.Health.Status}}}{{else}}null{{end}}},"Config":{"Labels":{"com.docker.compose.project":{{json (index .Config.Labels "com.docker.compose.project")}},"com.docker.compose.service":{{json (index .Config.Labels "com.docker.compose.service")}}}}}';
const SERVICES=['backend','frontend','gateway','studio','api-gw','auth','rest','realtime','storage','imgproxy','meta','functions','db','supavisor','minio','adi','free-pool'];
// Native Auto routing owns key policy. The legacy writer is retained for an
// explicit operator rollback, never included in normal stack lifecycle actions.
const ACTIVE_SERVICES=SERVICES.filter(service=>service!=='free-pool');
const REQUIRED_MOUNTS={
  backend:['/app/data','/app/node_modules/@huggingface/transformers/.cache','/home/patron/.patron','/opt/patron-overlay','/run/patron-ocr-token'],
  gateway:['/etc/caddy/Caddyfile'],db:['/var/lib/postgresql/data','/etc/postgresql-custom'],
  functions:['/home/deno/functions','/root/.cache/deno'],storage:['/var/lib/storage'],imgproxy:['/var/lib/storage'],
  studio:['/app/snippets','/app/edge-functions'],supavisor:['/etc/pooler/pooler.exs'],
  minio:['/data'],adi:['/tmp','/opt/patron-overlay','/run/patron-ocr/skill','/run/patron-ocr/ocr-token'],
  'free-pool':['/tmp','/opt/patron-overlay'],
};
const digest=/^sha256:[0-9a-f]{64}$/;
const sha=value=>createHash('sha256').update(value).digest('hex');
export async function pullWithWud(reference,{env=process.env,requestImpl}={}){
  // Executed inside the existing WUD service. Neither credentials nor daemon
  // response bodies are returned to the caller or written to a file.
  if(!/^concept5400\/patron@sha256:[0-9a-f]{64}$/.test(reference||''))throw new Error('Private image reference is outside the configured scope');
  const username=env.WUD_REGISTRY_HUB_PUBLIC_LOGIN,password=env.WUD_REGISTRY_HUB_PUBLIC_PASSWORD;
  if(!username||!password)throw new Error('Existing WUD registry authentication is unavailable');
  const request=requestImpl||(await import('node:http')).request;
  const auth=Buffer.from(JSON.stringify({username,password,serveraddress:'https://index.docker.io/v1/'})).toString('base64');
  await new Promise((resolve,reject)=>{
    const fail=()=>reject(new Error('Authenticated image pull failed'));
    const req=request({socketPath:'/var/run/docker.sock',method:'POST',path:'/images/create?fromImage='+encodeURIComponent(reference)+'&platform=linux%2Famd64',headers:{'X-Registry-Auth':auth}},res=>{
      if(res.statusCode!==200){res.resume();fail();return;}
      let pending='',failed=false;
      const line=text=>{try{const item=JSON.parse(text);if(item.error||item.errorDetail)failed=true;}catch{failed=true;}};
      res.on('data',chunk=>{pending+=chunk.toString();if(pending.length>1024*1024){failed=true;res.destroy();fail();return;}let at;while((at=pending.indexOf('\n'))>=0){const item=pending.slice(0,at).trim();pending=pending.slice(at+1);if(item)line(item);}});
      res.once('error',fail);res.once('end',()=>{if(pending.trim())line(pending);failed?fail():resolve();});
    });
    req.setTimeout(180000,()=>{req.destroy();fail();});req.once('error',fail);req.end();
  });
  return {status:'pulled'};
}

function checkedRoot(root){
  if(typeof root!=='string'||!path.isAbsolute(root)||path.basename(root)!==PROJECT||path.normalize(root)!==root||/[\r\n\0]/.test(root))throw new Error('Root must be an absolute normalized path named patrom-stack');
  return root;
}
function contained(root,target){
  if(typeof target!=='string'||!path.isAbsolute(target)||path.normalize(target)!==target||!target.startsWith(root+path.sep))throw new Error('Persistent path is outside the project root');
  return target;
}
export function validatePair(manifest){
  if(manifest?.schemaVersion!==1||!/^sha-[0-9a-f]{20}$/.test(manifest.pairTag||''))throw new Error('Invalid completed pair manifest');
  if(!/^[0-9a-f]{40}$/.test(manifest.recipeRevision||'')||!/^[0-9a-f]{40}$/.test(manifest.upstreamRevision||''))throw new Error('Invalid completed pair revisions');
  for(const role of ['backend','frontend']){
    const image=manifest.images?.[role];
    if(image?.repository!==REPOSITORY)throw new Error('Pair image repository is outside the configured scope');
    if(image.tag!==role+'-'+manifest.pairTag||!digest.test(image.digest||''))throw new Error('Invalid or mismatched pair image');
  }
  if(!['complete','partial','upstream-fallback'].includes(manifest.overlays?.mode))throw new Error('Pair compatibility status is missing');
}
function validateImageLock(images){
  if(images?.schemaVersion!==1)throw new Error('Invalid infrastructure image lock');
  for(const service of SERVICES.filter(s=>!['backend','frontend'].includes(s))){
    const entry=images.services?.[service];
    if(!digest.test(entry?.configDigest||''))throw new Error('Infrastructure image config digest is missing');
    if(!/^[a-z0-9_./-]+@sha256:[0-9a-f]{64}$/.test(entry.image||''))throw new Error('Infrastructure image is not immutable or verified');
  }
}
export function renderProject({root,manifest,template,images}){
  checkedRoot(root);validatePair(manifest);validateImageLock(images);
  if(template?.['x-patron-lifecycle']?.apiVersion!==LIFECYCLE_API)throw new Error('Incompatible lifecycle template version');
  const project=JSON.parse(JSON.stringify(template).replaceAll('@@ROOT@@',root).replaceAll('@@RECIPE@@',manifest.recipeRevision));
  for(const role of ['backend','frontend'])project.services[role].image=REPOSITORY+'@'+manifest.images[role].digest;
  for(const service of SERVICES.filter(s=>!['backend','frontend'].includes(s))){
    const entry=images.services[service];
    project.services[service].image=entry.image;
  }
  validateProject(project,{root,manifest});return project;
}
export function validateProject(project,{root,manifest}){
  checkedRoot(root);validatePair(manifest);
  if(project?.name!==PROJECT||JSON.stringify(Object.keys(project.services||{}).sort())!==JSON.stringify([...SERVICES].sort()))throw new Error('The project must contain exactly the seventeen scoped services');
  if(JSON.stringify(project.services['free-pool'].profiles)!==JSON.stringify(['legacy-free-pool'])||project.services['free-pool'].restart!=='no')throw new Error('The legacy pool writer must require its explicit profile with automatic restart disabled');
  for(const name of ACTIVE_SERVICES)if(project.services[name].profiles!==undefined)throw new Error('Active services cannot be hidden behind a profile');
  if(Object.keys(project.volumes||{}).length||Object.keys(project.secrets||{}).length||Object.keys(project.configs||{}).length)throw new Error('All persistent inputs must use contained bind mounts or environment files');
  for(const [name,service]of Object.entries(project.services)){
    if(service.privileged||service.network_mode==='host'||service.pid==='host')throw new Error('Service privilege is outside the project scope');
    for(const volume of service.volumes||[]){
      if(volume.type!=='bind')throw new Error('Persistent named volumes must be migrated into the root');
      contained(root,volume.source);
      if(!path.isAbsolute(volume.target)||volume.bind?.create_host_path!==false)throw new Error('Bind mounts must have explicit targets and cannot create empty host paths');
    }
    for(const target of REQUIRED_MOUNTS[name]||[])if(!(service.volumes||[]).some(v=>v.target===target))throw new Error('Required persistent mount is missing for '+name);
    for(const file of service.env_file||[])contained(root,typeof file==='string'?file:file.path);
    for(const [key,value]of Object.entries(service.environment||{})){
      if(/PASSWORD|SECRET|TOKEN|(?:^|_)KEY(?:_|$)|CREDENTIAL/.test(key)&&!key.endsWith('_FILE')&&!String(value).includes('${'))throw new Error('Private environment values must remain in retained inputs');
    }
  }
  for(const role of ['backend','frontend'])if(project.services[role].image!==REPOSITORY+'@'+manifest.images[role].digest)throw new Error('Project image does not match its completed pair');
  const mcp=project.services.backend.volumes.find(v=>v.target==='/home/patron/.patron');
  if(mcp.read_only||mcp.source!==path.join(root,'patron/mcp-state'))throw new Error('The whole writable MCP home must be persisted');
  return true;
}
async function noSymlink(root,target){
  checkedRoot(root);if(target!==root)contained(root,target);
  const parts=path.relative(root,target).split(path.sep).filter(Boolean);let current=root;
  for(let i=0;i<=parts.length;i++){
    try{if((await fs.lstat(current)).isSymbolicLink())throw new Error('A symlink would escape or redirect the project root');}
    catch(error){if(error.code!=='ENOENT')throw error;}
    if(i<parts.length)current=path.join(current,parts[i]);
  }
}
function runtimeFiles(index){
  if(index?.schemaVersion!==1||!Array.isArray(index.modules))throw new Error('Invalid public overlay package index');
  const modules=index.modules.filter(m=>['ocr','free-pool'].includes(m.id));
  if(modules.length!==2)throw new Error('OCR and free-pool package modules are required');
  const files=[...new Set(modules.flatMap(m=>m.runtimeFiles||[]))];
  for(const file of files){
    if(typeof file!=='string'||! /^(overlay\/|scripts\/)/.test(file)||file.includes('..')||file.includes('\\')||file.includes('\0')||/(?:^|\/)(?:private|\.env)(?:\/|$)|azure_credentials\.py/.test(file))throw new Error('Private or unsafe package source path');
  }
  for(const required of ['overlay/ocr/start.py','overlay/ocr/service.py','overlay/ocr/requirements.txt','overlay/ocr/relay.cjs','scripts/refresh-gateway-free-pool.cjs'])if(!files.includes(required))throw new Error('Required public runtime module is missing');
  return files.sort();
}
function checkedPostgresModule(manifest){
  const module=manifest?.postgres?.module;
  if(module?.path!==POSTGRES_MODULE||!/^[0-9a-f]{64}$/.test(module.sha256||''))throw new Error('Completed release has no verified PostgreSQL module');
  return module;
}
function postgresModuleSource(manifest,files){
  const module=checkedPostgresModule(manifest),source=files?.[module.path];
  if(typeof source!=='string'||sha(source)!==module.sha256)throw new Error('PostgreSQL module checksum mismatch');
  return source;
}
function releaseRuntimeFiles(index,manifest){checkedPostgresModule(manifest);return [...runtimeFiles(index),POSTGRES_MODULE];}
export async function loadReleasePostgres({root,manifest,files}){
  const source=postgresModuleSource(manifest,files);
  const file=path.join(root,'overlay/releases',manifest.recipeRevision,POSTGRES_MODULE);
  await atomicWrite(root,file,source);
  const module=await import(pathToFileURL(file).href+'?sha256='+manifest.postgres.module.sha256);
  for(const name of ['validateReleaseSchema','createDockerSchemaExecutor','prepareReleaseSchema'])if(typeof module[name]!=='function')throw new Error('Completed PostgreSQL module has an incompatible interface');
  module.validateReleaseSchema(manifest);
  return module;
}
async function atomicWrite(root,file,contents,mode=0o644){
  await noSymlink(root,file);await fs.mkdir(path.dirname(file),{recursive:true,mode:0o755});
  const temporary=file+'.new-'+randomUUID();
  await noSymlink(root,temporary);await fs.writeFile(temporary,contents,{mode,flag:'wx'});
  try{await fs.rename(temporary,file);}catch(error){await fs.rm(temporary,{force:true});throw error;}
}
export async function validateInputs(project,{root,manifest}){
  validateProject(project,{root,manifest});
  const release=path.join(root,'overlay/releases',manifest.recipeRevision);
  const inputs=new Map([path.join(root,'.env'),path.join(root,'supabase/stack.env'),
    path.join(root,'patron/mcp-state/mcp-drift-baseline.json'),
    path.join(root,'overlay/private/ocr/skill/scripts/adi_convert.py'),
    path.join(root,'overlay/private/ocr/skill/scripts/azure_credentials.py'),
    path.join(root,'overlay/free-pool-state/patron-free-pool/manifest.json')].map(file=>[file,'file']));
  for(const service of Object.values(project.services)){
    for(const volume of service.volumes||[])if(volume.source!==release){
      const relative=path.relative(root,volume.source);
      const kind=/\.(sql|yaml|sh|exs)$/.test(relative)||['patron/Caddyfile','overlay/private/ocr/ocr-token'].includes(relative)?'file':'directory';
      inputs.set(volume.source,kind);
    }
    for(const file of service.env_file||[])inputs.set(typeof file==='string'?file:file.path,'file');
  }
  const markers={
    'patron/data/patron.db':'sqlite',
    'overlay/ocr-state/patron-adi/data/ledger.sqlite':'sqlite',
    'supabase/volumes/db/data/PG_VERSION':'postgres-version',
    'supabase/volumes/db/data/global/pg_control':'postgres-control',
    'minio/data/.minio.sys/format.json':'minio-format',
  };
  for(const relative of Object.keys(markers))inputs.set(path.join(root,relative),'file');
  for(const [file,kind]of inputs){
    await noSymlink(root,file);
    try{const s=await fs.stat(file);if(kind==='file'?!s.isFile()||s.size===0:!s.isDirectory())throw new Error('wrong type or empty');}
    catch{throw new Error('Missing, empty, or wrong-type retained input: '+path.relative(root,file));}
  }
  for(const [relative,kind]of Object.entries(markers)){
    const file=path.join(root,relative);
    if(kind==='sqlite'){
      const handle=await fs.open(file,'r');const prefix=Buffer.alloc(16);
      try{await handle.read(prefix,0,16,0);}finally{await handle.close();}
      if(!prefix.equals(Buffer.from('SQLite format 3\0')))throw new Error('Invalid durable SQLite signature: '+relative);
    }else if(kind==='postgres-version'){
      if(!/^\d+(?:\.\d+)?\s*$/.test(await fs.readFile(file,'utf8')))throw new Error('Invalid retained PostgreSQL version marker');
    }else if(kind==='postgres-control'){
      if((await fs.stat(file)).size<512)throw new Error('Invalid retained PostgreSQL control marker');
    }else{
      try{const value=JSON.parse(await fs.readFile(file,'utf8'));if(!value||!value.version||!value.format||!value.id)throw new Error('invalid');}
      catch{throw new Error('Invalid retained MinIO format marker');}
    }
  }
  return [...inputs.keys()];
}
async function writeBundle({root,manifest,template,images,packageIndex,files},lifecycle){
  const project=renderProject({root,manifest,template,images});
  postgresModuleSource(manifest,files);
  await noSymlink(root,root);
  const release=path.join(root,'overlay/releases',manifest.recipeRevision);const hashes={};
  for(const name of releaseRuntimeFiles(packageIndex,manifest)){
    if(typeof files?.[name]!=='string')throw new Error('Public runtime source is missing: '+name);
    hashes[name]=sha(files[name]);await atomicWrite(root,path.join(release,name),files[name]);
  }
  const lifecycleHashes={};
  for(const name of BOOTSTRAP_FILES){
    if(typeof files?.[name]!=='string')throw new Error('Completed recipe launcher source is missing');
    lifecycleHashes[name]=sha(files[name]);
    await atomicWrite(root,path.join(root,path.basename(name)),files[name],name.endsWith('.sh')?0o755:0o644);
  }
  const report={schemaVersion:1,project:PROJECT,pairTag:manifest.pairTag,manifest,
    applicationOverlayMode:manifest.overlays.mode,runtimePackage:{recipeRevision:manifest.recipeRevision,files:hashes},
    infrastructure:images.services,lifecycle,runnerProtocol:RUNNER_PROTOCOL,lifecycleApi:LIFECYCLE_API,lifecycleFiles:lifecycleHashes};
  await atomicWrite(root,path.join(root,'compose.yaml'),JSON.stringify(project,null,2)+'\n');
  await atomicWrite(root,path.join(root,'deployment-lock.json'),JSON.stringify(report,null,2)+'\n');
  const self=await fs.readFile(fileURLToPath(import.meta.url),'utf8');
  await atomicWrite(root,path.join(root,'stack.mjs'),self);
  return {pairTag:manifest.pairTag,composePath:path.join(root,'compose.yaml'),releasePath:release,overlayMode:manifest.overlays.mode};
}
export async function materialize(bundle){
  const {root}=bundle;checkedRoot(root);const release=await acquireLifecycle(root);
  try{
    // Review rendering cannot be a second deployment writer. It is only valid
    // in a separate review root, even when the operator supplies local sources.
    for(const relative of ['deployment-daemon.json','.env','patron','supabase','minio','overlay/private']){
      let exists=false;try{await fs.lstat(path.join(root,relative));exists=true;}catch(error){if(error.code!=='ENOENT')throw error;}
      if(exists)throw new Error('Review rendering is forbidden in an enrolled or privately configured operational root');
    }
    try{const previous=JSON.parse(await fs.readFile(path.join(root,'deployment-lock.json'),'utf8'));if(previous.lifecycle!=='review-only')throw new Error('Review rendering cannot overwrite an operational project');}
    catch(error){if(error.code!=='ENOENT')throw error;}
    return await writeBundle(bundle,'review-only');
  }finally{await release();}
}
async function readPublic(url,fetchImpl=fetch){
  const response=await fetchImpl(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw new Error('A completed release artifact is unavailable');
  const text=await response.text();if(text.length>4*1024*1024)throw new Error('Release artifact is unexpectedly large');return text;
}
export async function resolveRemoteBundle({fetchImpl=fetch,manifest}={}){
  const origin='https://raw.githubusercontent.com/'+RECIPE+'/';
  manifest??=JSON.parse(await readPublic(origin+'automation-state/state/pair.json?check='+Math.floor(Date.now()/60000),fetchImpl));validatePair(manifest);
  const base=origin+manifest.recipeRevision+'/';
  const [template,images,packageIndex]=await Promise.all(['deployment/patrom-stack/compose.template.json','deployment/patrom-stack/images.lock.json','overlay/package.json'].map(async file=>JSON.parse(await readPublic(base+file,fetchImpl))));
  const files=Object.fromEntries(await Promise.all([...releaseRuntimeFiles(packageIndex,manifest),...BOOTSTRAP_FILES].map(async file=>[file,await readPublic(base+file,fetchImpl)])));
  postgresModuleSource(manifest,files);
  return {manifest,template,images,packageIndex,files};
}
export async function dockerCommand(args,{executeImpl=execute,environment=process.env}={}){
  // Compose gives inherited environment precedence over --env-file. Retain
  // only executable discovery and the ordinary client's existing login path.
  const env=Object.fromEntries(['PATH','HOME'].filter(key=>typeof environment[key]==='string').map(key=>[key,environment[key]]));
  try{return(await executeImpl('docker',['--host','unix:///var/run/docker.sock',...args],{env,maxBuffer:8*1024*1024,timeout:15*60*1000})).stdout;}
  catch{throw new Error('Docker operation failed ('+args.slice(0,2).join(' ')+'); inspect the local service status without publishing private configuration');}
}
async function acquireLifecycle(root){
  // The installed WUD controller binds this exact directory and uses the same
  // file. This process holds the open descriptor; exit or a crash releases it.
  // PID metadata and stale lock-file contents never decide ownership.
  const directory=path.join(root,'overlay/update-state');await noSymlink(root,directory);
  await fs.mkdir(directory,{recursive:true,mode:0o700});
  const file=path.join(directory,'running.lock');await noSymlink(root,file);
  const {spawn}=await import('node:child_process');
  const descriptor=await fs.open(file,'a',0o600);
  const code=await new Promise((resolve,reject)=>{const child=spawn('flock',['-n','3'],{stdio:['ignore','ignore','ignore',descriptor.fd]});child.once('error',reject);child.once('exit',resolve);}).catch(async error=>{await descriptor.close();throw error;});
  if(code!==0){await descriptor.close();throw new Error('Another project lifecycle operation is already running');}
  return()=>descriptor.close();
}
async function checkJournal(root){
  const file=path.join(root,'overlay/update-state/state.json');await noSymlink(root,file);
  let state;try{state=JSON.parse(await fs.readFile(file,'utf8'));}catch(error){if(error.code==='ENOENT')return;throw new Error('Invalid WUD recovery journal; reconcile it before whole-project recreation');}
  if(state?.schemaVersion!==1||!['complete','recovered','rolled-back'].includes(state.phase))throw new Error('Interrupted WUD recovery journal must be reconciled before whole-project recreation');
  if('schemaForwardOnly' in state&&typeof state.schemaForwardOnly!=='boolean')throw new Error('Invalid WUD schema recovery marker');
  return state;
}
async function inspectWriters(runDocker,ids){
  if(ids.some(id=>!/^[0-9a-f]{64}$/.test(id))||new Set(ids).size!==ids.length)throw new Error('Invalid scoped writer IDs');
  if(!ids.length)return [];
  const rows=(await runDocker(['container','inspect','--format',WRITER_FORMAT,...ids])).trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const services=new Set();
  if(rows.length!==ids.length)throw new Error('Incomplete scoped writer inspection');
  for(const row of rows){
    const labels=row.Config?.Labels||{},service=labels['com.docker.compose.service'];
    if(!ids.includes(row.Id)||labels['com.docker.compose.project']!==PROJECT||!WRITERS.includes(service)||services.has(service)||row.Name!=='/patron-'+service||!digest.test(row.Image||''))throw new Error('Writer scope or image identity mismatch');
    services.add(service);
  }
  return rows;
}
async function restoreWriters(runDocker,original){
  const ids=original.map(row=>row.Id);
  const inspect=async()=>{
    const rows=await inspectWriters(runDocker,ids);
    for(const row of rows){const prior=original.find(item=>item.Id===row.Id);if(row.Name!==prior.Name||row.Image!==prior.Image||!['running','exited'].includes(row.State?.Status))throw new Error('Original writer identity changed');}
    return rows;
  };
  let rows=await inspect();
  const stopped=rows.filter(row=>row.State.Status!=='running').map(row=>row.Id);
  if(stopped.length)await runDocker(['start',...stopped]);
  const deadline=Date.now()+180000;
  do{
    rows=await inspect();
    if(rows.every(row=>row.State.Status==='running'&&(!original.find(prior=>prior.Id===row.Id).State.Health||row.State.Health?.Status==='healthy')))return;
    await new Promise(resolve=>setTimeout(resolve,1000));
  }while(Date.now()<deadline);
  throw new Error('Original writer availability was not restored');
}
async function checkDaemon(root,runDocker){
  const file=path.join(root,'deployment-daemon.json');await noSymlink(root,file);
  let enrolled;try{enrolled=JSON.parse(await fs.readFile(file,'utf8'));}catch{throw new Error('Local Docker daemon enrollment is missing or invalid');}
  if(enrolled?.schemaVersion!==1||enrolled.root!==root||!enrolled.engineId||!enrolled.name||!enrolled.dockerRootDir)throw new Error('Invalid local Docker daemon enrollment');
  const actual=JSON.parse(await runDocker(['info','--format','{{json .}}']));
  if(actual.ID!==enrolled.engineId||actual.Name!==enrolled.name||actual.DockerRootDir!==enrolled.dockerRootDir||actual.OSType!=='linux'||!['x86_64','amd64'].includes(actual.Architecture))throw new Error('Local Docker daemon does not match the enrolled engine');
}
function checkImageVolumes(image,service,name){
  const targets=new Set((service.volumes||[]).map(v=>v.target));
  for(const value of service.tmpfs||[])targets.add(typeof value==='string'?value.split(':')[0]:value.target);
  for(const target of Object.keys(image.Config?.Volumes||{}))if(!targets.has(target))throw new Error('Image would create an unscoped anonymous volume: '+name);
}
export async function runLifecycle({action,root,resolveBundle=resolveRemoteBundle,runDocker=dockerCommand,checkInputs=true,registryAuth='wud',lockHeld=false,loadPostgres=loadReleasePostgres}){
  if(!['up','recreate','restart'].includes(action))throw new Error('Unsupported project lifecycle action');
  if(!['wud','docker'].includes(registryAuth))throw new Error('Registry authentication must use existing WUD or the Docker client');
  checkedRoot(root);
  const release=lockHeld?undefined:await acquireLifecycle(root);
  const compose=['compose','--project-name',PROJECT,'--project-directory',root,'--env-file',path.join(root,'supabase/stack.env'),'--env-file',path.join(root,'.env'),'-f',path.join(root,'compose.yaml')];
  const quiesce=()=>runDocker([...compose,'stop','--timeout','30',...WRITERS]);
  let schemaGate,originalWriters,applicationStartAttempted=false,inheritedForwardOnly=false;
  try{
    const journal=await checkJournal(root);
    inheritedForwardOnly=journal?.schemaForwardOnly===true&&journal.phase!=='complete';
    // Never use a saved pair as a fallback. WUD may have advanced the running
    // pair since compose.yaml was written.
    const bundle=await resolveBundle();const {manifest,images}=bundle;
    const project=renderProject({root,...bundle});
    await checkDaemon(root,runDocker);
    if(checkInputs)await validateInputs(project,{root,manifest});
    const postgres=await loadPostgres({root,...bundle});
    postgres.validateReleaseSchema(manifest);
    const references=new Map(Object.entries(images.services).filter(([service])=>ACTIVE_SERVICES.includes(service)).map(([service,x])=>[service,x.image]));
    for(const role of ['backend','frontend'])references.set(role,REPOSITORY+'@'+manifest.images[role].digest);
    const inspected={};
    for(const [service,reference]of references){
      if(registryAuth==='wud'&&reference.startsWith(REPOSITORY+'@')){
        const script='('+pullWithWud.toString()+')(process.argv[1]).then(()=>console.log(JSON.stringify({status:"pulled"}))).catch(()=>{console.error("Authenticated image pull failed");process.exitCode=1;});';
        await runDocker(['exec','wud','node','--input-type=module','-e',script,'--',reference]);
      }else await runDocker(['pull','--platform','linux/amd64',reference]);
      const imageFormat='[{"Id":{{json .Id}},"RepoDigests":{{json .RepoDigests}},"Config":{"Labels":{{json .Config.Labels}},"Volumes":{{json .Config.Volumes}}}}]';
      const image=JSON.parse(await runDocker(['image','inspect','--format',imageFormat,reference]))[0];
      if(!image?.Id)throw new Error('Pulled image inspection failed');
      checkImageVolumes(image,project.services[service],service);
      if(images.services[service]&&image.Id!==images.services[service].configDigest)throw new Error('Infrastructure image config digest mismatch: '+service);
      if(['backend','frontend'].includes(service)){
        const labels=image.Config?.Labels||{};
        if(!image.RepoDigests?.includes(reference)||labels['org.opencontainers.image.version']!==manifest.pairTag||labels['org.opencontainers.image.revision']!==manifest.upstreamRevision||labels['io.patron.image.role']!==service)throw new Error('Pulled application pair provenance mismatch');
        if(service==='backend'&&labels['io.patron.postgres.sha256']!==manifest.postgres?.sha256)throw new Error('Backend PostgreSQL release checksum mismatch');
      }
      inspected[service]=image;
    }
    const result=await writeBundle({root,...bundle},'manifest-resolved-external-compose');
    // config --quiet checks interpolation and schema without dumping secrets.
    await runDocker([...compose,'config','--quiet']);
    const up=['up','-d','--pull','never','--wait','--wait-timeout','600'];
    // Keep one verified DB instance from planning through final acceptance.
    // Forced recreation replaces it first, then only the other fifteen active services.
    await runDocker([...compose,...up,...(action==='up'?[]:['--force-recreate']),'db']);
    const executor=await postgres.createDockerSchemaExecutor({project:PROJECT});
    schemaGate=await postgres.prepareReleaseSchema({manifest,execute:executor.execute,project:PROJECT,directory:path.join(root,'overlay/update-state')});
    const migration=await schemaGate.migrate({quiesce:async()=>{
      const ids=(await runDocker([...compose,'ps','--all','--quiet',...WRITERS])).trim().split(/\s+/).filter(Boolean);
      originalWriters=(await inspectWriters(runDocker,ids)).filter(row=>row.State.Status==='running');
      await quiesce();
    }});
    applicationStartAttempted=true;
    // Explicitly scope even `up`: an inherited COMPOSE_PROFILES must not revive
    // the retired key-policy writer, and a stopped legacy container may remain.
    await runDocker([...compose,...up,...(action==='up'?[]:['--no-deps','--force-recreate']),...ACTIVE_SERVICES.filter(service=>service!=='db')]);
    const ids=(await runDocker([...compose,'ps','--all','--quiet',...ACTIVE_SERVICES])).trim().split(/\s+/).filter(Boolean);
    if(new Set(ids).size!==ACTIVE_SERVICES.length)throw new Error('Actual active service count does not match the scoped manifest');
    const containerFormat='{"Id":{{json .Id}},"Name":{{json .Name}},"Image":{{json .Image}},"State":{{json .State}},"Mounts":{{json .Mounts}},"Config":{"Labels":{{json .Config.Labels}}}}';
    const containers=(await runDocker(['container','inspect','--format',containerFormat,...ids])).trim().split(/\r?\n/).map(line=>JSON.parse(line));
    const found=new Set();
    for(const c of containers){
      const labels=c.Config?.Labels||{},service=labels['com.docker.compose.service'];
      if(labels['com.docker.compose.project']!==PROJECT||!ACTIVE_SERVICES.includes(service)||found.has(service))throw new Error('Actual container is outside the unique active service scope');
      found.add(service);
      if(c.Image!==inspected[service].Id||c.State?.Status!=='running'||c.State?.Health?.Status==='unhealthy')throw new Error('Actual service image or health mismatch: '+service);
      const expected=new Map((project.services[service].volumes||[]).map(v=>[v.target,v]));
      const ephemeral=new Set((project.services[service].tmpfs||[]).map(v=>typeof v==='string'?v.split(':')[0]:v.target));
      for(const mount of c.Mounts||[]){
        if(mount.Type==='tmpfs'&&ephemeral.has(mount.Destination))continue;
        const definition=expected.get(mount.Destination);
        if(mount.Type!=='bind'||!definition||mount.Source!==definition.source)throw new Error('Actual service has an undeclared or anonymous mount: '+service);
        if(typeof mount.RW==='boolean'&&mount.RW===Boolean(definition.read_only))throw new Error('Actual bind access differs from the manifest: '+service);
        expected.delete(mount.Destination);
      }
      if(expected.size)throw new Error('Actual service is missing a retained bind: '+service);
    }
    if(found.size!==ACTIVE_SERVICES.length)throw new Error('Actual active service inspection is incomplete');
    for(const role of ['backend','frontend']){
      const c=containers.find(c=>c.Name==='/patron-'+role);
      if(c?.Image!==inspected[role].Id||c.State?.Status!=='running'||c.State?.Health?.Status!=='healthy')throw new Error('Running pair failed final health or image verification');
    }
    await schemaGate.accepted();
    return {...result,status:'healthy',project:PROJECT,postgres:{applied:migration.applied,pending:0}};
  }catch(error){
    if(schemaGate?.forwardOnly||inheritedForwardOnly){
      try{await quiesce();}catch{throw new Error('PostgreSQL forward recovery is required; writer shutdown could not be confirmed');}
      throw new Error('PostgreSQL forward recovery is required; prior and replacement writers remain stopped', {cause:error});
    }
    if(!applicationStartAttempted&&originalWriters?.length){
      try{await restoreWriters(runDocker,originalWriters);}catch{throw new Error('PostgreSQL migration did not commit; original writer restoration failed');}
      throw new Error('PostgreSQL migration failed before commit; original writers restored', {cause:error});
    }
    throw error;
  }finally{if(release)await release();}
}
export async function bootstrapLifecycle({action,root,registryAuth='wud',fetchImpl=fetch,expectedRecipe=process.env.PATRON_OPERATOR_RECIPE,expectedPairTag=process.env.PATRON_OPERATOR_PAIR_TAG,expectedOperatorDigest=process.env.PATRON_OPERATOR_DIGEST}){
  checkedRoot(root);const release=await acquireLifecycle(root);
  try{
    await checkJournal(root);
    const origin='https://raw.githubusercontent.com/'+RECIPE+'/';
    const manifest=JSON.parse(await readPublic(origin+'automation-state/state/pair.json?check='+Math.floor(Date.now()/60000),fetchImpl));validatePair(manifest);
    if(expectedRecipe&&expectedRecipe!==manifest.recipeRevision||expectedPairTag&&expectedPairTag!==manifest.pairTag||expectedOperatorDigest&&expectedOperatorDigest!==manifest.operator?.digest){const error=new Error('Completed release changed before operator startup');error.exitCode=75;throw error;}
    const source=await readPublic(origin+manifest.recipeRevision+'/deployment/patrom-stack/stack.mjs',fetchImpl);
    const runner=path.join(root,'overlay/runners',manifest.recipeRevision,'stack.mjs');
    await atomicWrite(root,runner,source);
    const current=await import(pathToFileURL(runner).href+'?sha256='+sha(source));
    if(current.RUNNER_PROTOCOL!==RUNNER_PROTOCOL||typeof current.runLifecycle!=='function'||typeof current.resolveRemoteBundle!=='function')throw new Error('Completed recipe runner has an incompatible bootstrap protocol');
    return await current.runLifecycle({action,root,registryAuth,lockHeld:true,resolveBundle:()=>current.resolveRemoteBundle({manifest,fetchImpl})});
  }finally{await release();}
}
async function main(args){
  const action=args.shift();const options={};
  while(args.length){const key=args.shift();if(!['--root','--pair-file','--recipe-dir','--registry-auth'].includes(key)||!args.length)throw new Error('Use stack.mjs render|validate|up|recreate|restart --root /absolute/patrom-stack');options[key.slice(2)]=args.shift();}
  const root=checkedRoot(options.root);
  if(action==='validate'){
    const project=JSON.parse(await fs.readFile(path.join(root,'compose.yaml'),'utf8'));
    const lock=JSON.parse(await fs.readFile(path.join(root,'deployment-lock.json'),'utf8'));
    await validateInputs(project,{root,manifest:lock.manifest});return {status:'inputs-present',project:PROJECT,pairTag:lock.pairTag};
  }
  if(action==='render'){
    let bundle;
    if(options['pair-file']||options['recipe-dir']){
      if(!options['pair-file']||!options['recipe-dir'])throw new Error('Review rendering requires both --pair-file and --recipe-dir');
      const repo=path.resolve(options['recipe-dir']);
      const read=async file=>JSON.parse(await fs.readFile(path.join(repo,file),'utf8'));
      const packageIndex=await read('overlay/package.json');
      const manifest=JSON.parse(await fs.readFile(options['pair-file'],'utf8'));
      bundle={manifest,template:await read('deployment/patrom-stack/compose.template.json'),images:await read('deployment/patrom-stack/images.lock.json'),packageIndex,
        files:Object.fromEntries(await Promise.all([...releaseRuntimeFiles(packageIndex,manifest),...BOOTSTRAP_FILES].map(async file=>[file,await fs.readFile(path.join(repo,file),'utf8')])))};
    }else bundle=await resolveRemoteBundle();
    return {...await materialize({root,...bundle}),status:'rendered-for-review'};
  }
  if(options['pair-file']||options['recipe-dir'])throw new Error('Operational lifecycle requires the current remote completed pair');
  return bootstrapLifecycle({action,root,registryAuth:options['registry-auth']||'wud'});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.env.PATRON_OPERATOR_DEADLINE_MS){
    const deadline=Number(process.env.PATRON_OPERATOR_DEADLINE_MS);
    if(!Number.isFinite(deadline)||deadline<1000||deadline>1800000)throw new Error('Invalid operator deadline');
    setTimeout(()=>process.exit(124),deadline).unref();
  }
  main(process.argv.slice(2)).then(result=>console.log(JSON.stringify(result))).catch(error=>{console.error(error.message);process.exitCode=Number.isInteger(error.exitCode)?error.exitCode:1;});
}
