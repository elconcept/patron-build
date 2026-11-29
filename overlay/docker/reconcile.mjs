// Downloaded from the manifest's exact recipe revision and imported in memory by WUD.
// No credentials or runtime environment values are included in its result/state.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';

const roles = ['backend', 'frontend'];
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export class DockerClient {
  constructor({ socketPath = '/var/run/docker.sock', connection, registryAuth } = {}) {
    this.connection = connection || { socketPath };
    this.registryAuth = registryAuth;
  }
  request(method, route, { body, query, headers = {}, timeoutMs = 30000, lines = false } = {}) {
    const suffix = query ? '?' + new URLSearchParams(Object.entries(query).map(([k,v])=>[k,String(v)])) : '';
    return new Promise((resolve, reject) => {
      const raw = body === undefined ? undefined : JSON.stringify(body);
      const req = http.request({ ...this.connection, path:route+suffix, method,
        headers:{...headers,...(raw ? {'content-type':'application/json','content-length':Buffer.byteLength(raw)} : {})} }, res => {
        const chunks=[];let length=0;
        res.on('data', chunk => {length+=chunk.length;if(length>32*1024*1024)req.destroy(new Error('Docker response too large'));else chunks.push(chunk);});
        res.on('error',reject);
        res.on('end',()=>{
          const text=Buffer.concat(chunks).toString('utf8');
          if(res.statusCode>=400){const error=new Error('Docker API HTTP '+res.statusCode);error.status=res.statusCode;return reject(error);}
          try{
            if(lines)return resolve(text.trim()?text.trim().split(/\r?\n/).map(line=>JSON.parse(line)):[]);
            resolve(text.trim()?JSON.parse(text):null);
          }catch{reject(new Error('Invalid Docker API response'));}
        });
      });
      req.setTimeout(timeoutMs,()=>req.destroy(new Error('Docker request timeout')));
      req.on('error',reject);
      req.end(raw);
    });
  }
  inspectContainer(id){return this.request('GET','/containers/'+encodeURIComponent(id)+'/json');}
  inspectImage(id){return this.request('GET','/images/'+encodeURIComponent(id)+'/json');}
  async pull(ref){
    const headers=this.registryAuth?{'X-Registry-Auth':Buffer.from(JSON.stringify(this.registryAuth)).toString('base64')}:{};
    const progress=await this.request('POST','/images/create',{query:{fromImage:ref},headers,lines:true,timeoutMs:600000});
    if(progress.some(item=>item.error||item.errorDetail))throw new Error('Image pull failed');
  }
}

export function validateManifest(manifest,config){
  if(manifest?.schemaVersion!==1||!/^sha-[0-9a-f]{20}$/.test(manifest.pairTag||''))throw new Error('Invalid pair manifest');
  if(!/^[0-9a-f]{40}$/.test(manifest.recipeRevision||'')||!/^[0-9a-f]{40}$/.test(manifest.upstreamRevision||''))throw new Error('Invalid pair revision');
  if(!/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/.test(config.repository||''))throw new Error('Invalid configured repository');
  if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(config.project||''))throw new Error('Invalid configured project');
  for(const role of roles){
    const image=manifest.images?.[role];
    if(image?.repository!==config.repository)throw new Error('Manifest repository is outside configured scope');
    if(image.tag!==role+'-'+manifest.pairTag||!/^sha256:[0-9a-f]{64}$/.test(image.digest||''))throw new Error('Invalid pair image');
    if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(config.containers?.[role]||''))throw new Error('Invalid configured container');
  }
  if(!['complete','partial','upstream-fallback'].includes(manifest.overlays?.mode))throw new Error('Missing compatibility status');
}

function imageMatches(image,role,manifest){
  const expected=manifest.images[role];
  const labels=image.Config?.Labels||{};
  return image.RepoDigests?.includes(expected.repository+'@'+expected.digest)
    && labels['org.opencontainers.image.version']===manifest.pairTag
    && labels['org.opencontainers.image.revision']===manifest.upstreamRevision
    && labels['io.patron.image.role']===role
    && (role!=='backend'||!manifest.postgres||labels['io.patron.postgres.sha256']===manifest.postgres.sha256);
}

