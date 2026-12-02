'use strict';
const { models, defaultModel, helperModel, aliases } = require('./catalog.cjs');
const { sha256 } = require('./engine.cjs');

const quote = JSON.stringify;
const options = '[' + models.map(({ id, label, group }) => `{id:${quote(id)},label:${quote(label)},group:${quote(group)}}`).join(',') + ']';
const pickerIds = quote(models.filter(m => m.picker).map(m => m.id));
const groupOrder = quote([...new Set(models.filter(m => m.picker).map(m => m.group))]);
// Hash just the options literal, not the chunk: unrelated upstream code and
// different SSR/browser variable names do not affect the compatibility check.
const supportedLists = new Set([
  '46194796553c97ae52090ef6a3b83adbc51ee5e4dcf545755d54f9680b87c84b', // upstream 1.4.0
  '8ba06bb7d37598da40422ca6544e106ce62c54ceae9f26db3eec93dbfa61528c', // early maintenance
  'ae734bee0481de6be2a9f1e7b5ec9aff5aa021e71ef3f6816183ee6f65766ab4', // revision 58245a48
  'b9ec432b26882fc3ed032aa6f202a1571f73a2cb553e855a38358fbf45857dab', // Gemini picker on the native transport
  'a063434734ce3b70c815b481bfdf8e7a7266a44305609313c76b127e6caa9a74', // current main/candidate 646041/7660b8f6
  sha256(options),
]);
const isPicker = text => ['[{id:"ollama/SpeakLeash/', '[{id:"patron-gpt",', '[{id:"auto/subscription",', '[{id:"openrouter/auto/subscription",'].some(marker => text.includes(marker));
function replaceOne(text, pattern, replacement, label) {
  if ([...text.matchAll(pattern)].length !== 1) throw Error(`Overlay incompatible: picker ${label}`);
  return text.replace(pattern, replacement);
}

function patchPicker(source) {
  const declarations = /let ([\w$]+)=(\[\{id:[^\]]+\}\]),([\w$]+)="([^"]+)",([\w$]+=new Set\(\1\.map\([\w$]+=>[\w$]+\.id\)\)),([\w$]+)=({[^{}]*});/g;
  let list;
  let result = replaceOne(source, declarations, (_, variable, oldOptions, main, previousDefault, allowed, map, oldAliases) => {
    if (!supportedLists.has(sha256(oldOptions)) || ![defaultModel, 'patron-gpt', 'openrouter/auto/subscription', 'openrouter/google/gemini-3-flash-preview', 'gpt-business', 'gemini-4-neon', 'gpt-6.2-astra'].includes(previousDefault)) {
      throw Error('Overlay incompatible: picker options or default');
    }
    // Unknown upstream migrations need review, rather than silent removal.
    if (Object.keys(JSON.parse(oldAliases)).some(id => !Object.hasOwn(aliases, id))) throw Error('Overlay incompatible: picker aliases');
    list = variable;
    return `let ${list}=${options},${main}=${quote(defaultModel)},${allowed},${map}=${quote(aliases)};`;
  }, 'declarations');

  if (!result.includes(`${pickerIds}.includes(`)) {
    result = replaceOne(result, new RegExp(`\\b${list}\\.filter\\(([\\w$]+)=>\\1\\.group===([\\w$]+)(?:&&(\\[[^\\]]*\\])\\.includes\\(\\1\\.id\\))?\\)`, 'g'),
      (_, model, group, priorChoices) => {
        if (priorChoices && JSON.parse(priorChoices).some(id => !models.some(m => m.id === id) && !Object.hasOwn(aliases, id))) throw Error('Overlay incompatible: picker choices');
        return `${list}.filter(${model}=>${model}.group===${group}&&${pickerIds}.includes(${model}.id))`;
      }, 'chat choices');
  }
  // Keep the already-installed local preference guards instead of nesting a
  // fresh copy when the known catalog changes again.
  result = replaceOne(result, /if\(!([\w$]+)\)return null;(?:if\(\1\.startsWith\("ollama\/"\)\)return \1;)?let ([\w$]+)=([\w$]+)\[\1\]\?\?\1;return ([\w$]+)\.has\(\2\)\?\2:null/g,
    (old, id) => old.includes('startsWith("ollama/")') || result.includes(`if(${id}?.startsWith("ollama/"))return ${id};`)
      ? old : old.replace(`if(!${id})return null;`, `if(!${id})return null;if(${id}.startsWith("ollama/"))return ${id};`), 'stored model resolver');
  result = replaceOne(result, new RegExp(`\\b${list}\\.find\\(([\\w$]+)=>\\1\\.id===([\\w$]+)\\)`, 'g'),
    (old, _, id, offset, text) => text.slice(offset + old.length).startsWith(`??(${id}.startsWith("ollama/")?{label:`)
      ? old : `(${old}??(${id}.startsWith("ollama/")?{label:${id}}:void 0))`, 'selected label');
  if (/return!1;if\("Lokalny"===/.test(result)) {
    result = replaceOne(result, /(let [\w$]+=[\w$.]+\.find\(([\w$]+)=>\2\.id===([\w$]+)\);if\(![\w$]+\)return)!1(;if\("Lokalny"===)/g,
      (_, prefix, _row, id, suffix) => `${prefix} ${id}.startsWith("ollama/")${suffix}`, 'model availability');
  }
  return result;
}

function patchBuiltUi(original, titleHints = {}) {
  let text = isPicker(original) ? patchPicker(original) : original;
  // These are the known chat/account group-order literals and shared key
  // inference expression. Display groups describe logical choices, not wire APIs.
  if (isPicker(text) || text.includes('"models.selectModel"')) {
    text = text.replace(/\["Lokalny","OpenRouter","Anthropic","Google","OpenAI"\]|\["Anthropic","Google","OpenAI"\]/g, groupOrder);
  }
  text = text.replace(/"Anthropic"===([\w$]+)\?"claude":"OpenAI"===\1\?"openai":"OpenRouter"===\1\?"openrouter":"gemini"/g,
    (_, group) => `"Anthropic"===${group}?"claude":"OpenAI"===${group}?"openai":("OpenRouter"===${group}||"Automatyczny"===${group}||"OpenLLM"===${group})?"openrouter":"gemini"`);
  // Forward the existing reason only for the project message/citation shape.
  text = text.replace(/isError:!!([\w$]+)\.error,annotations:\1\.annotations,mcpCitations:\1\.mcpCitations/g,
    (_match, message) => `isError:!!${message}.error,errorMessage:${message}.error,annotations:${message}.annotations,mcpCitations:${message}.mcpCitations`);
  if (text.includes('"models.selectModel"') && !text.includes('?{label:')) {
    text = replaceOne(text, /\b[\w$]+\.a\.find\(([\w$]+)=>\1\.id===([\w$]+)\)/g,
      (old, _, id) => `(${old}??(${id}.startsWith("ollama/")?{label:${id}}:void 0))`, 'tabular label');
  }
  return text.replace(/(\btabularModel(?:\?\?|:))"(?:gemini-3-flash-preview|gemini-4-carbon|gemini-4-hydrogen|patron-helper|openrouter\/auto\/best-free)"/g,
    (_, prefix) => prefix + quote(helperModel))
    .replace(/keysTitleGenHint:("[^"\n]*")/g, (original, literal) => {
      const translation = titleHints[JSON.parse(literal)];
      return translation ? 'keysTitleGenHint:' + quote(translation) : original;
    });
}
module.exports = { patchBuiltUi, isPicker };
