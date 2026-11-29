import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createHash } from 'node:crypto';

const moduleUrl=new URL('./reconcile.mjs',import.meta.url);
async function api(){
  assert.ok(existsSync(moduleUrl),'The paired Docker reconciler is not implemented');
  return import(moduleUrl.href);
}
const digest=c=>'sha256:'+c.repeat(64);
const revision='b'.repeat(40);
const pairTag='sha-'+'c'.repeat(20);
const repo='fixture/patron';
const manifest=()=>({schemaVersion:1,pairTag,recipeRevision:'a'.repeat(40),upstreamRevision:revision,
 publishedAt:'2026-11-29T12:00:00Z',images:{backend:{repository:repo,tag:'backend-'+pairTag,digest:digest('3')},frontend:{repository:repo,tag:'frontend-'+pairTag,digest:digest('4')}},
 overlays:{mode:'complete',overlays:[]}});

async function fixture(t,options={}){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'patron-reconcile-test-'));
 const socketPath=path.join(dir,'docker.sock');
 const calls=[],containers=new Map(),images=new Map(),created=[];
 for(const [i,role] of ['backend','frontend'].entries()){
  const oldImage={Id:digest(String(i+5)),RepoDigests:[repo+'@'+digest(String(i+7))],Config:{Cmd:['node','old-entry.js'],Entrypoint:null,User:'1100',Env:['PATH=/old/bin','PORT='+String(3001-i),'IMAGE_ONLY=old'],Healthcheck:{Test:['CMD','health']},Labels:{'org.opencontainers.image.version':'sha-'+'e'.repeat(20),'org.opencontainers.image.revision':'d'.repeat(40),'io.patron.image.role':role}}};
  const newImage={Id:digest(String(i+1)),RepoDigests:[repo+'@'+digest(String(i+3))],Config:{Cmd:['node','new-entry.js'],Entrypoint:null,User:'1101',Env:['PATH=/new/bin','PORT='+String(3001-i),'IMAGE_ONLY=new'],Healthcheck:{Test:['CMD','health']},Labels:{'org.opencontainers.image.version':pairTag,'org.opencontainers.image.revision':revision,'io.patron.image.role':role}}};
  images.set(oldImage.Id,oldImage);images.set(newImage.Id,newImage);images.set(repo+'@'+digest(String(i+3)),newImage);
  images.set(repo+':'+role+'-latest',options.current?newImage:oldImage);
  const image=options.current?newImage:oldImage;
  containers.set('old-'+role,{Id:'old-'+role,Name:'/patron-'+role,Image:image.Id,
   Config:{...structuredClone(image.Config),Env:[...image.Config.Env,'PROVIDER_KEY=synthetic-test-key','PATRON_OCR_CMD=node /app/overlay/ocr/relay.cjs {input}'],Labels:{...image.Config.Labels,'com.docker.compose.project':'patron','com.docker.compose.service':role,'wud.trigger.command.patron.enabled':'true'}},
   HostConfig:{Binds:['/private/data:/app/data'],PortBindings:{'3001/tcp':[{HostIp:'127.0.0.1',HostPort:'3101'}]},RestartPolicy:{Name:'unless-stopped'},NetworkMode:'patron-net'},
   NetworkSettings:{Networks:{'patron-net':{Aliases:['patron-'+role,role,'old-'+role],IPAMConfig:null}}},
   State:{Status:'running',Health:{Status:'healthy'}}});
 }
 const send=(res,status,value)=>{res.writeHead(status,{'content-type':'application/json'});res.end(value===undefined?'':JSON.stringify(value));};
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://docker');let raw='';for await(const chunk of req)raw+=chunk;
  const body=raw?JSON.parse(raw):undefined;
  calls.push({method:req.method,path:decodeURIComponent(url.pathname),query:Object.fromEntries(url.searchParams),body});
  const route=decodeURIComponent(url.pathname);
  if(req.method==='POST'&&route==='/images/create'){
   if(options.pullFailure&&url.searchParams.get('fromImage').endsWith(digest('4')))return send(res,200,{error:'synthetic pull rejection'});
   return send(res,200,{status:'done'});
  }
  let m=route.match(/^\/images\/(.+)\/json$/);
  if(req.method==='GET'&&m){const im=images.get(m[1]);return send(res,im?200:404,im||{message:'missing'});}
  m=route.match(/^\/images\/(.+)\/tag$/);
  if(req.method==='POST'&&m){images.set(url.searchParams.get('repo')+':'+url.searchParams.get('tag'),images.get(m[1]));return send(res,201);}
  m=route.match(/^\/containers\/(.+)\/json$/);
  if(req.method==='GET'&&m){const c=containers.get(m[1])||[...containers.values()].find(c=>c.Name==='/'+m[1]);return send(res,c?200:404,c||{message:'missing'});}
  if(req.method==='POST'&&route==='/containers/create'){
   if(options.singleNetworkCreate&&Object.keys(body.NetworkingConfig?.EndpointsConfig||{}).length>1)return send(res,400,{message:'Container cannot be connected to multiple network endpoints'});
   const role=body.Labels['com.docker.compose.service'],id='new-'+role,im=images.get(body.Image);
   const c={Id:id,Name:'/'+url.searchParams.get('name'),Image:im.Id,Config:{...structuredClone(im.Config),...body},HostConfig:body.HostConfig,NetworkSettings:{Networks:structuredClone(body.NetworkingConfig.EndpointsConfig)},State:{Status:'created'}};
   containers.set(id,c);created.push({role,body,name:url.searchParams.get('name')});return send(res,201,{Id:id});
  }
  m=route.match(/^\/networks\/(.+)\/connect$/);
  if(req.method==='POST'&&m){
   if(options.connectFailure)return send(res,500,{message:'synthetic network connect failure'});
   const c=containers.get(body.Container);if(!c)return send(res,404,{});
   c.NetworkSettings.Networks[m[1]]=body.EndpointConfig;return send(res,200);
  }
  m=route.match(/^\/containers\/(.+)\/(stop|start|rename)$/);
  if(req.method==='POST'&&m){
   const c=containers.get(m[1]);if(!c)return send(res,404,{});
   if(m[2]==='stop')c.State={Status:'exited'};
   if(m[2]==='start')c.State={Status:'running',Health:{Status:options.unhealthy&&c.Id==='new-frontend'?'unhealthy':'healthy'}};
   if(m[2]==='rename')c.Name='/'+url.searchParams.get('name');
   return send(res,204);
  }
  m=route.match(/^\/containers\/(.+)$/);
  if(req.method==='DELETE'&&m){containers.delete(m[1]);return send(res,204);}
  send(res,500,{message:'unhandled fixture endpoint'});
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const connection={hostname:'127.0.0.1',port:server.address().port};
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));await fs.rm(dir,{recursive:true,force:true});});
 const config={repository:repo,project:'patron',containers:{backend:'patron-backend',frontend:'patron-frontend'},healthTimeoutMs:100,pollMs:1};
 return {dir,socketPath,connection,calls,containers,images,created,config};
}

