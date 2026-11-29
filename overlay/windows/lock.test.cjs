'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const lock = require('./lock.cjs');

test('releasing an old generation never removes a later owner', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-lock-generation-'));
  try {
    const first = lock.acquire(home); assert.ok(first.token);
    lock.release(home, first.token);
    const second = lock.acquire(home); assert.ok(second.token);
    lock.release(home, first.token);
    assert.equal(lock.acquire(home).busy, true);
    lock.release(home, second.token);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('concurrent processes reclaim a stale owner without overlapping operation bodies', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-lock-concurrent-'));
  try {
    fs.mkdirSync(path.join(home, '.operation-lock'));
    fs.writeFileSync(path.join(home, '.operation-lock/owner.json'), JSON.stringify({ pid: 2147483000, birth: 'dead-process', token: 'stale', startedAt: 1 }));
    const code = `const fs=require('fs'),path=require('path'),{withLock}=require(process.argv[1]); const home=process.argv[2];
    (async()=>{for(let turn=0;turn<2;turn++){const until=Date.now()+45000;let done=false;while(Date.now()<until){const result=await withLock({home},async()=>{const file=path.join(home,'active');const fd=fs.openSync(file,'wx');await new Promise(r=>setTimeout(r,75));fs.closeSync(fd);fs.unlinkSync(file);fs.appendFileSync(path.join(home,'finished'),process.pid+'\\n');return true});if(result===true){done=true;break}await new Promise(r=>setTimeout(r,25));}if(!done)throw Error('lock deadline');}})().catch(e=>{console.error(e.message);process.exitCode=1});`;
    const outcomes = await Promise.all(Array.from({ length: 3 }, () => new Promise(resolve => {
      const child = cp.spawn(process.execPath, ['-e', code, path.join(__dirname, 'engine.cjs'), home], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      let error = ''; child.stderr.on('data', data => { error += data; }); child.on('error', error => resolve({ code: -1, error: error.message })); child.on('exit', code => resolve({ code, error }));
    })));
    for (const result of outcomes) assert.equal(result.code, 0, result.error);
    assert.equal(fs.readFileSync(path.join(home, 'finished'), 'utf8').trim().split('\n').length, 6);
    assert.equal(fs.existsSync(path.join(home, '.operation-lock')), false);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
