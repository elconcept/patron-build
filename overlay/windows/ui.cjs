const googleBefore = '{id:"gemini-3.1-pro-preview",label:"Gemini 3.1 Pro (wlasny klucz Google)",group:"Google"},{id:"gemini-3-flash-preview",label:"Gemini 3 Flash (wlasny klucz Google)",group:"Google"}';
const googleAfter = ["hydrogen", "neon", "carbon", "argon"].map((id) => `{id:"gemini-4-${id}",label:"Gemini 4 ${id[0].toUpperCase() + id.slice(1)}",group:"Google"}`).join(",");
const openaiBefore = '{id:"gpt-5.5",label:"GPT-5.5 (wlasny klucz OpenAI)",group:"OpenAI"},{id:"gpt-5.4-mini",label:"GPT-5.4 Mini (wlasny klucz OpenAI)",group:"OpenAI"}';
const openaiAfter = '{id:"gpt-6.2-astra",label:"GPT-6.2 Astra",group:"OpenAI"},{id:"gpt-6-astra",label:"GPT-6 Astra",group:"OpenAI"}';
const business = [
  ['gpt-business', 'ChatGPT Business (Codex → GPT Web)'],
  ['gpt-6.2-astra', 'GPT-6.2 Astra (Codex Business)'],
  ['gpt-6.2-sol', 'GPT-6.2 Sol (Codex Business)'],
  ['gpt-6-astra', 'GPT-6 Astra (Codex Business)'],
].map(([id, label]) => `{id:"${id}",label:"${label}",group:"OpenAI"}`).join(',');
const retiredRouter = [
  ['anthropic/claude-opus-5.5', 'Claude Opus 5.5'], ['anthropic/claude-sonnet-5.5', 'Claude Sonnet 5.5'],
  ['google/gemini-3-flash-preview', 'Gemini 3 Flash'], ['qwen/qwen3.6-flash', 'Qwen 3.6 Flash'], ['mistralai/mistral-medium-3-5', 'Mistral Medium 3.5'],
];
const routerBefore = retiredRouter.map(([id, label]) => `{id:"openrouter/${id}",label:"${label}",group:"OpenRouter"}`).join(',');
const routerAfter = '{id:"openrouter/patron-free-llm",label:"Free LLM",group:"OpenRouter"}';
const aliases = {
  "gpt-5.5": "gpt-6.2-astra", "gpt-5.4-mini": "gpt-6-astra",
  "gemini-3.1-pro-preview": "gemini-4-hydrogen", "gemini-3-flash-preview": "gemini-4-hydrogen",
  "gemini-3.1-flash-lite-preview": "gemini-4-argon",
};

function patchBuiltUi(original) {
  let result = original;
  const oldPicker = original.includes(googleBefore) || original.includes(openaiBefore);
  const newPicker = original.includes(googleAfter) || original.includes(openaiAfter) || original.includes(business);
  if (oldPicker) {
    for (const anchor of [googleBefore, openaiBefore, '={"claude-opus-4-8"']) {
      if (original.split(anchor).length !== 2) throw new Error("Overlay incompatible: installed model picker differs");
    }
    result = result.replace(googleBefore, googleAfter).replace(openaiBefore, openaiAfter);
    result = result.replace('={"claude-opus-4-8"', `={${JSON.stringify(aliases).slice(1, -1)},"claude-opus-4-8"`);
  } else if (newPicker && !(original.includes(googleAfter) && (original.includes(openaiAfter) || original.includes(business)))) {
    throw new Error("Overlay incompatible: installed model picker differs");
  }
  if (oldPicker || newPicker) {
    const defaultAnchor = /="(?:openrouter\/google\/gemini-3-flash-preview|gemini-4-neon|gpt-6.2-astra|gpt-business)",(?=[\w$]+=new Set\()/g;
    if ([...result.matchAll(defaultAnchor)].length !== 1) throw new Error("Installed picker default anchor changed");
    result = result.replace(defaultAnchor, '="gpt-business",');
    result = result.replaceAll('"gemini-3-flash-preview":"gemini-4-carbon"', '"gemini-3-flash-preview":"gemini-4-hydrogen"');
    result = result.replace(openaiAfter, business);
    if (result.includes(routerBefore)) result = result.replace(routerBefore, routerAfter);
    else if (!result.includes(routerAfter)) throw new Error('Overlay incompatible: OpenRouter choices differ');
    const retiredAliases = Object.fromEntries(retiredRouter.map(([id]) => ['openrouter/' + id, 'openrouter/patron-free-llm']));
    const aliasText = JSON.stringify(retiredAliases).slice(1, -1);
    if (!result.includes(aliasText)) {
      const anchor = '"claude-opus-4-8":';
      if (result.split(anchor).length !== 2) throw new Error('Overlay incompatible: model alias anchor differs');
      result = result.replace(anchor, aliasText + ',' + anchor);
    }
    for (const [old, previous] of [['claude-opus-4.8', 'claude-opus-5.5'], ['claude-sonnet-4.6', 'claude-sonnet-5.5']]) {
      result = result.replace(`"openrouter/anthropic/${old}":"openrouter/anthropic/${previous}"`, `"openrouter/anthropic/${old}":"openrouter/patron-free-llm"`);
    }
  }
  // Carbon remains an explicit selectable choice; defaults and the retired
  // Google Flash alias use available Hydrogen. Retired router IDs use Free LLM.
  return result.replace(/(\btabularModel(?:\?\?|:))"(?:gemini-3-flash-preview|gemini-4-carbon)"/g, '$1"gemini-4-hydrogen"');
}


module.exports = { patchBuiltUi, isPicker: text => text.includes(googleBefore) || text.includes(googleAfter) };
