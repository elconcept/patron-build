// The installed WUD command contains no secret values and writes no code to host paths.
async function bootstrap() {
  const recipe = process.env.PATRON_UPDATE_RECIPE_REPOSITORY;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(recipe || '')) throw new Error('Invalid recipe repository');
  const origin = 'https://raw.githubusercontent.com/' + recipe + '/';
  const response = await fetch(origin + 'automation-state/state/pair.json?check=' + Math.floor(Date.now()/60000),
    {cache:'no-store',signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error('Completed pair manifest unavailable');
  const manifest = await response.json();
  if (!/^[0-9a-f]{40}$/.test(manifest.recipeRevision || '') ||
      manifest.updater?.path !== 'overlay/docker/reconcile.mjs' ||
      !/^[0-9a-f]{64}$/.test(manifest.updater?.sha256 || '')) throw new Error('Invalid updater provenance');
  const fetched = await fetch(origin + manifest.recipeRevision + '/' + manifest.updater.path,
    {cache:'no-store',signal:AbortSignal.timeout(30000)});
  if (!fetched.ok) throw new Error('Versioned updater unavailable');
  const source = await fetched.text();
  const {createHash} = await import('node:crypto');
  if (createHash('sha256').update(source).digest('hex') !== manifest.updater.sha256) throw new Error('Updater checksum mismatch');
  const updater = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
  await updater.run({manifest});
}

export async function supervise({command,intervalMs=900000,initialDelayMs=15000},check) {
  const {spawn}=await import('node:child_process');
  const child=spawn(command[0],command.slice(1),{stdio:'inherit',env:process.env});
  let checking=false;
  const tick=async()=>{
    if(checking)return;
    checking=true;
    try{await check();}catch{console.log(JSON.stringify({status:'failed',errorCode:'periodic_reconciliation_failed'}));}
    finally{checking=false;}
  };
  const first=setTimeout(tick,initialDelayMs),timer=setInterval(tick,intervalMs);
  const term=()=>child.kill('SIGTERM'),interrupt=()=>child.kill('SIGINT');
  process.on('SIGTERM',term);process.on('SIGINT',interrupt);
  return new Promise(resolve=>{
    const finish=code=>{clearTimeout(first);clearInterval(timer);process.off('SIGTERM',term);process.off('SIGINT',interrupt);resolve(code);};
    child.once('error',()=>finish(1));child.once('exit',code=>finish(code??1));
  });
}

export function wudSupervisorCommand({entrypoint,command,intervalMs=900000,initialDelayMs=15000}) {
  const original=[...(entrypoint||[]),...(command||[])];
  if(!original.length||original.some(value=>typeof value!=='string'||!value.length))throw new Error('Original WUD command is required');
  if(!Number.isInteger(intervalMs)||intervalMs<60000||!Number.isInteger(initialDelayMs)||initialDelayMs<0)throw new Error('Invalid reconciliation interval');
  const source='const check='+bootstrap.toString()+';const supervise='+supervise.toString()+';'+
    'const code=await supervise('+JSON.stringify({command:original,intervalMs,initialDelayMs})+',check);process.exit(code);';
  return ['node','--input-type=module','-e',source];
}

function quoteShell(value) { return "'" + value.replaceAll("'", "'\\''") + "'"; }

export function wudEnvironment({recipeRepository,imageRepository,project='patron',backend='patron-backend',frontend='patron-frontend'}) {
  for(const value of [recipeRepository,imageRepository])if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value||''))throw new Error('Invalid update repository');
  const source = '(' + bootstrap.toString() + ')().catch(()=>{console.log(JSON.stringify({status:"failed",errorCode:"bootstrap_or_reconciliation_failed"}));process.exitCode=1;});';
  return {
    WUD_TRIGGER_COMMAND_PATRON_CMD:'node --input-type=module -e '+quoteShell(source),
    WUD_TRIGGER_COMMAND_PATRON_AUTO:'true',
    WUD_TRIGGER_COMMAND_PATRON_INCLUDEBYDEFAULT:'false',
    WUD_TRIGGER_COMMAND_PATRON_MODE:'batch',
    WUD_TRIGGER_COMMAND_PATRON_ONCE:'false',
    WUD_TRIGGER_COMMAND_PATRON_ONDIGEST:'true',
    WUD_TRIGGER_COMMAND_PATRON_THRESHOLD:'all',
    WUD_TRIGGER_COMMAND_PATRON_EVENTS:'available',
    WUD_TRIGGER_COMMAND_PATRON_TIMEOUT:'0',
    PATRON_UPDATE_RECIPE_REPOSITORY:recipeRepository,
    PATRON_UPDATE_REPOSITORY:imageRepository,
    PATRON_UPDATE_PROJECT:project,
    PATRON_UPDATE_BACKEND:backend,
    PATRON_UPDATE_FRONTEND:frontend,
    PATRON_UPDATE_STATE_DIR:'/store/patron-update',
  };
}

