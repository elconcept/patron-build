import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import * as lifecycle from './stack.mjs';
const { renderProject, validateProject, validateInputs, materialize, pullWithWud }=lifecycle;
const runLifecycle=options=>lifecycle.runLifecycle({loadPostgres:async()=>schemaFixture([],{pending:[]}),...options});
const sha=value=>createHash('sha256').update(value).digest('hex');

const here=path.dirname(fileURLToPath(import.meta.url));
const repository=path.resolve(here,'../..');
const serviceNames=['backend','frontend','gateway','studio','api-gw','auth','rest','realtime','storage','imgproxy','meta','functions','db','supavisor','minio','adi','free-pool'].sort();
const activeServiceNames=serviceNames.filter(name=>name!=='free-pool');
const pair=(digit)=>({schemaVersion:1,pairTag:'sha-'+digit.repeat(20),recipeRevision:digit.repeat(40),upstreamRevision:'a'.repeat(40),overlays:{mode:'complete'},images:{backend:{repository:'concept5400/patron',tag:'backend-sha-'+digit.repeat(20),digest:'sha256:'+digit.repeat(64)},frontend:{repository:'concept5400/patron',tag:'frontend-sha-'+digit.repeat(20),digest:'sha256:'+(digit==='1'?'3':'4').repeat(64)}}});
async function bundle(manifest=pair('1')){
  const template=JSON.parse(await fs.readFile(path.join(here,'compose.template.json'),'utf8'));
  const images=JSON.parse(await fs.readFile(path.join(here,'images.lock.json'),'utf8'));
  const packageIndex=JSON.parse(await fs.readFile(path.join(repository,'overlay/package.json'),'utf8'));
  const names=[...new Set(packageIndex.modules.filter(m=>['ocr','free-pool'].includes(m.id)).flatMap(m=>m.runtimeFiles)), 'deployment/patrom-stack/operator-launcher.mjs','deployment/patrom-stack/stack.sh','overlay/docker/postgres.mjs'];
  const files=Object.fromEntries(await Promise.all(names.map(async name=>[name,await fs.readFile(path.join(repository,name),'utf8')])));
  const catalog={schemaVersion:1,upstreamRevision:manifest.upstreamRevision,migrations:[{id:'001',name:'fixture',checksum:'e'.repeat(64),up:'SELECT 1;'}]};
  manifest.postgres={bundle:catalog,sha256:sha(JSON.stringify(catalog)),module:{path:'overlay/docker/postgres.mjs',sha256:sha(files['overlay/docker/postgres.mjs'])}};
  return {manifest,template,images,packageIndex,files};
}
async function temporary(t){const parent=await fs.mkdtemp(path.join(os.tmpdir(),'patrom-stack-test-'));const root=path.join(parent,'patrom-stack');await fs.mkdir(root);t.after(()=>fs.rm(parent,{recursive:true,force:true}));return root;}
const daemon={schemaVersion:1,engineId:'fixture-engine',name:'fixture-nas',dockerRootDir:'/volume2/@docker'};
async function enroll(root){await fs.writeFile(path.join(root,'deployment-daemon.json'),JSON.stringify({...daemon,root}));}

