import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

const root = process.argv[2];
if (!root) throw Error('Usage: node --experimental-vm-modules verify-auto-catalog.mjs UPSTREAM_DIR');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
async function evaluate(source, link = () => { throw Error('Unexpected dependency'); }) {
  const module = new vm.SourceTextModule(stripTypeScriptTypes(source));
  await module.link(link); await module.evaluate(); return module.namespace;
}
const catalog = await evaluate(read('backend/src/lib/llm/models.ts'));
const pickerSource = read('frontend/src/app/components/assistant/ModelToggle.tsx');
const picker = await evaluate(pickerSource.slice(pickerSource.indexOf('export type ModelGroup'), pickerSource.indexOf('interface Props')));
const choices = [
  ['openrouter/auto/subscription', 'Automatyczny (abonamenty)', 'openrouter', 'auto/subscription'],
  ['auto/gpt', 'GPT', 'openai', 'auto/gpt'],
  ['auto/claude-sonnet', 'Claude Sonnet', 'claude', 'auto/claude-sonnet'],
  ['auto/gemini', 'Gemini', 'gemini', 'auto/gemini'],
  ['openrouter/auto/best-free', 'OpenLLM', 'openrouter', 'auto/best-free'],
];
assert.deepEqual(Array.from(picker.MODELS, x => [x.id, x.label]), choices.map(x => x.slice(0, 2)));
assert.equal(picker.DEFAULT_MODEL_ID, 'openrouter/auto/subscription');
assert.equal(catalog.DEFAULT_MAIN_MODEL, 'openrouter/auto/subscription');
assert.equal(catalog.DEFAULT_TITLE_MODEL, 'openrouter/auto/best-free');
assert.equal(catalog.DEFAULT_TABULAR_MODEL, 'openrouter/auto/best-free');
for (const [id, , provider, wire] of choices) {
  assert.equal(picker.dozwolonyModel(id), id);
  assert.equal(catalog.resolveModel(id, 'BAD'), id);
  assert.equal(catalog.providerForModel(id), provider);
  assert.equal(catalog.openRouterModelId(id), wire);
}
for (const [family, route] of [['OPENAI', 'auto/gpt'], ['CLAUDE', 'auto/claude-sonnet'], ['GEMINI', 'auto/gemini']]) {
  for (const tier of ['MAIN', 'MID', 'LOW']) assert.deepEqual(Array.from(catalog[family + '_' + tier + '_MODELS']), [route]);
}
const saved = {
  'openrouter/auto/thrifty': 'openrouter/auto/subscription',
  'gpt-business': 'auto/gpt', 'gpt-smart': 'auto/gpt', 'gpt-6.2-sol': 'auto/gpt',
  'gpt-6.2-astra': 'auto/gpt', 'gpt-6-luna': 'auto/gpt', 'gpt-5.5': 'auto/gpt',
  'gpt-6.2-astra-medium': 'auto/gpt', 'gpt-6-astra-xhigh': 'auto/gpt',
  'claude-fable-5-1': 'auto/claude-sonnet', 'claude-opus-5-5': 'auto/claude-sonnet',
  'claude-sonnet-4-6': 'auto/claude-sonnet', 'gemini-4-hydrogen': 'auto/gemini',
  'gemini-4-argon': 'auto/gemini', 'gemini-3-flash-preview': 'auto/gemini',
  'openrouter/patron-free-llm': 'openrouter/auto/best-free',
  'openrouter/anthropic/claude-opus-4.8': 'openrouter/auto/best-free',
};
for (const [old, route] of Object.entries(saved)) {
  assert.equal(catalog.resolveModel(old, 'BAD'), route, old);
  assert.equal(picker.dozwolonyModel(old), route, old);
}
for (const [old, route] of Object.entries(catalog.LEGACY_MODEL_ALIASES)) {
  assert.equal(picker.dozwolonyModel(old), route, old);
  assert.equal(catalog.providerForModel(old), catalog.providerForModel(route), old);
  assert.ok(!(route in catalog.LEGACY_MODEL_ALIASES), 'alias chain: ' + old);
}
for (const id of ['gpt-6-pro', 'gpt-5.6-pro', 'ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M', 'auto/not-a-channel']) {
  assert.equal(picker.dozwolonyModel(id), null);
}
const availability = await evaluate(read('frontend/src/app/lib/modelAvailability.ts'), () => new vm.SyntheticModule(['MODELS'], function () { this.setExport('MODELS', picker.MODELS); }));
for (const [id, , provider] of choices) {
  assert.equal(availability.getModelProvider(id), provider);
  assert.equal(availability.isModelAvailable(id, { [provider]: { configured: true } }), true);
  assert.equal(availability.isModelAvailable(id, { [provider]: { configured: false } }), false);
}
const pricing = await evaluate(read('backend/src/lib/llm/pricing.ts'), () => new vm.SyntheticModule(['OPENROUTER_PREFIX'], function () { this.setExport('OPENROUTER_PREFIX', catalog.OPENROUTER_PREFIX); }));
for (const [id] of choices) {
  assert.equal(pricing.resolveCost(id, 1000, 1000, null).unpriced, true, 'Auto route must not inherit a guessed fixed model price: ' + id);
  assert.equal(pricing.resolveCost(id, 1000, 1000, 0.123).costUsd, 0.123);
}
let keys = {};
const settings = await evaluate(read('backend/src/lib/userSettings.ts'), specifier => {
  if (specifier === './llm') return new vm.SyntheticModule(['resolveModel', 'DEFAULT_TITLE_MODEL', 'DEFAULT_TABULAR_MODEL'], function () {
    for (const name of ['resolveModel', 'DEFAULT_TITLE_MODEL', 'DEFAULT_TABULAR_MODEL']) this.setExport(name, catalog[name]);
  });
  if (specifier === './supabase') return new vm.SyntheticModule(['createServerSupabase'], function () { this.setExport('createServerSupabase', () => { throw Error('Database fixture required'); }); });
  if (specifier === './userApiKeys') return new vm.SyntheticModule(['getUserApiKeys'], function () { this.setExport('getUserApiKeys', async () => keys); });
  throw Error('Unexpected settings dependency: ' + specifier);
});
for (const current of [{}, { openai: 'synthetic' }, { claude: 'synthetic', gemini: 'synthetic' }]) {
  keys = current;
  for (const [preference, expected] of [[null, 'openrouter/auto/best-free'], ['gemini-4-hydrogen', 'auto/gemini'], ['auto/gpt', 'auto/gpt']]) {
    const query = { select() { return this; }, eq() { return this; }, async single() { return { data: { tabular_model: preference } }; } };
    const result = await settings.getUserModelSettings('synthetic-user', { from() { return query; } });
    assert.equal(result.title_model, 'openrouter/auto/best-free');
    assert.equal(result.tabular_model, expected);
  }
}
console.log('Native Auto catalog verified: five choices, exact wire channels, family key gates, flat saved-choice migration, honest cost handling, and auxiliary preference behavior.');
