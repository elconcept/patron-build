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

test('current and previously maintained pickers resolve five native channels without synthesizing effort', async () => {
  const oldMaintenance = await import('../../scripts/windows-maintenance.mjs');
  for (const before of [pristine, oldMaintenance.patchBuiltUi(pristine)]) {
    const after = patchBuiltUi(before), view = Function(after)();
    assert.deepEqual(view.models.map(x => [x.id, x.label]), [
      ['openrouter/auto/subscription', 'Automatyczny (abonamenty)'], ['auto/gpt', 'GPT'],
      ['auto/claude-sonnet', 'Claude Sonnet'], ['auto/gemini', 'Gemini'],
      ['openrouter/auto/best-free', 'OpenLLM'],
    ]);
    assert.equal(view.defaultModel, 'openrouter/auto/subscription');
    assert.equal(view.aliases['gemini-3-flash-preview'], 'auto/gemini');
    assert.equal(view.aliases['gpt-6-luna'], 'auto/gpt');
    assert.equal(view.aliases['openrouter/auto/thrifty'], 'openrouter/auto/subscription');
    for (const [id] of retired) assert.equal(view.aliases['openrouter/' + id], 'openrouter/auto/best-free');
    assert.equal(patchBuiltUi(after), after);
    assert.equal(view.models.filter(x => x.group === 'Google').length, 1);
  }
});
test('a saved previous Automatic channel migrates to the subscription-only choice', () => {
  const previous = patchBuiltUi(pristine)
    .replace('{id:"openrouter/auto/subscription",label:"Automatyczny (abonamenty)"', '{id:"openrouter/auto/thrifty",label:"Automatyczny"')
    .replace('defaultModel="openrouter/auto/subscription"', 'defaultModel="openrouter/auto/thrifty"');
  const view = Function(patchBuiltUi(previous))();
  assert.equal(view.defaultModel, 'openrouter/auto/subscription');
  assert.equal(view.models[0].label, 'Automatyczny (abonamenty)');
});

test('unknown catalogue structure fails visibly and leaves unrelated compiled text alone', () => {
  assert.throws(() => patchBuiltUi(pristine.replace('GPT-5.5 (wlasny klucz OpenAI)', 'upstream changed label')), /incompatible|differs/);
  assert.equal(patchBuiltUi('const futureUpstreamFeature = true;'), 'const futureUpstreamFeature = true;');
});
test('tabular defaults expose the free channel in the account menu', () => {
  const source = 'return {tabularModel:"gemini-4-hydrogen",groups:["Anthropic","Google","OpenAI"]};';
  const view = Function(patchBuiltUi(source))();
  assert.equal(view.tabularModel, 'openrouter/auto/best-free');
  assert.ok(view.groups.includes('OpenRouter'));
});
test('project document chat forwards its existing error text to AssistantMessage', () => {
  const source = 'return {content:msg.content??"",events:msg.events,isStreaming:false,isError:!!msg.error,annotations:msg.annotations,mcpCitations:msg.mcpCitations};';
  const after = patchBuiltUi(source);
  const message = { error: 'Existing project guard explanation' };
  const props = Function('msg', after)(message);
  assert.equal(props.errorMessage, message.error);
  assert.equal(patchBuiltUi(after), after);
  const unrelated = 'const other={isError:!!msg.error,annotations:other.annotations,mcpCitations:other.mcpCitations};';
  assert.equal(patchBuiltUi(unrelated), unrelated);
});
module.exports = { pristine };