test('a completed pair renders both immutable images and all seventeen scoped services',async()=>{
  const b=await bundle();const root='/tmp/patrom-stack';const project=renderProject({root,...b});
  assert.equal(project?.name,'patrom-stack');
  assert.deepEqual(Object.keys(project.services).sort(),serviceNames);
  assert.equal(project.services.backend.image,'concept5400/patron@sha256:'+'1'.repeat(64));
  assert.equal(project.services.frontend.image,'concept5400/patron@sha256:'+'3'.repeat(64));
  assert.equal(project.services.minio.image,'concept5400/patron@sha256:52dfd5c0bbd38d3219f2058c7af216d9f9a27a994b7b5baad09bbd38866015ff');
  const home=project.services.backend.volumes.find(v=>v.target==='/home/patron/.patron');
  assert.deepEqual([home.source,home.read_only],['/tmp/patrom-stack/patron/mcp-state',false]);
  assert.equal(project.services.backend.environment.PATRON_OCR_SERVICE_TOKEN_FILE,'/run/patron-ocr-token');
  assert.match(project.services.backend.environment.PATRON_OCR_CMD,/^node \/opt\/patron-overlay\//);
  assert.equal(project.services.adi.user,'1000:1000');
  assert.deepEqual(project.services['api-gw'].networks.supabase.aliases,['supabase-envoy','envoy','kong']);
});

test('the legacy pool writer requires an explicit profile and never restarts automatically',async()=>{
  const b=await bundle();const root='/tmp/patrom-stack';const project=renderProject({root,...b});
  assert.deepEqual(project.services['free-pool'].profiles,['legacy-free-pool']);
  assert.equal(project.services['free-pool'].restart,'no');
  for(const name of activeServiceNames)assert.equal(project.services[name].profiles,undefined);
  for(const mutate of [p=>{delete p.services['free-pool'].profiles;},p=>{p.services['free-pool'].restart='unless-stopped';},p=>{p.services.backend.profiles=['hidden'];}]){
    const changed=structuredClone(project);mutate(changed);
    assert.throws(()=>validateProject(changed,{root,manifest:b.manifest}),/profile|legacy|restart/i);
  }
});

test('an incomplete or mismatched completed pair is rejected before rendering',async()=>{
  const b=await bundle();delete b.manifest.images.frontend;
  assert.throws(()=>renderProject({root:'/tmp/patrom-stack',...b}),/pair|image/i);
  b.manifest=pair('1');b.manifest.images.frontend.tag='frontend-sha-'+'2'.repeat(20);
  assert.throws(()=>renderProject({root:'/tmp/patrom-stack',...b}),/pair|image/i);
  b.manifest=pair('1');b.manifest.images.backend.repository='another/repository';
  assert.throws(()=>renderProject({root:'/tmp/patrom-stack',...b}),/scope|repository/i);
});

test('project validation refuses missing data or MCP mounts, named volumes, and paths outside the one root',async()=>{
  const b=await bundle();const root='/tmp/patrom-stack';
  for(const mutate of [
    p=>{p.services.backend.volumes=p.services.backend.volumes.filter(v=>v.target!=='/home/patron/.patron');},
    p=>{p.services.db.volumes=p.services.db.volumes.filter(v=>v.target!=='/var/lib/postgresql/data');},
    p=>{p.services.adi.volumes.find(v=>v.target==='/tmp').source='/outside/ocr';},
    p=>{p.services.minio.volumes[0]={type:'volume',source:'old-external-data',target:'/data'};},
    p=>{p.services.auth.env_file=['/outside/private.env'];},
    p=>{delete p.services['free-pool'];},
  ]){const project=renderProject({root,...b});mutate(project);assert.throws(()=>validateProject(project,{root,manifest:b.manifest}),/mount|root|service|path/i);}
});

test('review materialization preserves private inputs by refusing them and stages only indexed public files',async t=>{
  const root=await temporary(t);const b=await bundle();
  await fs.mkdir(path.join(root,'patron'));const privatePath=path.join(root,'patron/backend.env');
  await fs.writeFile(privatePath,'OPENAI_API_KEY=private-sentinel-that-must-never-be-published\n',{mode:0o600});
  await assert.rejects(materialize({root,...b}),/review|operational|private/i);
  assert.equal(await fs.readFile(privatePath,'utf8'),'OPENAI_API_KEY=private-sentinel-that-must-never-be-published\n');
  await fs.rm(path.join(root,'patron'),{recursive:true});
  const result=await materialize({root,...b});
  assert.equal(result?.pairTag,b.manifest.pairTag);
  const compose=await fs.readFile(path.join(root,'compose.yaml'),'utf8');
  const report=await fs.readFile(path.join(root,'deployment-lock.json'),'utf8');
  assert.ok(!compose.includes('private-sentinel'));assert.ok(!report.includes('private-sentinel'));
  assert.equal(await fs.readFile(path.join(root,'overlay/releases',b.manifest.recipeRevision,'overlay/ocr/relay.cjs'),'utf8'),b.files['overlay/ocr/relay.cjs']);
  const again=await materialize({root,...b});assert.equal(again.pairTag,result.pairTag);
  assert.equal(await fs.readFile(path.join(root,'compose.yaml'),'utf8'),compose);
});

test('materialization refuses a symlink escaping the root without writing to its target',async t=>{
  const root=await temporary(t);const outside=path.join(path.dirname(root),'outside');await fs.mkdir(outside);
  await fs.symlink(outside,path.join(root,'overlay'));
  await assert.rejects(materialize({root,...await bundle()}),/symlink|root|outside/i);
  assert.deepEqual(await fs.readdir(outside),[]);
});

function dockerFixture(root,b,events){
  const configByRef=new Map(Object.values(b.images.services).map(x=>[x.image,x.configDigest]));
  for(const [role,image]of Object.entries(b.manifest.images))configByRef.set(image.repository+'@'+image.digest,'sha256:'+(role==='backend'?'b':'c').repeat(64));
  const writerNames=['gateway','frontend','backend'];
  let writers=writerNames.map((name,index)=>({Id:String(index+7).repeat(64),Name:'/patron-'+name,Image:'sha256:'+String(index+1).repeat(64),State:{Status:'running',Health:{Status:'healthy'}},Config:{Labels:{'com.docker.compose.project':'patrom-stack','com.docker.compose.service':name}}}));
  return async args=>{
    if(args[0]==='info')return JSON.stringify({ID:daemon.engineId,Name:daemon.name,DockerRootDir:daemon.dockerRootDir,OSType:'linux',Architecture:'x86_64'});
    if(args[0]==='pull'||args[0]==='exec'&&args[1]==='wud'){events.push({action:'pull',image:args.at(-1)});return '';}
    if(args[0]==='image'&&args[1]==='inspect'){
      const ref=args.at(-1);assert.ok(configByRef.has(ref),'unexpected image inspection: '+ref);
      const role=Object.keys(b.manifest.images).find(r=>ref.endsWith(b.manifest.images[r].digest));
      return JSON.stringify([{Id:configByRef.get(ref),RepoDigests:ref.includes('@')?[ref]:[],Config:{Labels:role?{'org.opencontainers.image.version':b.manifest.pairTag,'org.opencontainers.image.revision':b.manifest.upstreamRevision,'io.patron.image.role':role,'io.patron.postgres.sha256':b.manifest.postgres.sha256}:{}}}]);
    }
    if(args[0]==='compose'){
      if(args.includes('up')){
        const project=JSON.parse(await fs.readFile(path.join(root,'compose.yaml'),'utf8'));events.push({action:'up',args:[...args],project});
        if(args.at(-1)!=='db')writers=writerNames.map((name,index)=>({Id:String(index+4).repeat(64),Name:'/patron-'+name,Image:configByRef.get(project.services[name].image),State:{Status:'running',Health:{Status:'healthy'}},Config:{Labels:{'com.docker.compose.project':'patrom-stack','com.docker.compose.service':name}}}));
      }
      if(args.includes('stop')){events.push({action:'stop',args:[...args]});writers.forEach(c=>c.State.Status='exited');}
      if(args.includes('ps')){
        const selected=args.slice(args.indexOf('--quiet')+1);
        return selected.length===writerNames.length&&writerNames.every(name=>selected.includes(name))
          ?writers.map(c=>c.Id).join('\n'):(selected.length?selected:serviceNames).join('\n');
      }
      return '';
    }
    if(args[0]==='start'){events.push({action:'start',ids:args.slice(1)});for(const id of args.slice(1)){const writer=writers.find(c=>c.Id===id);assert.ok(writer);writer.State={Status:'running',Health:{Status:'healthy'}};}return '';}
    if(args[0]==='container'&&args[1]==='inspect'){
      const ids=args.slice(4);if(ids.every(id=>/^[0-9a-f]{64}$/.test(id)))return ids.map(id=>{const writer=writers.find(c=>c.Id===id);assert.ok(writer);return JSON.stringify(writer);}).join('\n');
      const project=JSON.parse(await fs.readFile(path.join(root,'compose.yaml'),'utf8'));
      return ids.map(name=>JSON.stringify({Id:name,Name:'/'+(project.services[name].container_name||'patrom-stack-'+name+'-1'),Image:configByRef.get(project.services[name].image),Config:{Labels:{'com.docker.compose.project':'patrom-stack','com.docker.compose.service':name}},Mounts:(project.services[name].volumes||[]).map(v=>({Type:'bind',Source:v.source,Destination:v.target})),State:{Status:'running',Health:{Status:'healthy'}}})).join('\n');
    }
    throw new Error('Unexpected Docker command');
  };
}

test('WUD A to B followed by recreate resolves B instead of replaying saved A',async t=>{
  const root=await temporary(t);const a=await bundle(pair('1'));const b=await bundle(pair('2'));
  await materialize({root,...a});await enroll(root);const events=[];let resolutions=0;
  await fs.mkdir(path.join(root,'patron'));await fs.writeFile(path.join(root,'patron/backend.env'),'PRIVATE_FIXTURE=unchanged');
  const result=await runLifecycle({action:'recreate',root,resolveBundle:async()=>{resolutions++;return b;},runDocker:dockerFixture(root,b,events),checkInputs:false});
  assert.equal(result?.pairTag,'sha-'+'2'.repeat(20));assert.equal(resolutions,1);
  const up=events.find(e=>e.action==='up');assert.ok(up);
  assert.equal(up.project.services.backend.image,'concept5400/patron@sha256:'+'2'.repeat(64));
  assert.equal(up.project.services.frontend.image,'concept5400/patron@sha256:'+'4'.repeat(64));
  assert.ok(events.findIndex(e=>e.action==='pull'&&e.image===up.project.services.backend.image)<events.indexOf(up));
  assert.ok(events.findIndex(e=>e.action==='pull'&&e.image===up.project.services.frontend.image)<events.indexOf(up));
  assert.equal(await fs.readFile(path.join(root,'patron/backend.env'),'utf8'),'PRIVATE_FIXTURE=unchanged');
});

test('normal lifecycle operations exclude the retired pool even when its old container is retained',async t=>{
  for(const action of ['up','recreate','restart']){
    const root=await temporary(t);await enroll(root);const b=await bundle();const events=[];
    const fixture=dockerFixture(root,b,events);const commands=[];
    await runLifecycle({action,root,resolveBundle:async()=>b,checkInputs:false,runDocker:async args=>{commands.push(args);return fixture(args);}});
    const start=events.filter(event=>event.action==='up').at(-1).args;
    assert.deepEqual(start.slice(-15).sort(),activeServiceNames.filter(name=>name!=='db'));
    assert.ok(!start.includes('free-pool'),action+' must not explicitly activate the profile');
    const listed=commands.find(args=>args[0]==='compose'&&args.includes('ps'));
    assert.deepEqual(listed.slice(listed.indexOf('--quiet')+1).sort(),activeServiceNames);
    assert.ok(!commands.some(args=>args[0]==='pull'&&args.at(-1)===b.images.services['free-pool'].image));
  }
});

test('a failed latest-pair lookup cannot fall back to a stale saved Compose deployment',async t=>{
  const root=await temporary(t);await materialize({root,...await bundle(pair('1'))});
  const before=await fs.readFile(path.join(root,'compose.yaml'),'utf8');let dockerCalls=0;
  await assert.rejects(runLifecycle({action:'recreate',root,resolveBundle:async()=>{throw new Error('manifest unavailable');},runDocker:async()=>{dockerCalls++;},checkInputs:false}),/manifest unavailable/);
  assert.equal(dockerCalls,0);assert.equal(await fs.readFile(path.join(root,'compose.yaml'),'utf8'),before);
});

test('a mismatched imported MinIO image fails before Compose can start anything',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle();const events=[];const fixture=dockerFixture(root,b,events);
  const runDocker=async args=>args[0]==='image'&&args.at(-1)===b.images.services.minio.image?JSON.stringify([{Id:'sha256:'+'f'.repeat(64),Config:{Labels:{}}}]):fixture(args);
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker,checkInputs:false}),/image|digest/i);
  assert.equal(events.filter(x=>x.action==='up').length,0);
});

