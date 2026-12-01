'use strict';
const { choices, main, auxiliary, aliases } = require('./catalog.cjs');
const retiredRouter = [
  ['anthropic/claude-opus-5.5', 'Claude Opus 5.5'], ['anthropic/claude-sonnet-5.5', 'Claude Sonnet 5.5'],
  ['google/gemini-3-flash-preview', 'Gemini 3 Flash'], ['qwen/qwen3.6-flash', 'Qwen 3.6 Flash'], ['mistralai/mistral-medium-3-5', 'Mistral Medium 3.5'],
];
const known = new Map(choices.map(x => [x.id, new Set([x.label])]));
function allow(id, ...labels) { known.set(id, new Set([...(known.get(id) || []), ...labels])); }
allow('ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M', 'Bielik 11B (lokalny)');
for (const [id, label] of retiredRouter) allow('openrouter/' + id, label);
allow('openrouter/patron-free-llm', 'Free LLM', 'OpenLLM');
allow('openrouter/auto/thrifty', 'Automatyczny');
for (const family of ['opus', 'sonnet']) {
  const name = family[0].toUpperCase() + family.slice(1);
  allow('claude-' + family + '-5-5', 'Claude ' + name + ' 5.5', 'Claude ' + name + ' 5.5 (wlasny klucz Anthropic)');
}
allow('claude-fable-5-1', 'Claude Fable 5.1');
allow('gemini-3.1-pro-preview', 'Gemini 3.1 Pro (wlasny klucz Google)');
allow('gemini-3-flash-preview', 'Gemini 3 Flash (wlasny klucz Google)');
for (const id of ['hydrogen', 'neon', 'carbon', 'argon']) allow('gemini-4-' + id, 'Gemini 4 ' + id[0].toUpperCase() + id.slice(1));
allow('gpt-5.5', 'GPT-5.5 (wlasny klucz OpenAI)');
allow('gpt-5.4-mini', 'GPT-5.4 Mini (wlasny klucz OpenAI)');
allow('gpt-business', 'ChatGPT Business (Codex → GPT Web)', 'ChatGPT Business', 'ChatGPT Business auto');
for (const [id, label] of [['gpt-6.2-astra', 'GPT-6.2 Astra'], ['gpt-6.2-sol', 'GPT-6.2 Sol'], ['gpt-6-astra', 'GPT-6 Astra']]) {
  allow(id, label, label + ' (Codex Business)');
  for (const [index, effort] of ['low', 'medium', 'high', 'xhigh'].entries()) allow(id + '-' + effort, label + ' · ' + (index + 1) + ' ' + ['Low', 'Medium', 'High', 'XHigh'][index]);
}
const encodeChoices = list => '[' + list.map(x => `{id:${JSON.stringify(x.id)},label:${JSON.stringify(x.label)},group:${JSON.stringify(x.group)}}`).join(',') + ']';
const isPicker = text => /\{id:"(?:gemini-3\.1-pro-preview|gemini-4-hydrogen|auto\/gemini)"/.test(text);
function patchBuiltUi(original) {
  let result = original;
  if (isPicker(original)) {
    const candidates = [...original.matchAll(/\[(?:\{id:"[^"\n]+",label:"[^"\n]+",group:"[^"\n]+"\},?)+\]/g)]
      .filter(match => isPicker(match[0]));
    if (candidates.length !== 1) throw Error('Overlay incompatible: installed model picker differs');
    const old = candidates[0][0];
    const parsed = JSON.parse(old.replace(/([{,])(id|label|group):/g, '$1"$2":'));
    if (!parsed.some(x => x.group === 'OpenAI') || !parsed.some(x => x.group === 'OpenRouter')
      || parsed.some(x => !known.get(x.id)?.has(x.label))) throw Error('Overlay incompatible: installed model picker differs');
    result = result.replace(old, encodeChoices(choices));
    const defaultAnchor = /="(?:openrouter\/google\/gemini-3-flash-preview|gemini-4-neon|gpt-6\.2-astra|gpt-business|openrouter\/auto\/(?:thrifty|subscription))",(?=[\w$]+=new Set\()/g;
    if ([...result.matchAll(defaultAnchor)].length !== 1) throw Error('Overlay incompatible: picker default differs');
    result = result.replace(defaultAnchor, '=' + JSON.stringify(main) + ',');
    const aliasObjects = [...result.matchAll(/=\{(?:"[^"\n]+":"[^"\n]+",?)+\}/g)]
      .filter(match => match[0].includes('"claude-opus-4-8":'));
    if (aliasObjects.length !== 1) throw Error('Overlay incompatible: model aliases differ');
    result = result.replace(aliasObjects[0][0], '=' + JSON.stringify(aliases));
  }
  result = result.replace(/(\btabularModel(?:\?\?|:))"(?:gemini-3-flash-preview|gemini-4-carbon|gemini-4-hydrogen|openrouter\/patron-free-llm)"/g, '$1' + JSON.stringify(auxiliary));
  result = result.replaceAll('["Anthropic","Google","OpenAI"]', '["OpenRouter","OpenAI","Anthropic","Google"]');
  result = result.replaceAll('["Lokalny","OpenRouter","Anthropic","Google","OpenAI"]', '["OpenRouter","OpenAI","Anthropic","Google"]');
  // The project/document view omitted the errorMessage prop that the general
  // chat already supplies. Match its message/citation prop sequence only.
  result = result.replace(/isError:!!([\w$]+)\.error,annotations:\1\.annotations,mcpCitations:\1\.mcpCitations/g,
    (_match, message) => `isError:!!${message}.error,errorMessage:${message}.error,annotations:${message}.annotations,mcpCitations:${message}.mcpCitations`);
  return result;
}
module.exports = { patchBuiltUi, isPicker };
