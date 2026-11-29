// This small broker runs inside the existing WUD service. Registry credentials
// stay in that process; the temporary operator receives no registry secret.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

const repository='concept5400/patron';
const digest=/^sha256:[0-9a-f]{64}$/;

export class LocalDocker {
  async request(method,route,{query,body,headers={},lines=false,timeoutMs=30000}={}){
    const suffix=query?'?'+new URLSearchParams(Object.entries(query).map(([key,value])=>[key,String(value)])):'';
    return new Promise((resolve,reject)=>{
      const raw=body===undefined?undefined:JSON.stringify(body);
      let timer;
      const fail=(status)=>{const error=new Error('Scoped Docker operation failed');if(status)error.status=status;reject(error);};
      const req=http.request({socketPath:'/var/run/docker.sock',method,path:route+suffix,headers:{...headers,...(raw?{'content-type':'application/json','content-length':Buffer.byteLength(raw)}:{})}},res=>{
        const chunks=[];let length=0;
        res.on('data',chunk=>{length+=chunk.length;if(length>32*1024*1024)req.destroy();else chunks.push(chunk);});
        res.once('error',()=>fail());
        res.once('end',()=>{
          clearTimeout(timer);
          if(res.statusCode>=400)return fail(res.statusCode);
          try{const text=Buffer.concat(chunks).toString();resolve(text.trim()?(lines?text.trim().split(/\r?\n/).map(line=>JSON.parse(line)):JSON.parse(text)):null);}
          catch{fail();}
        });
      });
      timer=setTimeout(()=>req.destroy(),timeoutMs);timer.unref();
      req.once('error',()=>{clearTimeout(timer);fail();});req.end(raw);
    });
  }
}

function validate({action,root,identity,manifest}){
  if(!['up','recreate','restart'].includes(action))throw new Error('Unsupported operator action');
  if(!path.isAbsolute(root)||path.normalize(root)!==root||path.basename(root)!=='patrom-stack'||/[\r\n\0]/.test(root))throw new Error('Invalid project root');
  if(identity?.schemaVersion!==1||identity.root!==root||!identity.engineId||!identity.name||!identity.dockerRootDir)throw new Error('Invalid local engine enrollment');
  if(manifest?.schemaVersion!==1||!/^sha-[0-9a-f]{20}$/.test(manifest.pairTag||'')||!/^[0-9a-f]{40}$/.test(manifest.recipeRevision||''))throw new Error('Invalid completed manifest');
  const operator=manifest.operator;
  if(operator?.repository!==repository||operator.tag!=='operator-'+manifest.pairTag||!digest.test(operator.digest||'')||!digest.test(operator.configDigest||''))throw new Error('Completed manifest has no verified operator image');
}

async function cleanup(docker,id,nonce,imageId){
  let current;try{current=await docker.request('GET','/containers/'+id+'/json');}catch(error){if(error.status===404)return;throw error;}
  if(current.Image!==imageId||current.Config?.Labels?.['io.patron.operator.nonce']!==nonce)throw new Error('Operator cleanup scope mismatch');
  if(current.State?.Running)await docker.request('POST','/containers/'+id+'/stop',{query:{t:20}});
  try{await docker.request('DELETE','/containers/'+id,{query:{v:false}});}catch(error){
    if(error.status===404)return;
    if(error.status!==409)throw error;
    // AutoRemove may already own the removal. Verify disappearance instead of
    // treating its transient conflict as either failure or unverified success.
    for(let attempt=0;attempt<15;attempt++){
      try{await docker.request('GET','/containers/'+id+'/json');}catch(probe){if(probe.status===404)return;throw probe;}
      await new Promise(resolve=>setTimeout(resolve,200));
    }
    throw new Error('Operator automatic cleanup did not complete');
  }
}