test('an active WUD kernel lock prevents a concurrent whole-project lifecycle',async t=>{
  const root=await temporary(t);const state=path.join(root,'overlay/update-state');await fs.mkdir(state,{recursive:true});
  const descriptor=await fs.open(path.join(state,'running.lock'),'a');
  t.after(()=>descriptor.close());
  const code=await new Promise((resolve,reject)=>{const child=spawn('flock',['-n','3'],{stdio:['ignore','ignore','ignore',descriptor.fd]});child.once('error',reject);child.once('exit',resolve);});
  assert.equal(code,0);let resolved=false;
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>{resolved=true;return bundle();},runDocker:async()=>{throw new Error('operation_started_despite_lock');},checkInputs:false}),/already running|busy|lock is held/i);
  assert.equal(resolved,false);
});

test('an interrupted writer with a reused PID cannot permanently block materialization',async t=>{
  const root=await temporary(t);await fs.writeFile(path.join(root,'compose.yaml.new-'+process.pid),'interrupted');
  await materialize({root,...await bundle()});
  assert.equal(JSON.parse(await fs.readFile(path.join(root,'compose.yaml'),'utf8')).name,'patrom-stack');
});

test('private image pulls use existing service authentication without exposing daemon error bodies',async t=>{
  // This executor refuses listening sockets. Keep the production HTTP boundary,
  // and replace only its transport with a streaming daemon response.
  let auth;
  const requestImpl=(options,callback)=>{
    auth=JSON.parse(Buffer.from(options.headers['X-Registry-Auth'],'base64').toString());
    const request=new EventEmitter();request.setTimeout=()=>{};request.destroy=error=>request.emit('error',error);
    request.end=()=>queueMicrotask(()=>{const response=Readable.from([JSON.stringify({error:'authentication failed for private-sentinel-password'})+'\n']);response.statusCode=200;callback(response);});
    return request;
  };
  const env={WUD_REGISTRY_HUB_PUBLIC_LOGIN:'fixture-user',WUD_REGISTRY_HUB_PUBLIC_PASSWORD:'private-sentinel-password'};
  await assert.rejects(pullWithWud('concept5400/patron@sha256:'+'1'.repeat(64),{requestImpl,env}),error=>error.message==='Authenticated image pull failed');
  assert.equal(auth?.username,'fixture-user');assert.equal(auth?.password,'private-sentinel-password');
  await assert.rejects(pullWithWud('unrelated/private:latest',{requestImpl,env}),/scope|reference/i);
});

