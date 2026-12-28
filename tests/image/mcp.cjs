// Final backend, synthetic environment, Docker network disabled.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const mcp = require('./dist/lib/mcp');

async function inspect() {
  const entries = JSON.parse(fs.readFileSync('mcp-servers.json', 'utf8'));
  const names = ['saos','nsa','isap','krs','eu-sparql','eu-compliance','eureka'];
  assert.deepEqual(entries.map(e => e.name).sort(), [...names].sort());
  for (const {name, args} of entries) {
    assert.deepEqual(args, ['/app/mcp-bundled/' + name + '/dist/index.js']);
    assert.ok(fs.statSync(args[0]).size > 0);
  }
  const db = new DatabaseSync('mcp-bundled/eu-compliance/data/regulations.db', {readOnly: true});
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check, 'ok');
  assert.ok(db.prepare('SELECT count(*) AS n FROM provisions').get().n > 0);
  db.close();

  const tools = await mcp.getMcpTools();
  for (const name of names) {
    const state = mcp.getGatewayState(name);
    assert.ok(state, name + ' did not start or was not scanned');
    if (name === 'eu-sparql' && state.gatewayAction === 'human_review') {
      assert.equal(state.approval, 'missing');
      assert.equal(state.registered, false);
      console.log('eu-sparql: human_review required. No operator approval supplied.');
    } else {
      assert.ok(['allowed','audit'].includes(state.gatewayAction), name + ' rejected by the security gateway');
      assert.equal(state.approval, 'not_needed');
      assert.equal(state.registered, true);
    }
  }
  assert.ok(tools.length > 0);
  console.log('Verified 7 MCP servers and EU corpus. Registered tools:', tools.length);
}

inspect().then(() => process.exit(0), err => {console.error(err); process.exit(1);});
