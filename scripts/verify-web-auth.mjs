#!/usr/bin/env node
// Exercise the real governance hooks against an HTTP server that requires a JWT.
// Only React's lifecycle and the external Supabase session boundary are stubbed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';

const root = process.argv[2];
if (!root) throw new Error('Usage: verify-web-auth.mjs <temporary-patron-checkout>');
const token = 'synthetic-session-for-auth-test';
const requests = [];
const payloads = {
  '/api/config/egress': {
    us_providers: { allowed: true }, privileged_cloud: { allowed: false }, local_model_configured: false,
  },
  '/api/security/mcp-status': {
    gateway: { mode: 'enforce', active: true, last_startup_scan: null },
    audit_summary_24h: { decisions_total: 7, by_action: { audit: 7, human_review: 0, denied: 0 } },
  },
  '/api/packs/updates': { updates: [] },
  '/api/audit/log': { events: [{ id: 1, event_type: 'llm_route' }], next_cursor: null },
};
const server = http.createServer((req, res) => {
  requests.push({ url: req.url, authorization: req.headers.authorization });
  res.setHeader('Content-Type', 'application/json');
  if (req.headers.authorization !== `Bearer ${token}`) {
    res.writeHead(401).end(JSON.stringify({ detail: 'Missing or invalid Authorization header' }));
    return;
  }
  const pathname = new URL(req.url, 'http://fixture').pathname.replace(/^\/backend/, '');
  res.end(JSON.stringify(payloads[pathname] ?? { ok: true }));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/backend`;

async function runtime({ session = token, local = false } = {}) {
  const effects = [];
  const pending = [];
  const state = [];
  let position = 0;
  const context = createContext({
    URL, URLSearchParams, Headers, Response, Request, AbortController,
    process: { env: {} }, console,
    fetch: async (...args) => {
      const promise = fetch(...args);
      pending.push(promise);
      return promise;
    },
    setInterval: () => 0, clearInterval: () => {},
  });
  const modules = new Map();
  const exports = {
    react: {
      useState: initial => {
        const index = position++;
        if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
        return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
      },
      useEffect: fn => effects.push(fn),
      useCallback: fn => fn,
    },
    '@/lib/apiBase': { API_BASE: base, apiUrl: route => `${base}${route}` },
    '@/lib/localMode': { IS_LOCAL_MODE: local, LOCAL_TOKEN: token },
    '@/lib/supabase': {
      supabase: { auth: { getSession: async () => ({ data: { session: session ? { access_token: session } : null } }) } },
    },
  };
  async function load(specifier) {
    if (modules.has(specifier)) return modules.get(specifier);
    if (exports[specifier]) {
      const values = exports[specifier];
      const mod = new SyntheticModule(Object.keys(values), function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      }, { context });
      modules.set(specifier, mod);
      return mod;
    }
    assert.ok(specifier.startsWith('@/'), `Unexpected import: ${specifier}`);
    const file = path.join(root, 'frontend/src', `${specifier.slice(2)}.ts`);
    const mod = new SourceTextModule(stripTypeScriptTypes(fs.readFileSync(file, 'utf8')), { context, identifier: file });
    modules.set(specifier, mod);
    await mod.link(load);
    return mod;
  }
  async function evaluate(specifier) {
    const mod = await load(specifier);
    await mod.evaluate();
    return mod.namespace;
  }
  async function hook(specifier, name, args = []) {
    const mod = await evaluate(specifier);
    position = 0;
    mod[name](...args);
    for (const effect of effects.splice(0)) effect();
    // Allow both session resolution and response JSON consumption to settle.
    for (let i = 0; i < 30; i++) {
      await new Promise(resolve => setTimeout(resolve, 10));
      await Promise.all(pending);
    }
    position = 0;
    return mod[name](...args);
  }
  return { evaluate, hook };
}

let checked = 0;
try {
  for (const [file, name, field] of [
    ['useEgressConfig', 'useEgressConfig', 'config'],
    ['useMcpSecurityStatus', 'useMcpSecurityStatus', 'status'],
    ['useAuditLog', 'useAuditLog', 'events'],
  ]) {
    const rt = await runtime();
    const filter = { event_type: 'all', actor_user_id: '', since: '', until: '', limit: 1, cursor: null };
    const result = await rt.hook(`@/hooks/${file}`, name, file === 'useAuditLog' ? [filter] : []);
    assert.ok(result[field] && (field !== 'events' || result[field].length === 1), `${file}: authenticated response must reach the UI`);
    assert.equal(requests.at(-1).authorization, `Bearer ${token}`, `${file}: JWT must reach the HTTP receiver`);
    checked++;
  }
  const noSession = await runtime({ session: null });
  const absent = await noSession.hook('@/hooks/useEgressConfig', 'useEgressConfig');
  assert.equal(absent.config, null, 'No session must remain unknown, not report a successful posture');
  checked++;

  const rt = await runtime();
  const { authenticatedFetch } = await rt.evaluate('@/lib/authenticatedFetch');
  const response = await authenticatedFetch(`${base}/api/config/egress`, {
    headers: new Headers({ Accept: 'application/json' }),
  });
  assert.equal(response.status, 200, 'Headers instances must retain auth');
  const before = requests.length;
  await assert.rejects(() => authenticatedFetch('https://external.invalid/api/config/egress'), /backend/i);
  await assert.rejects(() => authenticatedFetch(`${base}-external/api/config/egress`), /backend/i);
  assert.equal(requests.length, before, 'Rejected URLs must not receive a token or a request');
  checked += 3;

  const desktop = await runtime({ session: null, local: true });
  const desktopFetch = (await desktop.evaluate('@/lib/authenticatedFetch')).authenticatedFetch;
  assert.equal((await desktopFetch(`${base}/api/config/egress`)).status, 200, 'Desktop local token remains supported');
  checked++;

  const surfaces = [
    'hooks/useEgressConfig.ts', 'hooks/useMcpSecurityStatus.ts', 'hooks/usePackUpdates.ts',
    'hooks/useAuditLog.ts', 'components/audit-chain-panel.tsx', 'components/audit-export-button.tsx',
    'components/merkle-verify-button.tsx', 'app/components/assistant/DeliverableBundleButton.tsx',
  ];
  let calls = 0;
  for (const file of surfaces) {
    const source = fs.readFileSync(path.join(root, 'frontend/src', file), 'utf8');
    assert.equal(/\bfetch\s*\(/.test(source), false, `${file}: no unauthenticated fetch may remain`);
    const count = [...source.matchAll(/\bauthenticatedFetch\s*\(/g)].length;
    assert.ok(count > 0, `${file}: must exercise the shared authenticated path`);
    calls += count;
  }
  assert.equal(calls, 10, 'All ten governance HTTP call sites must be covered');
  console.log(`Web auth verification passed: ${checked} behavioral cases and ${calls} governance call sites.`);
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