async function retainedFixture(root,b){
  const project=renderProject({root,...b});
  const files=new Set(['patron/Caddyfile','overlay/private/ocr/ocr-token']);
  for(const service of Object.values(project.services)){
    for(const volume of service.volumes||[]){
      const relative=path.relative(root,volume.source);
      if(/\.(sql|yaml|sh|exs)$/.test(relative)||files.has(relative))files.add(relative);
      else await fs.mkdir(volume.source,{recursive:true});
    }
    for(const file of service.env_file||[])files.add(path.relative(root,file));
  }
  for(const relative of ['.env','supabase/stack.env','patron/mcp-state/mcp-drift-baseline.json','overlay/private/ocr/skill/scripts/adi_convert.py','overlay/private/ocr/skill/scripts/azure_credentials.py','overlay/free-pool-state/patron-free-pool/manifest.json'])files.add(relative);
  for(const relative of files){const file=path.join(root,relative);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,'fixture\n');}
  const markers={
    'patron/data/patron.db':Buffer.concat([Buffer.from('SQLite format 3\0'),Buffer.alloc(4080)]),
    'overlay/ocr-state/patron-adi/data/ledger.sqlite':Buffer.concat([Buffer.from('SQLite format 3\0'),Buffer.alloc(4080)]),
    'supabase/volumes/db/data/PG_VERSION':Buffer.from('17\n'),
    'supabase/volumes/db/data/global/pg_control':Buffer.alloc(8192,1),
    'minio/data/.minio.sys/format.json':Buffer.from(JSON.stringify({version:'1',format:'xl',id:'fixture-store'})),
  };
  for(const [relative,value]of Object.entries(markers)){const file=path.join(root,relative);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,value);}
  return {project,markers};
}

