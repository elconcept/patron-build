'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { patchBuiltUi } = require('./ui.cjs');
const retired = [
  ['anthropic/claude-opus-5.5', 'Claude Opus 5.5'], ['anthropic/claude-sonnet-5.5', 'Claude Sonnet 5.5'],
  ['google/gemini-3-flash-preview', 'Gemini 3 Flash'], ['qwen/qwen3.6-flash', 'Qwen 3.6 Flash'], ['mistralai/mistral-medium-3-5', 'Mistral Medium 3.5'],
];
const router = retired.map(([id, label]) => `{id:"openrouter/${id}",label:"${label}",group:"OpenRouter"}`).join(',');
const pristine = `let models=[${router},{id:"gemini-3.1-pro-preview",label:"Gemini 3.1 Pro (wlasny klucz Google)",group:"Google"},{id:"gemini-3-flash-preview",label:"Gemini 3 Flash (wlasny klucz Google)",group:"Google"},{id:"gpt-5.5",label:"GPT-5.5 (wlasny klucz OpenAI)",group:"OpenAI"},{id:"gpt-5.4-mini",label:"GPT-5.4 Mini (wlasny klucz OpenAI)",group:"OpenAI"}],defaultModel="openrouter/google/gemini-3-flash-preview",allowed=new Set(models.map(x=>x.id)),aliases={"claude-opus-4-8":"claude-opus-5-5","openrouter/anthropic/claude-opus-4.8":"openrouter/anthropic/claude-opus-5.5","openrouter/anthropic/claude-sonnet-4.6":"openrouter/anthropic/claude-sonnet-5.5"};return {models,defaultModel,aliases};`;

test('current and previously maintained pickers converge on four Business choices and Free LLM', async () => {
  const oldMaintenance = await import('../../scripts/windows-maintenance.mjs');
  for (const before of [pristine, oldMaintenance.patchBuiltUi(pristine)]) {
    const after = patchBuiltUi(before), view = Function(after)();
    assert.deepEqual(view.models.filter(x => x.group === 'OpenAI').map(x => x.id), ['gpt-business', 'gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6-astra']);
    assert.deepEqual(view.models.filter(x => x.group === 'OpenRouter').map(x => [x.id, x.label]), [['openrouter/patron-free-llm', 'Free LLM']]);
    assert.equal(view.defaultModel, 'gpt-business');
    assert.equal(view.aliases['gemini-3-flash-preview'], 'gemini-4-hydrogen');
    for (const [id] of retired) assert.equal(view.aliases['openrouter/' + id], 'openrouter/patron-free-llm');
    assert.equal(patchBuiltUi(after), after);
    assert.ok(view.models.some(x => x.id === 'gemini-4-carbon'));
  }
});

test('unknown catalogue structure fails visibly and leaves unrelated compiled text alone', () => {
  assert.throws(() => patchBuiltUi(pristine.replace('GPT-5.5 (wlasny klucz OpenAI)', 'upstream changed label')), /incompatible|differs/);
  assert.equal(patchBuiltUi('const futureUpstreamFeature = true;'), 'const futureUpstreamFeature = true;');
});
module.exports = { pristine };
