import test from 'node:test';
import assert from 'node:assert/strict';
import { launchOperator } from './operator-launcher.mjs';

const root='/volume2/docker/patrom-stack';
const identity={schemaVersion:1,engineId:'enrolled-engine',name:'fixture-nas',dockerRootDir:'/volume2/@docker',root};
const manifest={schemaVersion:1,pairTag:'sha-'+'1'.repeat(20),recipeRevision:'a'.repeat(40),upstreamRevision:'b'.repeat(40),operator:{repository:'concept5400/patron',tag:'operator-sha-'+'1'.repeat(20),digest:'sha256:'+'c'.repeat(64),configDigest:'sha256:'+'d'.repeat(64)}};
function fixture(overrides={}){
  const events=[];let created,removed=false;
  const docker={
    async request(method,route,options={}){
      events.push({method,route,...options});
      if(route==='/info')return {ID:identity.engineId,Name:identity.name,DockerRootDir:identity.dockerRootDir,OSType:'linux',Architecture:'x86_64',...overrides.info};
      if(route==='/containers/wud/json')return {Name:'/wud',State:{Status:'running'},Config:{Labels:{'com.docker.compose.project':'wud','com.docker.compose.service':'wud'}},Mounts:[{Type:'bind',Source:'/var/run/docker.sock',Destination:'/var/run/docker.sock'}]};
      if(route==='/images/create')return [{status:'downloaded'}];
      if(route.startsWith('/images/'))return {Id:manifest.operator.configDigest,Os:'linux',Architecture:'amd64',RepoDigests:['concept5400/patron@'+manifest.operator.digest],Config:{Labels:{'org.opencontainers.image.version':manifest.pairTag,'org.opencontainers.image.revision':manifest.recipeRevision,'io.patron.image.role':'operator'}},...overrides.image};
      if(route==='/containers/create'){created={Id:'owned-operator-id',Image:manifest.operator.configDigest,Config:{Labels:options.body.Labels},State:{Running:true}};return {Id:created.Id};}
      if(route==='/containers/owned-operator-id/start')return null;
      if(route==='/containers/owned-operator-id/wait'){
        created.State.Running=false;
        if(overrides.fastRemoval){removed=true;throw Object.assign(new Error('HTTP404'),{status:404});}
        return {StatusCode:overrides.exitCode??0};
      }
      if(route==='/events')return [{Action:'die',id:'owned-operator-id',Actor:{ID:'owned-operator-id',Attributes:{exitCode:'0'}}}];
      if(route==='/containers/owned-operator-id/json'){
        if(removed)throw Object.assign(new Error('HTTP404'),{status:404});
        return created;
      }
      if(method==='DELETE'&&route==='/containers/owned-operator-id'){removed=true;if(overrides.removing)throw Object.assign(new Error('HTTP409'),{status:409});return null;}
      throw new Error('unexpected Docker boundary '+method+' '+route);
    }
  };
  return {docker,events};
}
const env={WUD_REGISTRY_HUB_PUBLIC_LOGIN:'fixture-user',WUD_REGISTRY_HUB_PUBLIC_PASSWORD:'fixture-registry-secret'};

test('the launcher runs only the completed operator with one root and daemon socket',async()=>{
  const {docker,events}=fixture();
  const result=await launchOperator({action:'recreate',root,identity,manifest,docker,env});
  assert.equal(result.status,'healthy');assert.equal(result.pairTag,manifest.pairTag);
  const create=events.find(e=>e.route==='/containers/create');
  assert.equal(create.body.Image,'concept5400/patron@'+manifest.operator.digest);
  assert.deepEqual(create.body.Cmd,['recreate','--root',root]);
  assert.equal(create.body.HostConfig.AutoRemove,true);
  assert.equal(create.body.HostConfig.Privileged,undefined);
  assert.deepEqual(create.body.HostConfig.CapDrop,['ALL']);
  assert.deepEqual(create.body.HostConfig.CapAdd,['DAC_READ_SEARCH']);
  assert.ok(create.body.Env.includes('PATRON_OPERATOR_PAIR_TAG='+manifest.pairTag));
  assert.ok(create.body.Env.includes('PATRON_OPERATOR_DIGEST='+manifest.operator.digest));
  assert.deepEqual(create.body.HostConfig.Mounts,[{Type:'bind',Source:root,Target:root,ReadOnly:false},{Type:'bind',Source:'/var/run/docker.sock',Target:'/var/run/docker.sock',ReadOnly:false}]);
  assert.ok(!JSON.stringify(create.body).includes('fixture-registry-secret'));
  assert.ok(events.some(e=>e.method==='DELETE'&&e.route==='/containers/owned-operator-id'));
});

test('an operator missing from the completed manifest cannot be guessed from latest tags',async()=>{
  const {docker,events}=fixture();const incomplete={...manifest};delete incomplete.operator;
  await assert.rejects(launchOperator({action:'up',root,identity,manifest:incomplete,docker,env}),/operator|manifest/i);
  assert.equal(events.length,0);
});

test('the enrolled engine is checked before authenticated pulls or helper creation',async()=>{
  const {docker,events}=fixture({info:{ID:'wrong-engine'}});
  await assert.rejects(launchOperator({action:'up',root,identity,manifest,docker,env}),/engine|daemon/i);
  assert.ok(!events.some(e=>e.method==='POST'));
});

test('operator image config mismatch fails before a container can start',async()=>{
  const {docker,events}=fixture({image:{Id:'sha256:'+'e'.repeat(64)}});
  await assert.rejects(launchOperator({action:'up',root,identity,manifest,docker,env}),/operator|provenance|image/i);
  assert.ok(!events.some(e=>e.route==='/containers/create'));
});

test('a failed operator exits clearly and still removes only its own helper',async()=>{
  const {docker,events}=fixture({exitCode:1});
  await assert.rejects(launchOperator({action:'up',root,identity,manifest,docker,env}),/operator.*failed/i);
  assert.deepEqual(events.filter(e=>e.method==='DELETE').map(e=>e.route),['/containers/owned-operator-id']);
});

test('fast Docker auto-removal is resolved through its exact die event',async()=>{
  const {docker,events}=fixture({fastRemoval:true});
  const result=await launchOperator({action:'up',root,identity,manifest,docker,env});
  assert.equal(result.status,'healthy');
  assert.ok(events.some(e=>e.route==='/events'));
});

test('daemon auto-removal racing scoped cleanup does not turn healthy completion into failure',async()=>{
  const {docker}=fixture({removing:true});
  const result=await launchOperator({action:'up',root,identity,manifest,docker,env});
  assert.equal(result.status,'healthy');
});