test('retained-data validation rejects empty or wrong-format database stores before starting writers',async t=>{
  const root=await temporary(t),b=await bundle();const {project,markers}=await retainedFixture(root,b);
  await validateInputs(project,{root,manifest:b.manifest});
  for(const [relative,value]of Object.entries(markers)){
    await fs.rm(path.join(root,relative));
    await assert.rejects(validateInputs(project,{root,manifest:b.manifest}),/retained|durable|marker|missing/i,relative);
    await fs.writeFile(path.join(root,relative),value);
  }
  await fs.writeFile(path.join(root,'patron/data/patron.db'),'not a SQLite database');
  await assert.rejects(validateInputs(project,{root,manifest:b.manifest}),/SQLite|durable|signature/i);
});

test('a directory cannot satisfy a required private file input',async t=>{
  const root=await temporary(t),b=await bundle();const {project}=await retainedFixture(root,b);
  await fs.rm(path.join(root,'patron/backend.env'));await fs.mkdir(path.join(root,'patron/backend.env'));
  await assert.rejects(validateInputs(project,{root,manifest:b.manifest}),/type|file|retained/i);
});

test('review rendering cannot overwrite an enrolled or privately configured operational root',async t=>{
  const root=await temporary(t);await materialize({root,...await bundle(pair('1'))});
  const before=await fs.readFile(path.join(root,'compose.yaml'),'utf8');
  await enroll(root);
  await assert.rejects(materialize({root,...await bundle(pair('2'))}),/review|operational|enrolled/i);
  assert.equal(await fs.readFile(path.join(root,'compose.yaml'),'utf8'),before);
});

test('all materialization writers honor the same kernel lock as WUD',async t=>{
  const root=await temporary(t);const state=path.join(root,'overlay/update-state');await fs.mkdir(state,{recursive:true});
  const descriptor=await fs.open(path.join(state,'running.lock'),'a');t.after(()=>descriptor.close());
  const code=await new Promise((resolve,reject)=>{const child=spawn('flock',['-n','3'],{stdio:['ignore','ignore','ignore',descriptor.fd]});child.once('error',reject);child.once('exit',resolve);});
  assert.equal(code,0);
  await assert.rejects(materialize({root,...await bundle()}),/already running|lock|busy/i);
  await assert.rejects(fs.stat(path.join(root,'compose.yaml')),error=>error.code==='ENOENT');
});

test('Compose invocation cannot inherit conflicting host credentials or remote Docker routing',async()=>{
  let invocation;
  await lifecycle.dockerCommand(['compose','config','--quiet'],{environment:{PATH:'/usr/bin',HOME:'/home/operator',POSTGRES_PASSWORD:'host-conflict',JWT_SECRET:'host-secret',DOCKER_HOST:'tcp://other-daemon',DOCKER_CONTEXT:'other',COMPOSE_FILE:'/other.yml'},executeImpl:async(command,args,options)=>{invocation={command,args,options};return{stdout:''};}});
  assert.deepEqual(invocation.args.slice(0,2),['--host','unix:///var/run/docker.sock']);
  assert.deepEqual(invocation.options.env,{PATH:'/usr/bin',HOME:'/home/operator'});
});

test('unfinished or malformed WUD journals block Compose before container IDs can change',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle();
  await fs.mkdir(path.join(root,'overlay/update-state'),{recursive:true});
  for(const journal of ['{broken',...['prepared','replacing','healthy','rollback-incomplete'].map(phase=>JSON.stringify({schemaVersion:1,phase}))]){
    await fs.writeFile(path.join(root,'overlay/update-state/state.json'),journal);const events=[];
    await assert.rejects(runLifecycle({action:'recreate',root,resolveBundle:async()=>b,runDocker:dockerFixture(root,b,events),checkInputs:false}),/journal|recovery|interrupted/i);
    assert.equal(events.length,0);
  }
});

