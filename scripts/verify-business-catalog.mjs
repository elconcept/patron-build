import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
const root = process.argv[2];
if (!root) throw new Error('Usage: node --experimental-vm-modules verify-business-catalog.mjs UPSTREAM_DIR');
const backend = fs.readFileSync(path.join(root, 'backend/src/lib/llm/models.ts'), 'utf8');
const frontend = fs.readFileSync(path.join(root, 'frontend/src/app/components/assistant/ModelToggle.tsx'), 'utf8');
const model = new vm.SourceTextModule(stripTypeScriptTypes(backend));
await model.link(() => { throw new Error('Unexpected model module dependency'); });
await model.evaluate();
const catalogue = model.namespace;
const openai = ['gpt-business', 'gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6-astra'];
assert.deepEqual(Array.from(catalogue.OPENAI_MAIN_MODELS), openai);
assert.equal(catalogue.DEFAULT_MAIN_MODEL, 'gpt-business');
for (const id of openai) {
  assert.equal(catalogue.resolveModel(id, 'BAD'), id);
  assert.equal(catalogue.providerForModel(id), 'openai');
  assert.ok(frontend.includes(`id: "${id}"`));
}
const free = 'openrouter/patron-free-llm';
const options = [...frontend.matchAll(/\bid: "([^"]+)"/g)].map(m => m[1]);
assert.deepEqual(options.filter(id => id.startsWith('openrouter/')), [free]);
assert.ok(frontend.includes('label: "Free LLM"'));
assert.ok(frontend.includes('Codex → GPT Web'));
assert.equal(catalogue.openRouterModelId(free), 'patron-free-llm');
for (const old of ['anthropic/claude-opus-5.5', 'anthropic/claude-sonnet-5.5', 'google/gemini-3-flash-preview', 'qwen/qwen3.6-flash', 'mistralai/mistral-medium-3-5', 'anthropic/claude-opus-4.8', 'anthropic/claude-sonnet-4.6']) {
  assert.equal(catalogue.resolveModel('openrouter/' + old, 'BAD'), free);
  assert.ok(frontend.includes(`"openrouter/${old}": "${free}"`));
}
console.log('Business/free catalogue verified: explicit gateway alias, exact choices, provider classification, single free-only picker and same-provider migrations.');