test('already matching healthy pair is a no-op without pulling or restarting',async t=>{
 const {DockerClient,reconcile}=await api();const f=await fixture(t,{current:true});
 const result=await reconcile({docker:new DockerClient({connection:f.connection}),manifest:manifest(),config:f.config});
 assert.equal(result.status,'current');assert.equal(f.calls.some(c=>c.method!=='GET'),false);
});

test('both images are verified before stopping either service and new image defaults are inherited',async t=>{
 const {DockerClient,reconcile}=await api();const f=await fixture(t);
 const result=await reconcile({docker:new DockerClient({connection:f.connection}),manifest:manifest(),config:f.config});
 assert.equal(result.status,'updated');assert.equal(f.created.length,2);
 const firstStop=f.calls.findIndex(c=>c.path.endsWith('/stop'));
 assert.equal(f.calls.slice(0,firstStop).filter(c=>c.path==='/images/create').length,2);
 for(const c of f.created){
  assert.equal(c.body.Cmd,undefined,'old image command must not override the new upstream entry point');
  assert.equal(c.body.User,undefined,'default image user must follow upstream');
  assert.ok(c.body.Env.includes('PROVIDER_KEY=synthetic-test-key'));
  assert.ok(c.body.Env.some(x=>x.startsWith('PATRON_OCR_CMD=')));
  assert.equal(c.body.Env.some(x=>x==='PATH=/old/bin'),false);
  assert.equal(c.body.Env.some(x=>x==='IMAGE_ONLY=old'),false);
  assert.deepEqual(c.body.HostConfig.Binds,['/private/data:/app/data']);
  assert.equal(c.body.Labels['org.opencontainers.image.version'],pairTag);
  assert.ok(c.body.NetworkingConfig.EndpointsConfig['patron-net'].Aliases.includes(c.role));
 }
 assert.equal(f.containers.has('old-backend'),false);assert.equal(f.containers.has('old-frontend'),false);
});