test('a different local engine cannot pull images or mutate the project',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[];const fixture=dockerFixture(root,b,events);
  const runDocker=async args=>args[0]==='info'?JSON.stringify({ID:'another-engine',Name:daemon.name,DockerRootDir:daemon.dockerRootDir,OSType:'linux',Architecture:'x86_64'}):fixture(args);
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker,checkInputs:false}),/engine|daemon|enroll/i);
  assert.equal(events.length,0);
});

test('image-declared anonymous volumes are rejected before Compose creation',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[];const fixture=dockerFixture(root,b,events);
  const runDocker=async args=>{const output=await fixture(args);if(args[0]==='image'&&args.at(-1)===b.images.services.gateway.image){const result=JSON.parse(output);result[0].Config.Volumes={'/unexpected-data':{}};return JSON.stringify(result);}return output;};
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker,checkInputs:false}),/anonymous|volume|mount/i);
  assert.equal(events.filter(e=>e.action==='up').length,0);
});

test('a future incompatible lifecycle schema is rejected before writing a project',async()=>{
  const b=await bundle();b.template['x-patron-lifecycle']={apiVersion:999};
  assert.throws(()=>renderProject({root:'/tmp/patrom-stack',...b}),/lifecycle|compatible|version/i);
});

test('actual scoped containers may not retain undeclared anonymous data volumes',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[];const fixture=dockerFixture(root,b,events);
  const runDocker=async args=>{const output=await fixture(args);if(args[0]==='container'&&args[1]==='inspect'){const containers=output.split('\n').map(line=>JSON.parse(line));containers.find(c=>c.Config.Labels['com.docker.compose.service']==='gateway').Mounts.push({Type:'volume',Source:'/var/lib/docker/volumes/anonymous/_data',Destination:'/data'});return containers.map(c=>JSON.stringify(c)).join('\n');}return output;};
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker,checkInputs:false}),/actual|anonymous|mount/i);
});

test('the installed entry point executes the runner from the completed recipe under the shared lock',async t=>{
  const root=await temporary(t),manifest=pair('2'),requests=[];
  const source='export const RUNNER_PROTOCOL=1; export async function resolveRemoteBundle({manifest}){return {manifest};} export async function runLifecycle({root,resolveBundle,lockHeld}){if(!lockHeld)throw new Error("runner lost lock");const bundle=await resolveBundle();return {runner:"new-recipe-runner",revision:bundle.manifest.recipeRevision,root};}';
  const fetchImpl=async url=>{requests.push(url);if(url.includes('/automation-state/'))return new Response(JSON.stringify(manifest));if(url.endsWith('/'+manifest.recipeRevision+'/deployment/patrom-stack/stack.mjs'))return new Response(source);throw new Error('unexpected release artifact');};
  const result=await lifecycle.bootstrapLifecycle({action:'recreate',root,fetchImpl});
  assert.equal(result.runner,'new-recipe-runner');assert.equal(result.revision,'2'.repeat(40));
  assert.equal(requests.length,2);
  assert.equal(await fs.readFile(path.join(root,'overlay/runners',manifest.recipeRevision,'stack.mjs'),'utf8'),source);
});

test('publication racing operator startup causes a fresh-launch result before any runner executes',async t=>{
  const root=await temporary(t),requests=[];
  const fetchImpl=async url=>{requests.push(url);return new Response(url.includes('/automation-state/')?JSON.stringify(pair('2')):'export const RUNNER_PROTOCOL=1; export async function resolveRemoteBundle(){return {};} export async function runLifecycle(){return {status:"wrong-recipe-executed"};}');};
  await assert.rejects(lifecycle.bootstrapLifecycle({action:'up',root,fetchImpl,expectedRecipe:'1'.repeat(40)}),error=>error.exitCode===75);
  assert.equal(requests.length,1);
  await assert.rejects(fs.stat(path.join(root,'overlay/runners')),error=>error.code==='ENOENT');
});

test('an upstream pair change with the same recipe cannot run under the previous operator selection',async t=>{
  const root=await temporary(t),requests=[],next=pair('2');next.recipeRevision='1'.repeat(40);next.operator={digest:'sha256:'+'e'.repeat(64)};
  const fetchImpl=async url=>{requests.push(url);return new Response(url.includes('/automation-state/')?JSON.stringify(next):'export const RUNNER_PROTOCOL=1; export async function resolveRemoteBundle(){return {};} export async function runLifecycle(){return {status:"wrong-pair-executed"};}');};
  await assert.rejects(lifecycle.bootstrapLifecycle({action:'up',root,fetchImpl,expectedRecipe:'1'.repeat(40),expectedPairTag:'sha-'+'1'.repeat(20),expectedOperatorDigest:'sha256:'+'d'.repeat(64)}),error=>error.exitCode===75);
  assert.equal(requests.length,1);
  await assert.rejects(fs.stat(path.join(root,'overlay/runners')),error=>error.code==='ENOENT');
});

