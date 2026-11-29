// A separate, repeatable catalogue overlay; the gateway owns routing policy.
import fs from 'node:fs';
import path from 'node:path';
const root = process.argv[2];
if (!root) throw new Error('Usage: configure-business-catalog.mjs UPSTREAM_DIR');
const changes = new Map();
function replace(file, before, after) {
  const name = path.join(root, file);
  const source = changes.get(name) ?? fs.readFileSync(name, 'utf8');
  if (source.includes(after)) return;
  if (source.split(before).length !== 2) throw new Error('Business catalogue drift: ' + file);
  changes.set(name, source.replace(before, () => after));
}
const backend = 'backend/src/lib/llm/models.ts';
const frontend = 'frontend/src/app/components/assistant/ModelToggle.tsx';
const openai = ['gpt-business', 'gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6-astra'];
replace(backend, 'export const OPENAI_MAIN_MODELS = ["gpt-6.2-astra", "gpt-6-astra"] as const;',
  `export const OPENAI_MAIN_MODELS = ${JSON.stringify(openai)} as const;`);
replace(backend, 'export const DEFAULT_MAIN_MODEL = "gpt-6.2-astra";', 'export const DEFAULT_MAIN_MODEL = "gpt-business";');
replace(frontend, 'export const DEFAULT_MODEL_ID = "gpt-6.2-astra";', 'export const DEFAULT_MODEL_ID = "gpt-business";');
replace(frontend,
  '    { id: "gpt-6.2-astra", label: "GPT-6.2 Astra", group: "OpenAI" },\n    { id: "gpt-6-astra", label: "GPT-6 Astra", group: "OpenAI" },',
  [
    ['gpt-business', 'ChatGPT Business (Codex → GPT Web)'],
    ['gpt-6.2-astra', 'GPT-6.2 Astra (Codex Business)'],
    ['gpt-6.2-sol', 'GPT-6.2 Sol (Codex Business)'],
    ['gpt-6-astra', 'GPT-6 Astra (Codex Business)'],
  ].map(([id, label]) => `    { id: "${id}", label: "${label}", group: "OpenAI" },`).join('\n'));
const oldChoices = [
  ['anthropic/claude-opus-5.5', 'Claude Opus 5.5'],
  ['anthropic/claude-sonnet-5.5', 'Claude Sonnet 5.5'],
  ['google/gemini-3-flash-preview', 'Gemini 3 Flash'],
  ['qwen/qwen3.6-flash', 'Qwen 3.6 Flash'],
  ['mistralai/mistral-medium-3-5', 'Mistral Medium 3.5'],
];
const previous = oldChoices.map(([id, label]) => `    {\n        id: "openrouter/${id}",\n        label: "${label}",\n        group: "OpenRouter",\n    },`).join('\n');
replace(frontend, previous, '    { id: "openrouter/patron-free-llm", label: "Free LLM", group: "OpenRouter" },');
const retired = oldChoices.map(([id]) => 'openrouter/' + id);
const older = ['openrouter/anthropic/claude-opus-4.8', 'openrouter/anthropic/claude-sonnet-4.6'];
const anchor = 'export const LEGACY_MODEL_ALIASES: Readonly<Record<string, string>> = {';
for (const file of [backend, frontend]) {
  const aliases = (file === backend ? [...retired, ...older] : retired)
    .map(id => `    "${id}": "openrouter/patron-free-llm",`).join('\n');
  replace(file, anchor, anchor + '\n' + aliases);
}
for (const [old, replacement] of [[older[0], retired[0]], [older[1], retired[1]]]) {
  replace(frontend, `"${old}": "${replacement}"`, `"${old}": "openrouter/patron-free-llm"`);
}
replace(frontend, '// its upstream route; the existing OpenRouter choices remain unchanged.',
  '// its upstream route; the Free LLM combo never falls back to paid inference.');
// Align the upstream contract regression with the operator's single free model.
const aliasTest = 'frontend/src/app/components/assistant/model-aliases.test.ts';
replace(aliasTest, 'stary Claude przez OpenRouter -> Claude 5.5 przez OpenRouter',
  'retired OpenRouter choices -> the operator free-only combo');
replace(aliasTest,
  'expect(dozwolonyModel("openrouter/anthropic/claude-opus-4.8")).toBe("openrouter/anthropic/claude-opus-5.5");',
  'expect(dozwolonyModel("openrouter/anthropic/claude-opus-4.8")).toBe("openrouter/patron-free-llm");');
replace(aliasTest,
  'expect(dozwolonyModel("openrouter/anthropic/claude-sonnet-4.6")).toBe("openrouter/anthropic/claude-sonnet-5.5");',
  'expect(dozwolonyModel("openrouter/anthropic/claude-sonnet-4.6")).toBe("openrouter/patron-free-llm");');
for (const [file, source] of changes) fs.writeFileSync(file, source);
console.log('Configured Business gateway alias, exact Codex choices and one Free LLM entry.');