test('a missing or mismatched image pair cannot stop a running service',async t=>{
 const {DockerClient,reconcile}=await api();const f=await fixture(t);
 f.images.get(repo+'@'+digest('4')).Config.Labels['org.opencontainers.image.version']='different';
 await assert.rejects(reconcile({docker:new DockerClient({connection:f.connection}),manifest:manifest(),config:f.config}),/pair|version/i);
 assert.equal(f.calls.some(c=>c.path.endsWith('/stop')),false);
});

test('Docker streaming pull error leaves both running services untouched',async t=>{
 const {DockerClient,reconcile}=await api();const f=await fixture(t,{pullFailure:true});
 await assert.rejects(reconcile({docker:new DockerClient({connection:f.connection}),manifest:manifest(),config:f.config}),/pull/i);
 assert.equal(f.calls.some(c=>c.path.endsWith('/stop')),false);
});

test('failed replacement health restores both original names and running containers',async t=>{
 const {DockerClient,reconcile}=await api();const f=await fixture(t,{unhealthy:true});
 await assert.rejects(reconcile({docker:new DockerClient({connection:f.connection}),manifest:manifest(),config:f.config}),/health|rollback/i);
 for(const role of ['backend','frontend']){
  assert.equal(f.containers.get('old-'+role).Name,'/patron-'+role);
  assert.equal(f.containers.get('old-'+role).State.Status,'running');
  assert.equal(f.containers.has('new-'+role),false);
 }
});

test('committed schema keeps the original writers stopped when replacement health fails', async t => {
 const {DockerClient,reconcile}=await api();const f=await fixture(t,{unhealthy:true});
 const states=[];let accepted=false;
 const schema={plan:{pending:['026']},forwardOnly:false,
  async migrate({quiesce}) {
   await quiesce();
   assert.ok(['backend','frontend'].every(role=>f.containers.get('old-'+role).State.Status==='exited'));
   assert.equal(f.created.length,0);
   this.forwardOnly=true;return {applied:1};
  },
  async accepted(){accepted=true;}};
 await assert.rejects(reconcile({docker:new DockerClient({connection:f.connection}),manifest:manifest(),
  config:f.config,schema,onState:async value=>states.push(structuredClone(value))}),/forward recovery/i);
 assert.equal(accepted,false);
 assert.ok(states.some(state=>state.phase==='forward-recovery'));
 for(const role of ['backend','frontend']){
  assert.equal(f.containers.get('old-'+role).Name,'/patron-'+role);
  assert.equal(f.containers.get('old-'+role).State.Status,'exited');
  assert.equal(f.containers.has('new-'+role),false);
 }
});