function schemaFixture(events,{pending=['025'],prepareError,applyError,unknown=false}={}){
  let forwardOnly=false;
  return {
    validateReleaseSchema(){events.push({action:'schema-validate'});},
    async createDockerSchemaExecutor(){events.push({action:'schema-executor'});return {execute:async()=>{},containerId:'d'.repeat(64)};},
    async prepareReleaseSchema({project,directory}){
      events.push({action:'schema-inspect',project,directory});if(prepareError)throw new Error(prepareError);
      return {
        get forwardOnly(){return forwardOnly;},
        async migrate({quiesce}){
          if(pending.length){await quiesce();events.push({action:'schema-apply'});forwardOnly=unknown||!applyError;if(applyError)throw new Error(applyError);}
          return {pending:[],applied:pending.length,databaseId:'fixture-cluster:5'};
        },
        async accepted(){events.push({action:'schema-accepted'});},
      };
    },
  };
}

test('PostgreSQL readiness, schema transaction and final pair acceptance occur in order',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[];
  const result=await runLifecycle({action:'recreate',root,resolveBundle:async()=>b,runDocker:dockerFixture(root,b,events),checkInputs:false,loadPostgres:async()=>schemaFixture(events)});
  const starts=events.filter(e=>e.action==='up');assert.equal(starts.length,2);
  assert.equal(starts[0].args.at(-1),'db');assert.ok(starts[0].args.includes('--force-recreate'));
  assert.ok(events.indexOf(starts[0])<events.findIndex(e=>e.action==='schema-inspect'));
  assert.ok(events.findIndex(e=>e.action==='stop')<events.findIndex(e=>e.action==='schema-apply'));
  assert.ok(events.findIndex(e=>e.action==='schema-apply')<events.indexOf(starts[1]));
  assert.ok(starts[1].args.includes('--no-deps'));assert.ok(!starts[1].args.includes('db'));
  assert.deepEqual(starts[1].args.slice(-15).sort(),activeServiceNames.filter(s=>s!=='db'));
  assert.equal(events.at(-1).action,'schema-accepted');
  assert.deepEqual(result.postgres,{applied:1,pending:0});
});

test('an already current PostgreSQL ledger does not quiesce Patron writers',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[];
  await runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker:dockerFixture(root,b,events),checkInputs:false,loadPostgres:async()=>schemaFixture(events,{pending:[]})});
  assert.ok(events.some(e=>e.action==='schema-inspect'));
  assert.equal(events.filter(e=>e.action==='stop'||e.action==='schema-apply').length,0);
  assert.equal(events.at(-1).action,'schema-accepted');
});

test('a PostgreSQL ledger mismatch prevents the application start',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[];
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker:dockerFixture(root,b,events),checkInputs:false,loadPostgres:async()=>schemaFixture(events,{prepareError:'ledger mismatch'})}),/ledger mismatch/);
  assert.deepEqual(events.filter(e=>e.action==='up').map(e=>e.args.at(-1)),['db']);
  assert.ok(!events.some(e=>e.action==='schema-apply'||e.action==='schema-accepted'));
});

test('failed application availability after committed DDL keeps writers stopped and intent unaccepted',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[];const fixture=dockerFixture(root,b,events);
  const runDocker=async args=>{const output=await fixture(args);if(args[0]==='compose'&&args.includes('up')&&args.at(-1)!=='db')throw new Error('new application failed');return output;};
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker,checkInputs:false,loadPostgres:async()=>schemaFixture(events)}),/forward|schema|PostgreSQL/i);
  assert.equal(events.filter(e=>e.action==='stop').length,2);
  assert.deepEqual(events.at(-1).args.slice(-3),['gateway','frontend','backend']);
  assert.ok(!events.some(e=>e.action==='schema-accepted'));
});

test('unknown PostgreSQL commit outcome cannot start a replacement application',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[];
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker:dockerFixture(root,b,events),checkInputs:false,loadPostgres:async()=>schemaFixture(events,{applyError:'receipt lost',unknown:true})}),/forward|schema|PostgreSQL/i);
  assert.deepEqual(events.filter(e=>e.action==='up').map(e=>e.args.at(-1)),['db']);
  assert.equal(events.filter(e=>e.action==='stop').length,2);
  assert.ok(!events.some(e=>e.action==='schema-accepted'));
});

