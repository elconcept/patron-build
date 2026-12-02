import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
import catalog from '../overlay/windows/catalog.cjs';

const root = process.argv[2];
if (!root) throw new Error('Usage: node --experimental-vm-modules verify-business-catalog.mjs UPSTREAM_DIR');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
async function evaluate(ts, imports = {}) {
  const module = new vm.SourceTextModule(stripTypeScriptTypes(ts));
  await module.link(name => {
    assert.ok(Object.hasOwn(imports, name), `unexpected dependency: ${name}`);
    const values = imports[name];
    return new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    });
  });
  await module.evaluate();
  return module.namespace;
}
const { models, defaultModel, helperModel, aliases } = catalog;
const be = await evaluate(read('backend/src/lib/llm/models.ts'));
const fe = read('frontend/src/app/components/assistant/ModelToggle.tsx');
const picker = await evaluate(fe.slice(fe.indexOf('export type ModelGroup'), fe.indexOf('interface Props')));
const availability = await evaluate(read('frontend/src/app/lib/modelAvailability.ts'), {
  '../components/assistant/ModelToggle': { MODELS: picker.MODELS },
});

assert.deepEqual(models.filter(m => m.picker).map(m => [m.id, m.label]), [
  ['auto/subscription', 'Automatyczny (abonamenty)'], ['auto/gpt', 'GPT'],
  ['auto/claude-sonnet', 'Claude'], ['auto/gemini', 'Gemini'], ['auto/best-free', 'OpenLLM'],
]);
assert.equal(be.DEFAULT_MAIN_MODEL, 'auto/subscription');
assert.equal(picker.DEFAULT_MODEL_ID, be.DEFAULT_MAIN_MODEL);
assert.equal(be.DEFAULT_TITLE_MODEL, 'auto/best-free');
assert.equal(be.DEFAULT_TABULAR_MODEL, be.DEFAULT_TITLE_MODEL);
assert.deepEqual(Object.fromEntries(picker.MODELS.map(m => [m.id, m.label])), Object.fromEntries(models.map(m => [m.id, m.label])));
assert.deepEqual(Array.from(picker.MAIN_MODELS, m => m.id), models.filter(m => m.picker).map(m => m.id));
assert.match(fe, /const items = MAIN_MODELS\.filter\(/);
assert.deepEqual({ ...be.LEGACY_MODEL_ALIASES }, aliases);
assert.deepEqual({ ...picker.LEGACY_MODEL_ALIASES }, aliases);
for (const [old, current] of Object.entries(aliases)) {
  assert.ok(!Object.hasOwn(aliases, current), `chained alias ${old}`);
  assert.equal(be.resolveModel(old, 'BAD'), current, old);
  assert.equal(picker.dozwolonyModel(old), current, old);
}
for (const { id, provider, transport } of models) {
  assert.equal(be.resolveModel(id, 'BAD'), id);
  assert.equal(picker.dozwolonyModel(id), id);
  assert.equal(be.providerForModel(id), provider, id);
  assert.equal(be.transportForModel(id), transport, id);
  assert.equal(availability.getModelProvider(id), provider, id);
  for (const key of ['openai', 'claude', 'gemini', 'openrouter']) {
    assert.equal(availability.isModelAvailable(id, { [key]: { configured: true } }), key === provider, id);
  }
  assert.equal(availability.isModelAvailable(id, {}), false);
}
for (const id of ['unlisted', 'openrouter/vendor/unlisted', 'constructor', '__proto__']) {
  assert.equal(be.resolveModel(id, 'BAD'), 'BAD');
  assert.equal(picker.dozwolonyModel(id), null);
}
const local = 'ollama/local:latest';
assert.equal(be.resolveModel(local, 'BAD'), local);
assert.equal(picker.dozwolonyModel(local), local);
assert.equal(availability.isModelAvailable(local, {}), true);

const account = 'frontend/src/app/(pages)/account/models/page.tsx';
assert.match(read(account), /const selected = MODELS\.find\(/);
assert.match(read(account), /const items = MODELS\.filter\(/);
for (const file of [account, 'frontend/src/contexts/UserProfileContext.tsx',
  'frontend/src/app/components/tabular/TRChatPanel.tsx', 'frontend/src/app/components/tabular/TabularReviewView.tsx']) {
  assert.ok(read(file).includes(JSON.stringify(helperModel)), file);
}
for (const file of ['backend/schema.sql', 'backend/src/lib/db/schema.sqlite.ts']) {
  assert.ok(read(file).includes(`tabular_model text not null default '${helperModel}'`), file);
}
assert.match(read('backend/src/lib/db/sqlite-connection.ts'), /values \(\?, \?, \?, 'Free', 0, \?, 'auto\/best-free'/);
assert.match(read('backend/src/routes/user.ts'), /user_id: userId,\s*tabular_model: DEFAULT_TABULAR_MODEL,/);
for (const locale of ['pl', 'en', 'de', 'es', 'fr', 'it', 'pt']) {
  assert.match(read(`frontend/src/i18n/${locale}.ts`), /keysTitleGenHint: "[^"\n]*OpenLLM/);
}

let keys = {};
const settings = await evaluate(read('backend/src/lib/userSettings.ts'), {
  './supabase': { createServerSupabase() { throw new Error('expected fixture database'); } },
  './llm': be, './userApiKeys': { getUserApiKeys: async () => keys },
});
for (const provider of ['openai', 'gemini', 'claude', 'openrouter', null]) {
  keys = provider ? { [provider]: 'synthetic' } : {};
  for (const [saved, expected] of [[null, helperModel], ['unlisted', helperModel], ['openrouter/patron-free-llm', helperModel],
    ['gemini-4-hydrogen', 'auto/gemini'], ['gpt-6-astra-xhigh', 'auto/gpt'], [defaultModel, defaultModel], [local, local]]) {
    const query = { select() { return this; }, eq() { return this; }, async single() { return { data: { tabular_model: saved } }; } };
    const result = await settings.getUserModelSettings('fixture', { from: () => query });
    assert.equal(result.title_model, helperModel);
    assert.equal(result.tabular_model, expected);
    assert.deepEqual(result.api_keys, keys);
  }
}
console.log(`Verified ${models.length} cloud routes, five logical picker labels, ${Object.keys(aliases).length} flat migrations, provider keys, local Ollama and auxiliary preferences.`);
