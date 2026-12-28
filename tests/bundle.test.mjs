import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkInputs } from '../tools/guard.mjs';
import { connectors } from '../tools/sources.mjs';

test('Patron bundler rejects missing repositories, missing entry points and missing EU data', t => {
  checkInputs('patron');
  const root = mkdtempSync(join(tmpdir(), 'patron-bundle-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  const check = () => spawnSync(process.execPath,['patron/scripts/bundle-mcp.cjs','--check'], {
    env:{MCP_REPOS_DIR:root}, encoding:'utf8',
  });
  assert.equal(check().status,1);
  for (const name of connectors) {
    const dir = join(root,'mcp-' + name);
    mkdirSync(join(dir,'dist'),{recursive:true});
    mkdirSync(join(dir,'node_modules'));
    writeFileSync(join(dir,'dist/index.js'),'// placeholder');
    writeFileSync(join(dir,'package.json'),'{}');
  }
  assert.equal(check().status,1);
  mkdirSync(join(root,'mcp-eu-compliance/data'));
  // Upstream --check verifies only this directory. The wrapper and image
  // separately require a nonempty, readable regulations.db.
  assert.equal(check().status,0);
  rmSync(join(root,'mcp-krs/dist/index.js'));
  assert.equal(check().status,1);
});

test('the wrapper refuses an unprepared source before any fetch or npm install', t => {
  const root = mkdtempSync(join(tmpdir(),'patron-no-bundle-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  const result = spawnSync('bash',['tools/bundle.sh',root], {
    encoding:'utf8', env:{PATH:process.env.PATH,GIT_CEILING_DIRECTORIES:tmpdir()},
  });
  assert.notEqual(result.status,0);
  assert.doesNotMatch(result.stdout,/Preparing mcp/);
});