test('the exact recipe PostgreSQL module is checksum verified before import and validates its catalog',async t=>{
  const root=await temporary(t),b=await bundle();
  const module=await lifecycle.loadReleasePostgres({root,...b});
  assert.equal(typeof module.prepareReleaseSchema,'function');
  assert.deepEqual(module.validateReleaseSchema(b.manifest),b.manifest.postgres.bundle);
  const release=path.join(root,'overlay/releases',b.manifest.recipeRevision,'overlay/docker/postgres.mjs');
  const before=await fs.readFile(release,'utf8');
  const tampered={...b,files:{...b.files,'overlay/docker/postgres.mjs':'globalThis.__invalidPatronPgModule=true;'}};
  await assert.rejects(lifecycle.loadReleasePostgres({root,...tampered}),/checksum/);
  assert.equal(globalThis.__invalidPatronPgModule,undefined);
  assert.equal(await fs.readFile(release,'utf8'),before);
  b.manifest.postgres.module.path='../../private/module.mjs';
  await assert.rejects(lifecycle.loadReleasePostgres({root,...b}),/verified|module/);
});

test('a backend from a different PostgreSQL catalog is refused before DB or application creation',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[],fixture=dockerFixture(root,b,events);
  const reference='concept5400/patron@'+b.manifest.images.backend.digest;
  const runDocker=async args=>{
    const output=await fixture(args);
    if(args[0]==='image'&&args.at(-1)===reference){const images=JSON.parse(output);images[0].Config.Labels['io.patron.postgres.sha256']='f'.repeat(64);return JSON.stringify(images);}
    return output;
  };
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker,checkInputs:false}),/Backend PostgreSQL release checksum/);
  assert.equal(events.filter(e=>e.action==='up').length,0);
});

test('completed release resolution rejects altered PostgreSQL module bytes before materialization',async()=>{
  const b=await bundle();
  const artifacts={'deployment/patrom-stack/compose.template.json':JSON.stringify(b.template),'deployment/patrom-stack/images.lock.json':JSON.stringify(b.images),'overlay/package.json':JSON.stringify(b.packageIndex),...b.files};
  artifacts['overlay/docker/postgres.mjs']+='\n// changed after publication\n';
  const fetchImpl=async url=>{
    if(url.includes('/automation-state/'))return new Response(JSON.stringify(b.manifest));
    const marker='/'+b.manifest.recipeRevision+'/',at=url.indexOf(marker);assert.ok(at>=0);
    const file=url.slice(at+marker.length);assert.ok(file in artifacts);
    return new Response(artifacts[file]);
  };
  await assert.rejects(lifecycle.resolveRemoteBundle({fetchImpl}),/PostgreSQL module checksum/);
});

test('a proven PostgreSQL rollback restores only the originally running writer IDs and verifies availability',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[];
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker:dockerFixture(root,b,events),checkInputs:false,loadPostgres:async()=>schemaFixture(events,{applyError:'transaction rolled back'})}),/restored/);
  assert.deepEqual(events.filter(e=>e.action==='up').map(e=>e.args.at(-1)),['db']);
  assert.deepEqual(events.find(e=>e.action==='start')?.ids,['7'.repeat(64),'8'.repeat(64),'9'.repeat(64)]);
  assert.ok(!events.some(e=>e.action==='schema-accepted'));
});

test('rolled-back SQL cannot restore a writer whose image identity changed',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[],fixture=dockerFixture(root,b,events);let inspected=false;
  const runDocker=async args=>{const output=await fixture(args);if(args[0]==='container'&&args[1]==='inspect'&&args.slice(4).every(id=>/^[0-9a-f]{64}$/.test(id))){if(!inspected){inspected=true;return output;}const rows=output.split('\n').map(line=>JSON.parse(line));rows[0].Image='sha256:'+'f'.repeat(64);return rows.map(row=>JSON.stringify(row)).join('\n');}return output;};
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker,checkInputs:false,loadPostgres:async()=>schemaFixture(events,{applyError:'transaction rolled back'})}),/restoration failed/);
  assert.ok(!events.some(e=>e.action==='start'));
});

test('an initially cold project has no prior writer to restore after failed SQL',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[],fixture=dockerFixture(root,b,events);
  const runDocker=async args=>args[0]==='compose'&&args.includes('ps')&&args.includes('gateway')?'':fixture(args);
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker,checkInputs:false,loadPostgres:async()=>schemaFixture(events,{applyError:'transaction rolled back'})}),/transaction rolled back/);
  assert.ok(!events.some(e=>e.action==='start'));
});

test('a recovered WUD schema-forward marker forbids older writer restoration even after current SQL rolls back',async t=>{
  const root=await temporary(t);await enroll(root);const b=await bundle(),events=[];
  await fs.mkdir(path.join(root,'overlay/update-state'),{recursive:true});
  await fs.writeFile(path.join(root,'overlay/update-state/state.json'),JSON.stringify({schemaVersion:1,phase:'recovered',schemaForwardOnly:true}));
  await assert.rejects(runLifecycle({action:'up',root,resolveBundle:async()=>b,runDocker:dockerFixture(root,b,events),checkInputs:false,loadPostgres:async()=>schemaFixture(events,{applyError:'transaction rolled back'})}),/forward recovery/);
  assert.ok(!events.some(e=>e.action==='start'));
  assert.equal(events.filter(e=>e.action==='stop').length,2);
});
