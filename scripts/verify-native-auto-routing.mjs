// Predependency gate: execute real Responses/Chat Completions HTTP from the
// generated public dispatcher. Native SDK/local paths must not be used here.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
const root = process.argv[2];
if (!root) throw Error('Usage: node --experimental-vm-modules verify-native-auto-routing.mjs UPSTREAM_DIR');
const calls = [];
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const chunk of req) body += chunk;
  calls.push({ url: req.url, authorization: req.headers.authorization, body: JSON.parse(body) });
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(req.url.endsWith('/responses') ? { output_text: 'ok' } : { choices: [{ message: { content: 'ok' } }] }));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const env = { OPENAI_API_KEY: 'synthetic-gpt', GEMINI_API_KEY: 'synthetic-gemini', OPENROUTER_API_KEY: 'synthetic-or',
  OPENAI_BASE_URL: origin + '/gpt/v1', GOOGLE_GEMINI_BASE_URL: origin + '/gemini/v1beta/', OPENROUTER_BASE_URL: origin + '/or/v1' };
const context = vm.createContext({ process: { env }, console, URL, Headers, Response, TextDecoder, AbortController, setTimeout, clearTimeout,
  fetch(url, init) { assert.equal(new URL(url).origin, origin, 'request escaped the configured test gateway'); return fetch(url, init); } });
const modules = new Map();
function synthetic(id, exports) {
  if (modules.has(id)) return modules.get(id);
  const mod = new vm.SyntheticModule(Object.keys(exports), function () { for (const [k,v] of Object.entries(exports)) this.setExport(k,v); }, { context });
  modules.set(id, mod); return mod;
}
async function load(file) {
  if (modules.has(file)) return modules.get(file);
  const mod = new vm.SourceTextModule(stripTypeScriptTypes(fs.readFileSync(file, 'utf8')), { context, identifier: file });
  modules.set(file, mod);
  await mod.link(async (specifier, referring) => {
    const unexpected = () => { throw Error('Unexpected native SDK or local transport for native Auto'); };
    if (specifier === '@anthropic-ai/sdk') return synthetic(specifier, { default: class { constructor() { unexpected(); } } });
    if (specifier === '@google/genai') return synthetic(specifier, { GoogleGenAI: class { constructor() { unexpected(); } } });
    if (specifier === './ollama') return synthetic(specifier, { streamOllama: unexpected, completeOllamaText: unexpected });
    assert.ok(specifier.startsWith('.'), 'unexpected source dependency: ' + specifier);
    return load(path.resolve(path.dirname(referring.identifier), specifier + '.ts'));
  });
  return mod;
}
try {
  const module = await load(path.join(root, 'backend/src/lib/llm/index.ts')); await module.evaluate();
  const expected = {
    'auto/gpt': ['/gpt/v1/responses', 'synthetic-gpt'],
    'auto/gemini': ['/gemini/v1/responses', 'synthetic-gemini'],
    'auto/subscription': ['/or/v1/chat/completions', 'synthetic-or'],
    'auto/best-free': ['/or/v1/chat/completions', 'synthetic-or'],
  };
  for (const [input, model] of Object.entries({ 'auto/gpt':'auto/gpt', 'auto/gemini':'auto/gemini', 'auto/subscription':'auto/subscription', 'auto/best-free':'auto/best-free',
    'patron-gpt':'auto/gpt', 'patron-gpt-deep':'auto/gpt', 'patron-gemini':'auto/gemini', 'auto/thrifty':'auto/subscription', 'patron-helper':'auto/best-free', 'openrouter/auto/best-free':'auto/best-free' })) {
    assert.equal(await module.namespace.completeText({ model: input, user: 'synthetic ping' }), 'ok');
    const call = calls.at(-1), [url,key] = expected[model];
    assert.equal(call.url, url); assert.equal(call.body.model, model); assert.equal(call.authorization, 'Bearer ' + key);
    assert.equal(call.body.reasoning?.effort, undefined); assert.equal(call.body.reasoning_effort, undefined);
  }
  await module.namespace.completeText({ model: 'auto/gemini', user: 'ping', apiKeys: { gemini: 'own-gemini', openai: 'wrong-gpt' } });
  assert.equal(calls.at(-1).authorization, 'Bearer own-gemini');
  const count = calls.length;
  env.GEMINI_API_KEY = '';
  await assert.rejects(module.namespace.completeText({ model: 'auto/gemini', user: 'ping', apiKeys: { openai: 'wrong-gpt' } }), /GEMINI_API_KEY/);
  env.GEMINI_API_KEY = 'synthetic-gemini'; env.GOOGLE_GEMINI_BASE_URL = '';
  await assert.rejects(module.namespace.completeText({ model: 'auto/gemini', user: 'ping' }), /Gemini.*gateway/);
  assert.equal(calls.length, count, 'missing Gemini configuration must fail before network');
  console.log('Native Auto HTTP routing verified: separate credential families, gateway bases, exact wire IDs and historical migrations.');
} finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