test('matching image digests do not bypass pending PostgreSQL schema work', async t => {
 const {DockerClient,reconcile}=await api();const f=await fixture(t,{current:true});
 const candidate=manifest();candidate.postgres={sha256:'d'.repeat(64)};
 f.images.get(repo+'@'+digest('3')).Config.Labels['io.patron.postgres.sha256']=candidate.postgres.sha256;
 let applied=false,accepted=false;
 const schema={plan:{pending:['026']},forwardOnly:false,
   async migrate({quiesce}) {await quiesce();applied=true;this.forwardOnly=true;return {applied:1};},
   async accepted(){accepted=applied;}};
 const result=await reconcile({docker:new DockerClient({connection:f.connection}),manifest:candidate,config:f.config,schema});
 assert.equal(result.status,'updated');assert.equal(result.postgres.applied,1);assert.equal(accepted,true);
});

test('the updater loads the PostgreSQL module from the exact recipe and rejects mismatched bytes', async () => {
 const {loadSchemaModule}=await api(),candidate=manifest(),source='export const migrationFixture = true;';
 const modulePath='overlay/docker/postgres.mjs';
 candidate.postgres={module:{path:modulePath,sha256:createHash('sha256').update(source).digest('hex')}};
 const recipeRepository='fixture/recipe';
 const loaded=await loadSchemaModule({manifest:candidate,recipeRepository,fetchImpl:async url=>{
   assert.equal(url,`https://raw.githubusercontent.com/${recipeRepository}/${candidate.recipeRevision}/${modulePath}`);
   return new Response(source);
 }});
 assert.equal(loaded.migrationFixture,true);
 await assert.rejects(loadSchemaModule({manifest:candidate,recipeRepository,fetchImpl:async()=>new Response(source+'\n')}),/checksum mismatch/);
});

test('recovery restores names without restarting old images after a committed schema is accepted',async t=>{
 const {DockerClient,recoverInterrupted,reconcile}=await api();const f=await fixture(t,{unhealthy:true});
 const states=[];const docker=new DockerClient({connection:f.connection});
 const onState=async value=>states.push(structuredClone(value));
 const journal={schemaVersion:1,phase:'healthy',schemaForwardOnly:true,pairTag,upstreamRevision:revision,repository:repo,project:'patron',
  old:['backend','frontend'].map(role=>({role,id:'old-'+role,name:'patron-'+role,imageId:f.containers.get('old-'+role).Image})),
  proposed:['backend','frontend'].map((role,i)=>({role,imageId:digest(String(i+1))})),created:[]};
 for(const c of f.containers.values())c.State={Status:'exited'};
 f.containers.get('old-backend').Name='/patron-backend-update-old-old-backend';
 const result=await recoverInterrupted({docker,config:f.config,journal,onState});
 assert.equal(result.status,'forward-retry');
 assert.equal(f.containers.get('old-backend').Name,'/patron-backend');
 assert.ok(f.calls.every(call=>!call.path.endsWith('/start')));
 const schema={plan:{pending:[]},forwardOnly:false,async migrate(){return {applied:0};},async accepted(){}};
 await assert.rejects(reconcile({docker,manifest:manifest(),config:f.config,schema,onState,
  schemaForwardOnly:result.schemaForwardOnly}),/forward recovery/i);
 assert.equal(states.at(-1).schemaForwardOnly,true);
 assert.ok(f.calls.every(call=>!/^\/containers\/old-.+\/start$/.test(call.path)));
});

test('manifest repository and deployment scope are restricted before mutation',async t=>{
 const {DockerClient,reconcile}=await api();const f=await fixture(t);
 const wrong=manifest();wrong.images.frontend.repository='other/service';
 await assert.rejects(reconcile({docker:new DockerClient({connection:f.connection}),manifest:wrong,config:f.config}),/repository/i);
 assert.equal(f.calls.some(c=>c.method!=='GET'),false);
});



