#!/usr/bin/env node
// Execute the actual patched modules, with only the external Supabase SDK stubbed.
// Node 22+: node --experimental-vm-modules scripts/verify-web-origin.mjs <checkout>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';

const root = process.argv[2];
if (!root) throw new Error('Usage: verify-web-origin.mjs <temporary-patron-checkout>');

const sources = Object.fromEntries(['apiBase', 'supabase'].map(name => [
  name,
  stripTypeScriptTypes(fs.readFileSync(path.join(root, `frontend/src/lib/${name}.ts`), 'utf8')),
]));
const configured = {
  NEXT_PUBLIC_API_BASE_URL: 'https://configured.example/backend',
  NEXT_PUBLIC_SUPABASE_URL: 'https://configured.example',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_publishable_test_only',
};
const cases = [
  { name: 'LAN HTTP', origin: 'http://192.168.50.20:3000', env: configured,
    api: 'http://192.168.50.20:3000/backend', supabase: 'http://192.168.50.20:3000' },
  { name: 'HTTPS domain', origin: 'https://patron.example', env: configured,
    api: 'https://patron.example/backend', supabase: 'https://patron.example' },
  { name: 'HTTPS explicit port', origin: 'https://patron.example:8443', env: configured,
    api: 'https://patron.example:8443/backend', supabase: 'https://patron.example:8443' },
  { name: 'LAN without configured URLs', origin: 'http://192.168.50.20:3000', env: {},
    api: 'http://192.168.50.20:3000/backend', supabase: 'http://192.168.50.20:3000' },
  { name: 'SSR configured', env: configured,
    api: 'https://configured.example/backend', supabase: 'https://configured.example' },
  { name: 'SSR upstream defaults', env: {},
    api: 'http://localhost:3001', supabase: 'http://localhost:54321' },
  { name: 'Desktop configured', origin: 'http://localhost:3000',
    env: { ...configured, NEXT_PUBLIC_PATRON_LOCAL_MODE: 'true' },
    api: 'https://configured.example/backend', supabase: 'https://configured.example' },
  { name: 'Desktop upstream defaults', origin: 'http://localhost:3000',
    env: { NEXT_PUBLIC_PATRON_LOCAL_MODE: 'true' },
    api: 'http://localhost:3001', supabase: 'http://localhost:54321' },
  { name: 'Non-HTTP desktop URL', origin: 'file:///desktop/index.html', env: {},
    api: 'http://localhost:3001', supabase: 'http://localhost:54321' },
];

async function evaluate(name, scenario, inlinePublicEnv) {
  // Browser bundles freeze NEXT_PUBLIC_* at build time. Exercise that form too.
  const source = inlinePublicEnv
    ? sources[name].replace(/process\.env\.(NEXT_PUBLIC_[A-Z0-9_]+)/g, (_, key) =>
      JSON.stringify(scenario.env[key]) ?? 'undefined')
    : sources[name];
  const globals = inlinePublicEnv ? {} : { process: { env: { ...scenario.env } } };
  if (scenario.origin) globals.window = { location: new URL(scenario.origin) };
  const context = createContext(globals);
  const mod = new SourceTextModule(source, { context, identifier: `${name}.ts` });
  await mod.link(specifier => {
    assert.equal(specifier, '@supabase/supabase-js', 'Unexpected frontend dependency');
    return new SyntheticModule(['createClient'], function () {
      this.setExport('createClient', (url, key) => ({ url, key }));
    }, { context });
  });
  await mod.evaluate();
  return mod.namespace;
}

let checked = 0;
for (const scenario of cases) {
  for (const inlinePublicEnv of [false, true]) {
    const label = `${scenario.name} (${inlinePublicEnv ? 'compiled public env' : 'source env'})`;
    const api = await evaluate('apiBase', scenario, inlinePublicEnv);
    const client = (await evaluate('supabase', scenario, inlinePublicEnv)).supabase;
    assert.equal(api.API_BASE, scenario.api, `${label}: backend base`);
    for (const endpoint of ['/api/health', '/api/documents?name=test%20document']) {
      const actual = api.apiUrl(endpoint);
      assert.equal(actual, `${scenario.api}${endpoint}`, `${label}: API path`);
      assert.ok(['http:', 'https:'].includes(new URL(actual).protocol), `${label}: absolute API URL`);
    }
    assert.equal(client.url, scenario.supabase, `${label}: Supabase base`);
    assert.equal(client.key,
      scenario.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY || 'local-mode-placeholder-key',
      `${label}: public key preserved`);
    checked++;
  }
}
assert.equal(checked, 18, 'Every source and compiled-environment scenario must execute');
console.log(`Web origin verification passed: ${checked} cases (LAN, HTTPS, SSR and desktop).`);
