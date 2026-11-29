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
const openai = ['gpt-business', 'gpt-6.2-astra-low', 'gpt-6.2-astra-medium', 'gpt-6.2-astra-high', 'gpt-6.2-astra-xhigh', 'gpt-6-astra-low', 'gpt-6-astra-medium', 'gpt-6-astra-high', 'gpt-6-astra-xhigh'];
assert.deepEqual(Array.from(catalogue.OPENAI_MAIN_MODELS), openai);
assert.deepEqual(Array.from(catalogue.OPENAI_MID_MODELS), ['gpt-6-astra-medium']);
assert.deepEqual(Array.from(catalogue.OPENAI_LOW_MODELS), ['gpt-6-astra-low']);
assert.deepEqual(Array.from(catalogue.CLAUDE_MAIN_MODELS), ['claude-fable-5-1', 'claude-opus-5-5', 'claude-sonnet-5-5']);
assert.equal(catalogue.DEFAULT_MAIN_MODEL, 'gpt-business');
for (const id of openai) {
  assert.equal(catalogue.resolveModel(id, 'BAD'), id);
  assert.equal(catalogue.providerForModel(id), 'openai');
  assert.ok(frontend.includes(`id: "${id}"`));
}
// Flat migration table: every retired id points straight at its final successor.
const migrations = {
  'gpt-6.2-astra': 'gpt-6.2-astra-medium',
  'gpt-6-astra': 'gpt-6-astra-medium',
  'gpt-6.2-sol': 'gpt-6.2-astra-low',
  'gpt-6-luna': 'gpt-6-astra-low',
  'gpt-5.5': 'gpt-6.2-astra-medium',
  'gpt-5.4-mini': 'gpt-6-astra-medium',
  'gpt-5.4-nano': 'gpt-6-astra-low',
};
for (const [old, current] of Object.entries(migrations)) {
  assert.equal(catalogue.resolveModel(old, 'BAD'), current);
  assert.equal(catalogue.LEGACY_MODEL_ALIASES[old], current);
}
// Both mirrors carry every migration, including the title-tier nano id.
const migrationEntries = Object.entries(migrations);
for (const [old, current] of migrationEntries) {
  assert.ok(frontend.includes(`"${old}": "${current}"`), old);
}
for (const [old, current] of Object.entries(catalogue.LEGACY_MODEL_ALIASES)) {
  assert.ok(!(current in catalogue.LEGACY_MODEL_ALIASES), `alias chain: ${old} -> ${current}`);
}
// Every selectable id must have a cost-table entry; effort Combos inherit the
// base model's price and must not report "unpriced" in the cost panel.
const pricing = new vm.SourceTextModule(stripTypeScriptTypes(
  fs.readFileSync(path.join(root, 'backend/src/lib/llm/pricing.ts'), 'utf8')));
await pricing.link(specifier => {
  if (specifier !== './models') throw new Error('Unexpected pricing dependency: ' + specifier);
  return new vm.SyntheticModule(['OPENROUTER_PREFIX'], function () {
    this.setExport('OPENROUTER_PREFIX', catalogue.OPENROUTER_PREFIX);
  });
});
await pricing.evaluate();
for (const id of [...openai, 'claude-fable-5-1']) {
  const cost = pricing.namespace.resolveCost(id, 1000, 1000, null);
  assert.equal(cost.unpriced, false, `missing price for ${id}`);
  assert.ok(cost.costUsd > 0, `zero price for ${id}`);
}
for (const [base, tiers] of [['gpt-6.2-astra', ['low', 'medium', 'high', 'xhigh']], ['gpt-6-astra', ['low', 'medium', 'high', 'xhigh']]]) {
  const expected = pricing.namespace.resolveCost(base, 1000, 1000, null).costUsd;
  for (const tier of tiers) assert.equal(pricing.namespace.resolveCost(`${base}-${tier}`, 1000, 1000, null).costUsd, expected);
}
assert.equal(pricing.namespace.resolveCost('claude-fable-5-1', 1000, 1000, null).costUsd,
  pricing.namespace.resolveCost('claude-opus-5-5', 1000, 1000, null).costUsd);