test('a check before pair publication is a no-op and the next unchanged-digest check installs the completed pair',async t=>{
 const {DockerClient,reconcile}=await api();const f=await fixture(t);
 const previous=manifest();previous.pairTag='sha-'+'e'.repeat(20);previous.upstreamRevision='d'.repeat(40);
 for(const [i,role] of ['backend','frontend'].entries()){previous.images[role].tag=role+'-'+previous.pairTag;previous.images[role].digest=digest(String(i+7));}
 const docker=new DockerClient({connection:f.connection});
 const first=await reconcile({docker,manifest:previous,config:f.config});
 assert.equal(first.status,'current');assert.equal(f.calls.some(c=>c.method!=='GET'),false);
 // The remote image digest has not changed again; only the completed manifest advances.
 const next=await reconcile({docker,manifest:manifest(),config:f.config});
 assert.equal(next.status,'updated');assert.equal(next.pairTag,pairTag);
});

test('restart after the first old-container rename restores the scoped pair before reconciliation',async t=>{
 const {DockerClient,recoverInterrupted}=await api();const f=await fixture(t);
 const journal={schemaVersion:1,phase:'replacing',pairTag,upstreamRevision:revision,repository:repo,project:'patron',
  old:['backend','frontend'].map(role=>({role,id:'old-'+role,name:'patron-'+role,imageId:f.containers.get('old-'+role).Image})),
  proposed:['backend','frontend'].map((role,i)=>({role,imageId:digest(String(i+1))})),created:[]};
 for(const c of f.containers.values())c.State={Status:'exited'};
 f.containers.get('old-backend').Name='/patron-backend-update-old-old-backend';
 const result=await recoverInterrupted({docker:new DockerClient({connection:f.connection}),config:f.config,journal});
 assert.equal(result.status,'restored');
 for(const role of ['backend','frontend']){assert.equal(f.containers.get('old-'+role).Name,'/patron-'+role);assert.equal(f.containers.get('old-'+role).State.Status,'running');}
});

test('restart discovers a new container created before its ID could be journaled',async t=>{
 const {DockerClient,recoverInterrupted,replacementConfig}=await api();const f=await fixture(t),docker=new DockerClient({connection:f.connection});
 const journal={schemaVersion:1,phase:'replacing',pairTag,upstreamRevision:revision,repository:repo,project:'patron',
  old:['backend','frontend'].map(role=>({role,id:'old-'+role,name:'patron-'+role,imageId:f.containers.get('old-'+role).Image})),
  proposed:['backend','frontend'].map((role,i)=>({role,imageId:digest(String(i+1))})),created:[]};
 for(const role of ['backend','frontend']){const c=f.containers.get('old-'+role);c.State={Status:'exited'};c.Name='/patron-'+role+'-update-old-'+c.Id;}
 const old=f.containers.get('old-backend'),oldImage=f.images.get(old.Image),newImage=f.images.get(digest('1'));
 f.images.set(repo+':backend-latest',newImage);
 await docker.request('POST','/containers/create',{query:{name:'patron-backend'},body:replacementConfig(old,oldImage,newImage,'backend',repo)});
 const result=await recoverInterrupted({docker,config:f.config,journal});
 assert.equal(result.status,'restored');assert.equal(f.containers.has('new-backend'),false);
 assert.equal(f.containers.get('old-backend').Name,'/patron-backend');
 assert.equal(f.containers.get('old-frontend').State.Status,'running');
});

test('restart after durable paired health finishes cleanup instead of rolling back the healthy pair',async t=>{
 const {DockerClient,recoverInterrupted,replacementConfig}=await api();const f=await fixture(t),docker=new DockerClient({connection:f.connection});
 const journal={schemaVersion:1,phase:'healthy',pairTag,upstreamRevision:revision,repository:repo,project:'patron',
  old:['backend','frontend'].map(role=>({role,id:'old-'+role,name:'patron-'+role,imageId:f.containers.get('old-'+role).Image})),
  proposed:['backend','frontend'].map((role,i)=>({role,imageId:digest(String(i+1))})),created:[]};
 for(const [i,role] of ['backend','frontend'].entries()){
  const old=f.containers.get('old-'+role);old.State={Status:'exited'};old.Name='/patron-'+role+'-update-old-'+old.Id;
  const newImage=f.images.get(digest(String(i+1)));f.images.set(repo+':'+role+'-latest',newImage);
  const created=await docker.request('POST','/containers/create',{query:{name:'patron-'+role},body:replacementConfig(old,f.images.get(old.Image),newImage,role,repo)});
  await docker.request('POST','/containers/'+created.Id+'/start');
 }
 f.containers.delete('old-backend');
 const result=await recoverInterrupted({docker,config:f.config,journal});
 assert.equal(result.status,'completed');assert.equal(f.containers.has('old-frontend'),false);
 for(const role of ['backend','frontend'])assert.equal(f.containers.get('new-'+role).State.Status,'running');
});

