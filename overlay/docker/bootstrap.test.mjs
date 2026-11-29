import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
test('automatic trigger retries the same available digest and is opt-in only',async()=>{
 const url=new URL('./bootstrap.mjs',import.meta.url);
 assert.ok(existsSync(url),'WUD bootstrap configuration is not implemented');
 const {wudEnvironment}=await import(url.href);
 const env=wudEnvironment({recipeRepository:'owner/recipe',imageRepository:'owner/patron'});
 assert.equal(env.WUD_TRIGGER_COMMAND_PATRON_ONCE,'false');
 assert.equal(env.WUD_TRIGGER_COMMAND_PATRON_AUTO,'true');
 assert.equal(env.WUD_TRIGGER_COMMAND_PATRON_INCLUDEBYDEFAULT,'false');
 assert.equal(env.WUD_TRIGGER_COMMAND_PATRON_MODE,'batch');
 assert.equal(env.WUD_TRIGGER_COMMAND_PATRON_TIMEOUT,'0');
 assert.match(env.WUD_TRIGGER_COMMAND_PATRON_CMD,/sha256/);
 assert.match(env.WUD_TRIGGER_COMMAND_PATRON_CMD,/recipeRevision/);
 assert.match(env.WUD_TRIGGER_COMMAND_PATRON_CMD,/data:text\/javascript;base64/);
 assert.equal(env.PATRON_UPDATE_REPOSITORY,'owner/patron');
});


test('independent timer checks again without Docker events and survives a failed check', async()=>{
  const { supervise }=await import('./bootstrap.mjs');
  let checks=0;
  const result=await supervise({command:[process.execPath,'-e','setTimeout(()=>process.exit(7),120)'],intervalMs:20,initialDelayMs:5},async()=>{
    checks++;if(checks===1)throw new Error('synthetic temporary state fetch failure');
  });
  assert.equal(result,7);assert.ok(checks>=2);
});

test('serialized supervisor command preserves the configured original process and its exit status',async()=>{
  const {wudSupervisorCommand}=await import('./bootstrap.mjs');const {spawnSync}=await import('node:child_process');
  const command=wudSupervisorCommand({entrypoint:[],command:[process.execPath,'-e','process.exit(9)'],initialDelayMs:100000});
  const result=spawnSync(command[0],command.slice(1),{encoding:'utf8',timeout:5000});
  assert.equal(result.status,9,result.stderr);
});