const free = 'openrouter/patron-free-llm';
const options = [...frontend.matchAll(/\bid: "([^"]+)"/g)].map(m => m[1]);
assert.deepEqual(options.filter(id => id.startsWith('openrouter/')), [free]);
assert.ok(frontend.includes('label: "OpenLLM"'));
assert.ok(frontend.includes('label: "ChatGPT Business auto"'));
assert.ok(frontend.includes('group: "OpenRouter"'));
assert.ok(!frontend.includes('{group === "OpenRouter" ? "OpenLLM" : group}'));
assert.ok(!options.some(id => /bielik/i.test(id)));
assert.ok(!options.some(id => /^gpt-/i.test(id) && /(?:^|[-/])pro(?:$|[-/])/i.test(id)));
assert.ok(![...frontend.matchAll(/\blabel: "([^"]+)"/g)].some(match => /[()]/.test(match[1])));
assert.equal(catalogue.openRouterModelId(free), 'patron-free-llm');
for (const old of ['anthropic/claude-opus-5.5', 'anthropic/claude-sonnet-5.5', 'google/gemini-3-flash-preview', 'qwen/qwen3.6-flash', 'mistralai/mistral-medium-3-5', 'anthropic/claude-opus-4.8', 'anthropic/claude-sonnet-4.6']) {
  assert.equal(catalogue.resolveModel('openrouter/' + old, 'BAD'), free);
  assert.ok(frontend.includes(`"openrouter/${old}": "${free}"`));
}
// Evaluate the picker data and resolver, not React rendering or text labels alone.
const pickerSource = frontend.slice(frontend.indexOf('export type ModelGroup'), frontend.indexOf('interface Props'));
const picker = new vm.SourceTextModule(stripTypeScriptTypes(pickerSource));
await picker.link(() => { throw new Error('Unexpected picker data dependency'); });
await picker.evaluate();
assert.equal(picker.namespace.dozwolonyModel(free), free);
assert.equal(picker.namespace.dozwolonyModel('ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M'), null);
assert.equal(picker.namespace.dozwolonyModel('gpt-6-pro'), null);
assert.equal(picker.namespace.dozwolonyModel('gpt-5.6-pro'), null);
for (const id of openai) assert.equal(picker.namespace.dozwolonyModel(id), id);
// The picker's OpenAI group is exactly the backend list, in the same order.
const pickerOpenAI = picker.namespace.MODELS.filter(option => option.group === 'OpenAI').map(option => option.id);
assert.deepEqual(Array.from(pickerOpenAI), openai);
for (const [old, current] of migrationEntries) {
  assert.equal(picker.namespace.dozwolonyModel(old), current, old);
}

assert.equal(catalogue.DEFAULT_TITLE_MODEL, free);
assert.equal(catalogue.DEFAULT_TABULAR_MODEL, free);
assert.equal(catalogue.providerForModel(catalogue.DEFAULT_TITLE_MODEL), 'openrouter');
for (const relative of [
  'frontend/src/contexts/UserProfileContext.tsx',
  'frontend/src/app/components/tabular/TRChatPanel.tsx',
  'frontend/src/app/components/tabular/TabularReviewView.tsx',
  'frontend/src/app/(pages)/account/models/page.tsx',
]) assert.ok(fs.readFileSync(path.join(root, relative), 'utf8').includes(`"${free}"`), relative);
const account = fs.readFileSync(path.join(root, 'frontend/src/app/(pages)/account/models/page.tsx'), 'utf8');
assert.match(account, /const groups:[\s\S]*?\[\s*"OpenRouter",/);
assert.ok(!account.includes('{group === "OpenRouter" ? "OpenLLM" : group}'));
for (const locale of ['pl', 'en', 'de', 'es', 'fr', 'it', 'pt']) {
  const dictionary = fs.readFileSync(path.join(root, `frontend/src/i18n/${locale}.ts`), 'utf8');
  assert.match(dictionary, /openrouterKeyLabel: "OpenRouter[^"\r\n]*"/);
  assert.match(dictionary, /keysTitleGenHint: "[^"\r\n]*OpenLLM[^"\r\n]*"/);
}
for (const relative of ['backend/schema.sql', 'backend/src/lib/db/schema.sqlite.ts']) {
  const schema = fs.readFileSync(path.join(root, relative), 'utf8');
  assert.match(schema, /tabular_model text not null default 'openrouter\/patron-free-llm'/);
}
assert.match(fs.readFileSync(path.join(root, 'backend/src/routes/user.ts'), 'utf8'),
  /user_id: userId,\s*tabular_model: DEFAULT_TABULAR_MODEL,\s*tier: "Free"/);

const availability = new vm.SourceTextModule(stripTypeScriptTypes(
  fs.readFileSync(path.join(root, 'frontend/src/app/lib/modelAvailability.ts'), 'utf8')));
await availability.link(specifier => {
  if (!specifier.endsWith('/ModelToggle')) throw new Error('Unexpected availability dependency: ' + specifier);
  return new vm.SyntheticModule(['MODELS'], function () { this.setExport('MODELS', picker.namespace.MODELS); });
});
await availability.evaluate();
assert.equal(availability.namespace.providerLabel('openrouter'), 'OpenRouter');
assert.equal(availability.namespace.providerLabel('claude'), 'Anthropic (Claude)');
assert.equal(availability.namespace.providerLabel('gemini'), 'Google (Gemini)');
assert.equal(availability.namespace.getModelProvider(free), 'openrouter');
assert.equal(availability.namespace.isModelAvailable(free, { openrouter: { configured: true } }), true);
assert.equal(availability.namespace.isModelAvailable(free, { openrouter: { configured: false } }), false);

// Regression: other operator/user keys must not silently choose a title provider.
let currentKeys = {};
const settings = new vm.SourceTextModule(stripTypeScriptTypes(
  fs.readFileSync(path.join(root, 'backend/src/lib/userSettings.ts'), 'utf8')));
await settings.link(specifier => {
  if (specifier === './llm') {
    const names = ['resolveModel', 'DEFAULT_TITLE_MODEL', 'DEFAULT_TABULAR_MODEL'];
    return new vm.SyntheticModule(names, function () { for (const name of names) this.setExport(name, catalogue[name]); });
  }
  if (specifier === './supabase') return new vm.SyntheticModule(['createServerSupabase'], function () {
    this.setExport('createServerSupabase', () => { throw new Error('Test must supply a database fixture'); });
  });
  if (specifier === './userApiKeys') return new vm.SyntheticModule(['getUserApiKeys'], function () {
    this.setExport('getUserApiKeys', async () => currentKeys);
  });
  throw new Error('Unexpected settings dependency: ' + specifier);
});
await settings.evaluate();
let cases = 0;
for (const keys of [{}, { openai: 'synthetic' }, { claude: 'synthetic' }, { gemini: 'synthetic' },
  { openai: 'synthetic', claude: 'synthetic', gemini: 'synthetic', openrouter: 'synthetic' }]) {
  currentKeys = keys;
  for (const saved of [null, free, 'gemini-4-hydrogen', 'claude-sonnet-5-5']) {
    const query = { select() { return this; }, eq() { return this; }, async single() { return { data: { tabular_model: saved } }; } };
    const result = await settings.namespace.getUserModelSettings('synthetic-user', { from() { return query; } });
    assert.equal(result.title_model, free);
    assert.equal(result.tabular_model, saved ?? free);
    assert.deepEqual(result.api_keys, keys);
    cases++;
  }
}
console.log(`Business catalogue verified: ${openai.length} OpenAI choices, Claude Fable 5.1, flat legacy migrations, OpenLLM labels/defaults, no Bielik/Pro, stable transport IDs and ${cases} key/preference cases.`);