test('kernel lock excludes concurrent runs and ignores stale or malformed metadata',async t=>{
 const {acquireRunLock}=await api();const dir=await fs.mkdtemp(path.join(os.tmpdir(),'patron-lock-test-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'running.lock');await fs.writeFile(file,'');
 const first=await acquireRunLock(file);assert.ok(first);
 assert.equal(await acquireRunLock(file),undefined);
 await first.close();await fs.writeFile(file,'{"pid":1}');
 const afterRestart=await acquireRunLock(file);assert.ok(afterRestart);await afterRestart.close();
});

test('kernel releases the lock after the owner is killed without cleaning persistent files',async t=>{
 const {acquireRunLock}=await api();const {spawn}=await import('node:child_process');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'patron-lock-crash-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'running.lock');
 const code=`const {acquireRunLock}=await import(${JSON.stringify(moduleUrl.href)});const lock=await acquireRunLock(${JSON.stringify(file)});if(!lock)process.exit(2);console.log('locked');setInterval(()=>{},1000);`;
 const child=spawn(process.execPath,['--input-type=module','-e',code],{stdio:['ignore','pipe','pipe']});
 t.after(()=>child.kill('SIGKILL'));
 await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('error',reject);child.once('exit',code=>reject(new Error('Lock child exited early: '+code)));});
 assert.equal(await acquireRunLock(file),undefined);
 const exited=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGKILL');await exited;
 const next=await acquireRunLock(file);assert.ok(next);await next.close();
});

test('Docker API1.43 creates on the primary network then connects every secondary alias before starting',async t=>{
 const {DockerClient,reconcile}=await api();const f=await fixture(t,{singleNetworkCreate:true});
 for(const role of ['backend','frontend'])f.containers.get('old-'+role).NetworkSettings.Networks['storage-net']={Aliases:[role,'patron-'+role]};
 const result=await reconcile({docker:new DockerClient({connection:f.connection}),manifest:manifest(),config:f.config});
 assert.equal(result.status,'updated');
 for(const c of f.created){assert.deepEqual(Object.keys(c.body.NetworkingConfig.EndpointsConfig),['patron-net']);assert.ok(f.containers.get('new-'+c.role).NetworkSettings.Networks['storage-net'].Aliases.includes(c.role));}
 const connects=f.calls.filter(x=>x.path==='/networks/storage-net/connect');assert.equal(connects.length,2);
 const firstStart=f.calls.findIndex(x=>x.path.endsWith('/start'));
 assert.equal(f.calls.slice(0,firstStart).filter(x=>x.path==='/networks/storage-net/connect').length,2);
});

test('secondary network connection failure rolls back the journaled unstarted replacement',async t=>{
 const {DockerClient,reconcile}=await api();const f=await fixture(t,{singleNetworkCreate:true,connectFailure:true});const states=[];
 for(const role of ['backend','frontend'])f.containers.get('old-'+role).NetworkSettings.Networks['storage-net']={Aliases:[role]};
 await assert.rejects(reconcile({docker:new DockerClient({connection:f.connection}),manifest:manifest(),config:f.config,onState:async value=>states.push(structuredClone(value))}),/restored/);
 assert.equal(states.at(-1).failedOperation,'connect_backend');assert.equal(states.at(-1).dockerStatus,500);
 for(const role of ['backend','frontend']){assert.equal(f.containers.get('old-'+role).Name,'/patron-'+role);assert.equal(f.containers.get('old-'+role).State.Status,'running');assert.equal(f.containers.has('new-'+role),false);}
});
