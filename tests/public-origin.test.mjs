import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const script=resolve('changes/public-origin.cjs');

function next(t) {
  const dir=mkdtempSync(join(tmpdir(),'patron-site-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(join(dir,'.next/static/chunks'),{recursive:true});
  const route=join(dir,'.next/routes-manifest.json'), bundle=join(dir,'.next/static/chunks/browser.js');
  writeFileSync(route, JSON.stringify({csp:"connect-src 'self' https://patron-origin.invalid"}));
  writeFileSync(bundle, '["https://patron-origin.invalid/backend","https://patron-origin.invalid","https://leave.invalid"]');
  return {route,bundle,run:url=>spawnSync(process.execPath,[script],{cwd:dir,encoding:'utf8',env:{PATRON_PUBLIC_URL:url}})};
}
test('Compose provides the URL for both API paths and the Next CSP, including on restart',t=>{
  for (const url of ['https://first.example.org','http://127.0.0.1:8080']) {
    const {route,bundle,run}=next(t);
    for(let i=0;i<2;i++) assert.equal(run(url).status,0);
    assert.deepEqual(JSON.parse(readFileSync(bundle,'utf8')),[url+'/backend',url,'https://leave.invalid']);
    assert.equal(JSON.parse(readFileSync(route,'utf8')).csp,"connect-src 'self' "+url);
  }
});
test('a missing or unsafe origin never produces a browser configuration',t=>{
  const {route,bundle,run}=next(t);
  for(const url of [undefined,'','file:///tmp','https://user:pass@bad.example','https://example.org/more','https://example.org?x','https://example.org#key','https://patron-origin.invalid']) {
    assert.notEqual(run(url).status,0);
    assert.ok(readFileSync(bundle,'utf8').includes('patron-origin.invalid'));
    assert.ok(readFileSync(route,'utf8').includes('patron-origin.invalid'));
  }
});