export async function launchOperator({action,root,identity,manifest,docker=new LocalDocker(),env=process.env}){
  validate({action,root,identity,manifest});
  const engine=await docker.request('GET','/info');
  if(engine.ID!==identity.engineId||engine.Name!==identity.name||engine.DockerRootDir!==identity.dockerRootDir||engine.OSType!=='linux'||!['amd64','x86_64'].includes(engine.Architecture))throw new Error('Local Docker engine does not match enrollment');
  const wud=await docker.request('GET','/containers/wud/json');
  if(wud.Name!=='/wud'||wud.State?.Status!=='running'||wud.Config?.Labels?.['com.docker.compose.project']!=='wud'||wud.Config?.Labels?.['com.docker.compose.service']!=='wud'||!wud.Mounts?.some(m=>m.Type==='bind'&&m.Source==='/var/run/docker.sock'&&m.Destination==='/var/run/docker.sock'))throw new Error('Existing WUD broker scope is invalid');
  const username=env.WUD_REGISTRY_HUB_PUBLIC_LOGIN,password=env.WUD_REGISTRY_HUB_PUBLIC_PASSWORD;
  if(!username||!password)throw new Error('Existing WUD registry authentication is unavailable');
  const reference=repository+'@'+manifest.operator.digest;
  const auth=Buffer.from(JSON.stringify({username,password,serveraddress:'https://index.docker.io/v1/'})).toString('base64');
  const progress=await docker.request('POST','/images/create',{query:{fromImage:reference,platform:'linux/amd64'},headers:{'X-Registry-Auth':auth},lines:true,timeoutMs:900000});
  if(progress?.some(item=>item.error||item.errorDetail))throw new Error('Authenticated operator image pull failed');
  const image=await docker.request('GET','/images/'+encodeURIComponent(reference)+'/json');
  const labels=image.Config?.Labels||{};
  if(image.Id!==manifest.operator.configDigest||image.Os!=='linux'||image.Architecture!=='amd64'||!image.RepoDigests?.includes(reference)||labels['org.opencontainers.image.version']!==manifest.pairTag||labels['org.opencontainers.image.revision']!==manifest.recipeRevision||labels['io.patron.image.role']!=='operator')throw new Error('Operator image provenance mismatch');
  const nonce=randomUUID(),started=Math.floor(Date.now()/1000)-1;
  const name='patrom-stack-operator-'+nonce;
  const created=await docker.request('POST','/containers/create',{query:{name},body:{
    Image:reference,User:'0:0',Cmd:[action,'--root',root],
    Env:['HOME=/tmp','PATRON_OPERATOR_RECIPE='+manifest.recipeRevision,'PATRON_OPERATOR_PAIR_TAG='+manifest.pairTag,'PATRON_OPERATOR_DIGEST='+manifest.operator.digest,'PATRON_OPERATOR_DEADLINE_MS=1800000'],
    Labels:{'io.patron.operator':'patrom-stack','io.patron.operator.nonce':nonce,'io.patron.recipe.revision':manifest.recipeRevision},
    HostConfig:{AutoRemove:true,ReadonlyRootfs:true,NetworkMode:'bridge',CapDrop:['ALL'],CapAdd:['DAC_READ_SEARCH'],SecurityOpt:['no-new-privileges:true'],Tmpfs:{'/tmp':'rw,nosuid,nodev,size=128m'},Mounts:[{Type:'bind',Source:root,Target:root,ReadOnly:false},{Type:'bind',Source:'/var/run/docker.sock',Target:'/var/run/docker.sock',ReadOnly:false}]},
  }});
  if(!created?.Id)throw new Error('Scoped operator creation failed');
  try{
    await docker.request('POST','/containers/'+created.Id+'/start');
    let result;
    try{result=await docker.request('POST','/containers/'+created.Id+'/wait',{query:{condition:'not-running'},timeoutMs:1850000});}
    catch(error){
      if(error.status!==404)throw error;
      // A fast failure may be auto-removed before /wait attaches. Resolve the
      // exact container's exit event; never infer success from disappearance.
      const events=await docker.request('GET','/events',{query:{since:started,until:Math.floor(Date.now()/1000)+1,filters:JSON.stringify({container:[created.Id],event:['die']})},lines:true});
      const die=events?.filter(event=>(event.id===created.Id||event.Actor?.ID===created.Id)&&(event.Action==='die'||event.status==='die')).at(-1);
      const exit=die?.Actor?.Attributes?.exitCode;
      if(!/^\d+$/.test(exit||''))throw new Error('Operator exit could not be verified');
      result={StatusCode:Number(exit)};
    }
    if(result?.StatusCode!==0){const error=new Error('Operator failed (exit '+String(result?.StatusCode??'unknown')+')');error.exitCode=result?.StatusCode;throw error;}
    return {status:'healthy',project:'patrom-stack',pairTag:manifest.pairTag,operatorDigest:manifest.operator.digest};
  }finally{await cleanup(docker,created.Id,nonce,image.Id);}
}

async function currentManifest(){
  const response=await fetch('https://raw.githubusercontent.com/elconcept/patron-build/automation-state/state/pair.json?check='+Math.floor(Date.now()/60000),{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw new Error('Completed pair manifest is unavailable');return response.json();
}
async function cli(){
  const [action,root]=process.argv.slice(1);
  const input=await fs.readFile('/dev/stdin','utf8');if(input.length>16384)throw new Error('Invalid engine enrollment input');
  const identity=JSON.parse(input);
  for(let attempt=0;attempt<3;attempt++){
    const manifest=await currentManifest();
    try{return await launchOperator({action,root,identity,manifest});}
    catch(error){if(error.exitCode!==75||attempt===2)throw error;}
  }
}
if(['up','recreate','restart'].includes(process.argv[1]))cli().then(result=>console.log(JSON.stringify(result))).catch(error=>{console.error(error.message);process.exitCode=1;});