export async function loadSchemaModule({manifest,recipeRepository,fetchImpl=fetch}){
  const artifact=manifest.postgres?.module;
  if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(recipeRepository||'')||! /^[0-9a-f]{40}$/.test(manifest.recipeRevision||'')||
    artifact?.path!=='overlay/docker/postgres.mjs'||! /^[0-9a-f]{64}$/.test(artifact.sha256||''))throw new Error('Missing PostgreSQL release module provenance');
  const response=await fetchImpl('https://raw.githubusercontent.com/'+recipeRepository+'/'+manifest.recipeRevision+'/'+artifact.path,
    {redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw new Error('PostgreSQL release module unavailable');
  const bytes=Buffer.from(await response.arrayBuffer());
  if(bytes.length>256*1024||createHash('sha256').update(bytes).digest('hex')!==artifact.sha256)throw new Error('PostgreSQL release module checksum mismatch');
  return import('data:text/javascript;base64,'+bytes.toString('base64'));
}

function healthy(container){return container.State?.Status==='running'&&container.State?.Health?.Status==='healthy';}

function environmentOverrides(container,image){
  const defaults=new Map((image.Config?.Env||[]).map(line=>{const at=line.indexOf('=');return [line.slice(0,at),line.slice(at+1)];}));
  return (container.Config.Env||[]).filter(line=>{
    const at=line.indexOf('='),name=line.slice(0,at),value=line.slice(at+1);
    return /^(PORT|NODE_ENV|HOSTNAME)$/.test(name)||name.startsWith('PATRON_')||!defaults.has(name)||defaults.get(name)!==value;
  });
}

export function replacementConfig(container,oldImage,newImage,role,repository){
  const config={};
  // Preserve actual deployment overrides while inheriting new upstream image defaults.
  for(const key of ['Entrypoint','Cmd','User','WorkingDir','StopSignal','Domainname','ExposedPorts','Volumes']){
    if(container.Config[key]!==undefined&&!same(container.Config[key],oldImage.Config?.[key]))config[key]=container.Config[key];
  }
  const hostname=container.Config.Hostname;
  if(hostname&&hostname!==container.Id&&hostname!==container.Id.slice(0,12))config.Hostname=hostname;
  config.Image=repository+':'+role+'-latest';
  config.Env=environmentOverrides(container,oldImage);
  const customLabels=Object.fromEntries(Object.entries(container.Config.Labels||{}).filter(([key,value])=>value!==oldImage.Config?.Labels?.[key]));
  config.Labels={...(newImage.Config?.Labels||{}),...customLabels};
  if('com.docker.compose.image' in config.Labels)config.Labels['com.docker.compose.image']=newImage.Id;
  if(!same(container.Config.Healthcheck,oldImage.Config?.Healthcheck)||!newImage.Config?.Healthcheck)config.Healthcheck=container.Config.Healthcheck;
  config.HostConfig=structuredClone(container.HostConfig);
  const endpoints={};
  for(const [network,original] of Object.entries(container.NetworkSettings?.Networks||{})){
    endpoints[network]={};
    for(const key of ['IPAMConfig','Links','DriverOpts'])if(original[key])endpoints[network][key]=original[key];
    if(original.Aliases)endpoints[network].Aliases=original.Aliases.filter(alias=>alias!==container.Id&&alias!==container.Id.slice(0,12));
  }
  config.NetworkingConfig={EndpointsConfig:endpoints};
  return config;
}

async function waitHealthy(docker,ids,config){
  const deadline=Date.now()+(config.healthTimeoutMs||300000);
  do{
    const inspected=await Promise.all(ids.map(id=>docker.inspectContainer(id)));
    if(inspected.every(healthy))return;
    if(inspected.some(c=>c.State?.Health?.Status==='unhealthy'||['dead','exited'].includes(c.State?.Status)))throw new Error('Replacement health check failed');
    await pause(config.pollMs||2000);
  }while(Date.now()<deadline);
  throw new Error('Replacement health check timed out');
}

async function tagImage(docker,id,repository,role){
  await docker.request('POST','/images/'+encodeURIComponent(id)+'/tag',{query:{repo:repository,tag:role+'-latest'}});
}

async function restorePair(docker,old,created,config,oldImages){
  const failures=[];
  for(const item of created){
    try{await docker.request('DELETE','/containers/'+encodeURIComponent(item.id),{query:{force:true,v:false}});}catch(error){if(error.status!==404)failures.push(error);}
  }
  for(const role of roles){
    try{
      await tagImage(docker,oldImages[role].Id,config.repository,role);
      const current=await docker.inspectContainer(old[role].Id);
      if(current.Name!=='/'+config.containers[role])await docker.request('POST','/containers/'+encodeURIComponent(old[role].Id)+'/rename',{query:{name:config.containers[role]}});
      await docker.request('POST','/containers/'+encodeURIComponent(old[role].Id)+'/start');
    }catch(error){failures.push(error);}
  }
  if(failures.length)throw new Error('Pair rollback incomplete');
  await waitHealthy(docker,roles.map(role=>old[role].Id),config);
}

function withinScope(container,role,config){
  const labels=container.Config?.Labels||{};
  return labels['com.docker.compose.project']===config.project&&labels['com.docker.compose.service']===role;
}

async function restoreStoppedNames(docker,old,created,config){
  for(const item of created){
    try{await docker.request('DELETE','/containers/'+encodeURIComponent(item.id),{query:{force:true,v:false}});}
    catch(error){if(error.status!==404)throw error;}
  }
  for(const role of roles){
    const id=encodeURIComponent(old[role].Id),container=await docker.inspectContainer(old[role].Id);
    if(container.State?.Status==='running')await docker.request('POST','/containers/'+id+'/stop',{query:{t:20}});
    if(container.Name!=='/'+config.containers[role])await docker.request('POST','/containers/'+id+'/rename',{query:{name:config.containers[role]}});
  }
}

async function optionalContainer(docker,id){
  try{return await docker.inspectContainer(id);}catch(error){if(error.status===404)return undefined;throw error;}
}

export async function recoverInterrupted({docker,config,journal,schema,onState=async()=>{}}){
  if(!journal||!['prepared','replacing','healthy','rollback-incomplete','forward-recovery'].includes(journal.phase))return {status:'none'};
  if(journal.repository!==config.repository||journal.project!==config.project||!/^sha-[0-9a-f]{20}$/.test(journal.pairTag||''))throw new Error('Interrupted update scope mismatch');
  const old={},oldImages={},created=[],current={};
  for(const role of roles){
    const entry=journal.old?.find(item=>item.role===role),proposed=journal.proposed?.find(item=>item.role===role);
    if(!entry?.id||entry.name!==config.containers[role]||!proposed?.imageId)throw new Error('Invalid interrupted update journal');
    const original=await optionalContainer(docker,entry.id);
    if(original&&(!withinScope(original,role,config)||original.Image!==entry.imageId))throw new Error('Interrupted original container scope mismatch');
    old[role]=original;
    const candidate=await optionalContainer(docker,config.containers[role]);
    if(candidate&&candidate.Id!==entry.id){
      const labels=candidate.Config?.Labels||{};
      if(!withinScope(candidate,role,config)||candidate.Image!==proposed.imageId||labels['org.opencontainers.image.version']!==journal.pairTag||
        labels['org.opencontainers.image.revision']!==journal.upstreamRevision)throw new Error('Interrupted replacement container scope mismatch');
      created.push({role,id:candidate.Id});current[role]=candidate;
    }
  }
  if(journal.phase==='healthy'&&roles.every(role=>current[role]&&healthy(current[role]))){
    // A durable health commit means the new complete pair wins, even if cleanup was interrupted.
    const removed=await Promise.allSettled(roles.filter(role=>old[role]).map(role=>docker.request('DELETE','/containers/'+encodeURIComponent(old[role].Id),{query:{v:false}})));
    const result={status:'completed',pairTag:journal.pairTag,cleanupPending:removed.some(item=>item.status==='rejected')};
    await onState({phase:'recovered',...result});return result;
  }
  if(roles.some(role=>!old[role]))throw new Error('Interrupted update cannot restore missing original container');
  if(schema?.forwardOnly||journal.schemaForwardOnly===true||journal.phase==='forward-recovery'){
    await restoreStoppedNames(docker,old,created,config);
    const result={status:'forward-retry',pairTag:journal.pairTag,schemaForwardOnly:true};
    await onState({phase:'recovered',repository:config.repository,project:config.project,...result});return result;
  }
  for(const role of roles)oldImages[role]=await docker.inspectImage(old[role].Image);
  await restorePair(docker,old,created,config,oldImages);
  const result={status:'restored',pairTag:journal.pairTag};
  await onState({phase:'recovered',...result});return result;
}

export async function reconcile({docker,manifest,config,schema,schemaForwardOnly=false,onState=async()=>{}}){
  validateManifest(manifest,config);
  if(manifest.postgres&&!schema)throw new Error('PostgreSQL release schema verification is required');
  const old={},oldImages={};
  for(const role of roles){
    old[role]=await docker.inspectContainer(config.containers[role]);
    if(!withinScope(old[role],role,config))throw new Error('Container is outside deployment scope');
    oldImages[role]=await docker.inspectImage(old[role].Image);
  }
  if(!schema?.plan.pending.length&&roles.every(role=>imageMatches(oldImages[role],role,manifest)&&healthy(old[role]))){
    if(schema)await schema.accepted();
    return {status:'current',pairTag:manifest.pairTag,overlayMode:manifest.overlays.mode,...(schema?{postgres:{applied:0}}:{})};
  }
  const pulls=await Promise.allSettled(roles.map(role=>docker.pull(config.repository+'@'+manifest.images[role].digest)));
  if(pulls.some(result=>result.status==='rejected'))throw new Error('Image pair pull failed');
  const proposed={};
  for(const role of roles){
    proposed[role]=await docker.inspectImage(config.repository+'@'+manifest.images[role].digest);
    if(!imageMatches(proposed[role],role,manifest))throw new Error('Pulled image pair version or revision mismatch');
  }
  const created=[];
  const journal={pairTag:manifest.pairTag,upstreamRevision:manifest.upstreamRevision,repository:config.repository,project:config.project,
    old:roles.map(role=>({role,id:old[role].Id,name:config.containers[role],imageId:oldImages[role].Id})),
    proposed:roles.map(role=>({role,imageId:proposed[role].Id})),created,
    ...(schemaForwardOnly||schema?.forwardOnly?{schemaForwardOnly:true}:{})};
  await onState({phase:'prepared',...journal});
  let operation='prepared';
  let quiesced=false,postgres;
  const stopOld=async()=>{
    for(const role of roles){operation='stop_'+role;await docker.request('POST','/containers/'+encodeURIComponent(old[role].Id)+'/stop',{query:{t:20}});}
    quiesced=true;
  };
  try{
    if(schema){
      operation='postgres';
      const result=await schema.migrate({quiesce:async()=>{await stopOld();operation='postgres';}});
      postgres={applied:result.applied,recovered:result.recovered===true};
    }
    for(const role of roles){operation='tag_'+role;await tagImage(docker,proposed[role].Id,config.repository,role);}
    // Stop the old complete pair before starting either new service.
    if(!quiesced)await stopOld();
    for(const role of roles){
      operation='rename_'+role;
      const rollbackName=config.containers[role]+'-update-old-'+old[role].Id.slice(0,12);
      await docker.request('POST','/containers/'+encodeURIComponent(old[role].Id)+'/rename',{query:{name:rollbackName}});
      await onState({phase:'replacing',...journal});
    }
    for(const role of roles){
      const body=replacementConfig(old[role],oldImages[role],proposed[role],role,config.repository);
      // Docker before API1.44 accepts only one endpoint at create time. Connect
      // the remaining networks explicitly before either replacement can start.
      const endpoints=body.NetworkingConfig.EndpointsConfig;
      const primary=Object.keys(endpoints).find(name=>name===body.HostConfig.NetworkMode||old[role].NetworkSettings?.Networks?.[name]?.NetworkID===body.HostConfig.NetworkMode)||Object.keys(endpoints)[0];
      body.NetworkingConfig={EndpointsConfig:primary?{[primary]:endpoints[primary]}:{}};
      operation='create_'+role;
      const next=await docker.request('POST','/containers/create',{query:{name:config.containers[role]},body});
      created.push({role,id:next.Id});
      await onState({phase:'replacing',...journal});
      for(const [network,endpoint] of Object.entries(endpoints)){
        if(network===primary)continue;
        operation='connect_'+role;
        await docker.request('POST','/networks/'+encodeURIComponent(network)+'/connect',{body:{Container:next.Id,EndpointConfig:endpoint}});
      }
    }
    for(const item of created){operation='start_'+item.role;await docker.request('POST','/containers/'+encodeURIComponent(item.id)+'/start');}
    operation='health';
    await waitHealthy(docker,created.map(item=>item.id),config);
    if(schema?.forwardOnly)journal.schemaForwardOnly=true;
    await onState({phase:'healthy',...journal});
    if(schema){operation='postgres_acceptance';await schema.accepted();}
  }catch(error){
    const failure={failedOperation:operation,...(Number.isInteger(error.status)?{dockerStatus:error.status}:{})};
    if(schemaForwardOnly||schema?.forwardOnly){
      await onState({phase:'forward-recovery',...journal,schemaForwardOnly:true,...failure,error:'schema_forward_recovery'});
      try{
        await restoreStoppedNames(docker,old,created,config);
        await onState({phase:'recovered',status:'forward-retry',pairTag:manifest.pairTag,repository:config.repository,
          project:config.project,schemaForwardOnly:true,...failure,error:'schema_forward_recovery'});
      }catch{/* The durable journal retains the exact stopped pair scope. */}
      throw new Error('Replacement failed; PostgreSQL forward recovery required');
    }
    try{
      await restorePair(docker,old,created,config,oldImages);
      await onState({phase:'rolled-back',...journal,...failure,error:'replacement_failed'});
    }catch{
      await onState({phase:'rollback-incomplete',...journal,...failure,error:'rollback_incomplete'});
      throw new Error('Replacement failed; pair rollback incomplete');
    }
    throw new Error(operation==='postgres'?'PostgreSQL migration did not complete; previous pair restored':
      'Replacement health or deployment failed; previous pair restored');
  }
  // Successful replacements stay running even if removal of a stopped old container fails.
  const cleanup=await Promise.allSettled(roles.map(role=>docker.request('DELETE','/containers/'+encodeURIComponent(old[role].Id),{query:{v:false}})));
  const result={status:'updated',pairTag:manifest.pairTag,upstreamRevision:manifest.upstreamRevision,overlayMode:manifest.overlays.mode,
    ...(postgres?{postgres}:{}),
    containers:created.map(item=>({role:item.role,id:item.id,imageId:proposed[item.role].Id})),
    cleanupPending:cleanup.flatMap((item,i)=>item.status==='rejected'?[old[roles[i]].Id]:[])};
  await onState({phase:'complete',...result});
  return result;
}

export async function acquireRunLock(lockFile){
  // flock is inherited through the open file description; Node holds the descriptor
  // after the short flock child exits. Kernel ownership survives PID reuse correctly
  // and is released automatically if the updater or its container dies.
  const handle=await fs.open(lockFile,'a+',0o600);
  const result=spawnSync('/usr/bin/flock',['-n','3'],{stdio:['ignore','ignore','ignore',handle.fd],timeout:10000});
  if(result.status!==0){
    await handle.close();
    if(result.status===1)return undefined;
    throw new Error('Kernel update lock unavailable');
  }
  try{await handle.truncate(0);await handle.writeFile(JSON.stringify({pid:process.pid,createdAt:Date.now()}));}
  catch(error){await handle.close();throw error;}
  return handle;
}

export async function run({manifest,configuration}={}){
  const config=configuration||{
    repository:process.env.PATRON_UPDATE_REPOSITORY,
    project:process.env.PATRON_UPDATE_PROJECT||'patron',
    containers:{backend:process.env.PATRON_UPDATE_BACKEND||'patron-backend',frontend:process.env.PATRON_UPDATE_FRONTEND||'patron-frontend'},
    healthTimeoutMs:300000,pollMs:2000,
  };
  validateManifest(manifest,config);
  const directory=process.env.PATRON_UPDATE_STATE_DIR||'/store/patron-update';
  await fs.mkdir(directory,{recursive:true,mode:0o700});
  const lockFile=path.join(directory,'running.lock');
  const lock=await acquireRunLock(lockFile);
  if(!lock)return {status:'busy'};
  const stateFile=path.join(directory,'state.json');
  const writeState=async value=>{
    const temporary=stateFile+'.'+randomUUID();
    try{
      const file=await fs.open(temporary,'wx',0o600);
      try{await file.writeFile(JSON.stringify({schemaVersion:1,checkedAt:new Date().toISOString(),...value},null,2)+'\n');await file.sync();}
      finally{await file.close();}
      await fs.rename(temporary,stateFile);
      const dir=await fs.open(directory,'r');
      try{await dir.sync();}finally{await dir.close();}
    }catch(error){await fs.rm(temporary,{force:true}).catch(()=>{});throw error;}
  };
  try{
    const prefix=process.env.PATRON_UPDATE_REGISTRY_PREFIX||'WUD_REGISTRY_HUB_PUBLIC';
    if(!/^WUD_REGISTRY_HUB_[A-Z0-9_]+$/.test(prefix))throw new Error('Invalid registry configuration prefix');
    const username=process.env[prefix+'_LOGIN'],password=process.env[prefix+'_PASSWORD'];
    if(!username||!password)throw new Error('Configured WUD registry authentication is missing');
    const docker=new DockerClient({registryAuth:{username,password,serveraddress:'https://index.docker.io/v1/'}});
    let journal;
    try{journal=JSON.parse(await fs.readFile(stateFile,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
    const pg=await loadSchemaModule({manifest,recipeRepository:process.env.PATRON_UPDATE_RECIPE_REPOSITORY});
    const {execute}=await pg.createDockerSchemaExecutor({project:config.project,docker});
    const schema=await pg.prepareReleaseSchema({manifest,execute,directory,project:config.project});
    if(journal?.schemaForwardOnly===true&&(journal.repository!==config.repository||journal.project!==config.project)){
      throw new Error('PostgreSQL recovery journal scope mismatch');
    }
    const recovery=await recoverInterrupted({docker,config,journal,schema,onState:writeState});
    const schemaForwardOnly=recovery.schemaForwardOnly===true||(recovery.status==='none'&&journal?.schemaForwardOnly===true);
    const result=await reconcile({docker,manifest,config,schema,schemaForwardOnly,onState:writeState});
    if(recovery.status!=='none')result.recovery=recovery.status;
    await writeState({phase:'complete',...result});
    console.log(JSON.stringify(result));
    return result;
  }catch(error){
    console.log(JSON.stringify({status:'failed',error:String(error.message).slice(0,180)}));
    throw error;
  }finally{
    await lock.close();
  }
}

