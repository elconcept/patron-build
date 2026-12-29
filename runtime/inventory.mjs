// Server inventory. Read declarations as text on the host. Execute compiled
// Patron modules only inside an isolated container with --image.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const expected = {
  skills: ['recenzent', 'adwokat', 'pisz-po-ludzku'],
  workflows: ['builtin-cp-checklist', 'builtin-credit-summary', 'builtin-sha-summary', 'builtin-analiza-akt-karne'],
  mcp: ['saos', 'nsa', 'isap', 'krs', 'eu-sparql', 'eu-compliance', 'eureka'],
  repertorium: ['search_law', 'get_document', 'get_citations', 'trace_history'],
};

export function checkInventory(actual) {
  assert.deepEqual(actual, expected, 'Review E2E coverage after a change in the server catalog');
  return actual;
}

function source() {
  const declaration = (file, name) => {
    const text = readFileSync('patron/' + file, 'utf8');
    const start = text.indexOf('const ' + name);
    assert.ok(start >= 0, 'Missing ' + name);
    const block = text.slice(start).match(/= (?:new Set\()?\[([\s\S]*?)\n\]\)?;/);
    assert.ok(block, 'Unexpected declaration of ' + name);
    return block[1];
  };
  const ids = (file, name, key = 'id') => {
    const body = declaration(file, name);
    const entries = [...body.matchAll(new RegExp('\\b' + key + ': "([a-z0-9-]+)"', 'g'))];
    assert.equal(entries.length, body.match(/^\s*\{/gm)?.length, 'Unrecognized catalog entry');
    return entries.map(item => item[1]);
  };
  return {
    skills: ids('backend/src/lib/skills/manifest.ts', 'BUILTIN_SKILLS'),
    workflows: ids('backend/src/lib/builtinWorkflows.ts', 'BUILTIN_WORKFLOWS'),
    mcp: ids('scripts/bundle-mcp.cjs', 'SERVERS', 'name'),
    repertorium: [...declaration('backend/src/lib/mcp/verifier.ts', 'VERIFIER_CHAT_TOOLS')
      .matchAll(/"([a-z_]+)"/g)].map(item => item[1]),
  };
}

function image() {
  const require = createRequire('/app/package.json');
  return {
    skills: require('./dist/lib/skills/manifest').BUILTIN_SKILLS.map(item => item.id),
    workflows: require('./dist/lib/builtinWorkflows').BUILTIN_WORKFLOWS.map(item => item.id),
    mcp: require('./mcp-servers.json').map(item => item.name),
    repertorium: [...require('./dist/lib/mcp/verifier').VERIFIER_CHAT_TOOLS],
  };
}

if (process.argv[1] === '-' || (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)) {
  const actual = process.argv[2] === '--image' ? image() : source();
  console.log(JSON.stringify(checkInventory(actual)));
}
