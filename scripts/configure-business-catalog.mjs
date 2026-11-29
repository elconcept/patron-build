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
const free = 'openrouter/patron-free-llm';
// The gateway Combo owns the effort tier; Patron only sends the exact model id.
const openaiChoices = [
  ['gpt-business', 'ChatGPT Business auto'],
  ['gpt-6.2-astra-low', 'GPT-6.2 Astra · 1 Low'],
  ['gpt-6.2-astra-medium', 'GPT-6.2 Astra · 2 Medium'],
  ['gpt-6.2-astra-high', 'GPT-6.2 Astra · 3 High'],
  ['gpt-6.2-astra-xhigh', 'GPT-6.2 Astra · 4 XHigh'],
  ['gpt-6-astra-low', 'GPT-6 Astra · 1 Low'],
  ['gpt-6-astra-medium', 'GPT-6 Astra · 2 Medium'],
  ['gpt-6-astra-high', 'GPT-6 Astra · 3 High'],
  ['gpt-6-astra-xhigh', 'GPT-6 Astra · 4 XHigh'],
];
const openai = openaiChoices.map(([id]) => id);
replace(backend, 'export const OPENAI_MAIN_MODELS = ["gpt-6.2-astra", "gpt-6-astra"] as const;',
  `export const OPENAI_MAIN_MODELS = ${JSON.stringify(openai)} as const;`);
replace(backend, 'export const CLAUDE_MAIN_MODELS = ["claude-opus-5-5", "claude-sonnet-5-5"] as const;',
  'export const CLAUDE_MAIN_MODELS = ["claude-fable-5-1", "claude-opus-5-5", "claude-sonnet-5-5"] as const;');
for (const [name, before, after] of [
  ['OPENAI_MID_MODELS', 'gpt-6-astra', 'gpt-6-astra-medium'],
  ['OPENAI_LOW_MODELS', 'gpt-6-luna', 'gpt-6-astra-low'],
]) replace(backend, `export const ${name} = ["${before}"] as const;`, `export const ${name} = ["${after}"] as const;`);
replace(backend, 'export const DEFAULT_MAIN_MODEL = "gpt-6.2-astra";', 'export const DEFAULT_MAIN_MODEL = "gpt-business";');
replace(frontend, 'export const DEFAULT_MODEL_ID = "gpt-6.2-astra";', 'export const DEFAULT_MODEL_ID = "gpt-business";');
replace(frontend,
  '    { id: "gpt-6.2-astra", label: "GPT-6.2 Astra", group: "OpenAI" },\n    { id: "gpt-6-astra", label: "GPT-6 Astra", group: "OpenAI" },',
  openaiChoices.map(([id, label]) => `    { id: "${id}", label: "${label}", group: "OpenAI" },`).join('\n'));
// Effort ids are separate gateway Combos of the same underlying model, so they
// inherit the base model's price; the cost panel must not report them unpriced.
const pricing = 'backend/src/lib/llm/pricing.ts';
const effortPrices = { 'gpt-6.2-astra': [8, 40], 'gpt-6-astra': [10, 50] };
replace(pricing, '    "gpt-6-luna": currentGptPrice(0.1, 0.5),', [
  '    "gpt-6-luna": currentGptPrice(0.1, 0.5),',
  // The Business alias routes to the same Codex family as the 6.2 base model.
  '    "gpt-business": currentGptPrice(8, 40),',
  ...Object.entries(effortPrices).flatMap(([base, [input, output]]) =>
    ['low', 'medium', 'high', 'xhigh'].map(effort => `    "${base}-${effort}": currentGptPrice(${input}, ${output}),`)),
].join('\n'));
replace(pricing,
  '    "claude-opus-5-5": { inputPerMtokUsd: 4, outputPerMtokUsd: 20, source: ANTHROPIC, asOf: AS_OF_1008 },',
  '    "claude-opus-5-5": { inputPerMtokUsd: 4, outputPerMtokUsd: 20, source: ANTHROPIC, asOf: AS_OF_1008 },\n    "claude-fable-5-1": { inputPerMtokUsd: 4, outputPerMtokUsd: 20, source: ANTHROPIC, asOf: AS_OF_1008 },');
const oldChoices = [
  ['anthropic/claude-opus-5.5', 'Claude Opus 5.5'],
  ['anthropic/claude-sonnet-5.5', 'Claude Sonnet 5.5'],
  ['google/gemini-3-flash-preview', 'Gemini 3 Flash'],
  ['qwen/qwen3.6-flash', 'Qwen 3.6 Flash'],
  ['mistralai/mistral-medium-3-5', 'Mistral Medium 3.5'],
];
const previous = oldChoices.map(([id, label]) => `    {\n        id: "openrouter/${id}",\n        label: "${label}",\n        group: "OpenRouter",\n    },`).join('\n');
replace(frontend, previous, '    { id: "openrouter/patron-free-llm", label: "OpenLLM", group: "OpenRouter" },');
// Keep provider/group labels and transport IDs; OpenLLM names only this choice.
replace(frontend,
  'export const MODELS: ModelOption[] = [\n    {\n        id: "ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M",\n        label: "Bielik 11B (lokalny)",\n        group: "Lokalny",\n    },\n    { id: "openrouter/patron-free-llm", label: "OpenLLM", group: "OpenRouter" },',
  'export const MODELS: ModelOption[] = [\n    { id: "openrouter/patron-free-llm", label: "OpenLLM", group: "OpenRouter" },');
for (const name of ['Opus', 'Sonnet']) {
  replace(frontend, `label: "Claude ${name} 5.5 (wlasny klucz Anthropic)"`, `label: "Claude ${name} 5.5"`);
}
replace(frontend, '    { id: "claude-opus-5-5", label: "Claude Opus 5.5", group: "Anthropic" },',
  '    { id: "claude-fable-5-1", label: "Claude Fable 5.1", group: "Anthropic" },\n    { id: "claude-opus-5-5", label: "Claude Opus 5.5", group: "Anthropic" },');
replace(frontend, 'const GROUP_ORDER: ModelGroup[] = [\n    "Lokalny",\n    "OpenRouter",',
  'const GROUP_ORDER: ModelGroup[] = [\n    "OpenRouter",');
const account = 'frontend/src/app/(pages)/account/models/page.tsx';
replace(account, '    const groups: ("Anthropic" | "Google" | "OpenAI")[] = [\n        "Anthropic",',
  '    const groups: ("OpenRouter" | "Anthropic" | "Google" | "OpenAI")[] = [\n        "OpenRouter",\n        "Anthropic",');
// Defaults do not overwrite an existing saved tabular preference. The operator
// can change that through the normal PATCH /user/profile endpoint after rollout.
for (const [name, before] of [['TITLE', 'gemini-4-argon'], ['TABULAR', 'gemini-4-hydrogen']]) {
  replace(backend, `export const DEFAULT_${name}_MODEL = "${before}";`, `export const DEFAULT_${name}_MODEL = "${free}";`);
}
for (const file of [
  'frontend/src/contexts/UserProfileContext.tsx',
  'frontend/src/app/components/tabular/TRChatPanel.tsx',
  'frontend/src/app/components/tabular/TabularReviewView.tsx',
  account,
]) replace(file, '"gemini-4-hydrogen"', `"${free}"`);
for (const file of ['backend/schema.sql', 'backend/src/lib/db/schema.sqlite.ts']) {
  replace(file, "tabular_model text not null default 'gemini-3-flash-preview'", `tabular_model text not null default '${free}'`);
}
replace('backend/src/routes/user.ts', '    user_id: userId,\n    tier: "Free",',
  '    user_id: userId,\n    tabular_model: DEFAULT_TABULAR_MODEL,\n    tier: "Free",');
const settings = 'backend/src/lib/userSettings.ts';
replace(settings,
  '// Title generation is a lightweight task — always routed to the cheapest model\n// of whichever provider the user has keys for: Gemini Flash Lite if Gemini is\n// available, otherwise OpenAI nano, otherwise Claude Haiku. With no user keys\n// set, defaults to Gemini (the dev-mode env fallback).\nfunction resolveTitleModel(apiKeys: UserApiKeys): string {\n    if (apiKeys.gemini?.trim()) return DEFAULT_TITLE_MODEL;\n    if (apiKeys.openai?.trim()) return OPENAI_LOW_MODELS[0];\n    if (apiKeys.claude?.trim()) return CLAUDE_LOW_MODELS[0];\n    return DEFAULT_TITLE_MODEL;\n}',
  '// Titles use the operator OpenLLM route, independently of other configured keys.\nfunction resolveTitleModel(): string {\n    return DEFAULT_TITLE_MODEL;\n}');
replace(settings, '    DEFAULT_TABULAR_MODEL,\n    OPENAI_LOW_MODELS,\n    CLAUDE_LOW_MODELS,\n    type UserApiKeys,', '    DEFAULT_TABULAR_MODEL,\n    type UserApiKeys,');
replace(settings, 'title_model: resolveTitleModel(api_keys),', 'title_model: resolveTitleModel(),');

const messages = {
  pl: 'Tytuły czatów generuje automatycznie OpenLLM.',
  en: 'OpenLLM generates chat titles automatically.',
  de: 'OpenLLM erstellt automatisch Chat-Titel.',
  es: 'OpenLLM genera automáticamente los títulos de los chats.',
  fr: 'OpenLLM génère automatiquement les titres des conversations.',
  it: 'OpenLLM genera automaticamente i titoli delle chat.',
  pt: 'O OpenLLM gera automaticamente os títulos das conversas.',
};
for (const [locale, titleHint] of Object.entries(messages)) {
  const file = `frontend/src/i18n/${locale}.ts`;
  const source = changes.get(path.join(root, file)) ?? fs.readFileSync(path.join(root, file), 'utf8');
  const matches = [...source.matchAll(/^        keysTitleGenHint:(?:\n            )?[^\n]+,$/gm)];
  if (matches.length !== 1) throw new Error('Business catalogue translation drift: ' + file + ' / keysTitleGenHint');
  replace(file, matches[0][0], `        keysTitleGenHint: ${JSON.stringify(titleHint)},`);
}
const retired = oldChoices.map(([id]) => 'openrouter/' + id);
const older = ['openrouter/anthropic/claude-opus-4.8', 'openrouter/anthropic/claude-sonnet-4.6'];
// Flat, single-hop aliases: no value is itself an alias key.
const migrated = [
  ['gpt-6.2-astra', 'gpt-6.2-astra-medium'],
  ['gpt-6-astra', 'gpt-6-astra-medium'],
  ['gpt-6.2-sol', 'gpt-6.2-astra-low'],
  ['gpt-6-luna', 'gpt-6-astra-low'],
];
// The picker never listed the title-tier nano id; it gains the same alias so the
// frontend/backend mirror stays complete now that its successor is selectable.
const pickerMigrated = [['gpt-5.4-nano', 'gpt-6-astra-low']];
const anchor = 'export const LEGACY_MODEL_ALIASES: Readonly<Record<string, string>> = {';
for (const file of [backend, frontend]) {
  const aliases = [
    ...(file === backend ? [...retired, ...older] : retired).map(id => [id, 'openrouter/patron-free-llm']),
    ...migrated,
    ...(file === frontend ? pickerMigrated : []),
  ].map(([id, next]) => `    "${id}": "${next}",`).join('\n');
  replace(file, anchor, anchor + '\n' + aliases);
}
for (const [old, before, after] of [
  ['gpt-5.5', 'gpt-6.2-astra', 'gpt-6.2-astra-medium'],
  ['gpt-5.4-mini', 'gpt-6-astra', 'gpt-6-astra-medium'],
  ['gpt-5.4-nano', 'gpt-6-luna', 'gpt-6-astra-low'],
]) {
  for (const file of old === 'gpt-5.4-nano' ? [backend] : [backend, frontend]) {
    replace(file, `"${old}": "${before}",`, `"${old}": "${after}",`);
  }
}
for (const [old, replacement] of [[older[0], retired[0]], [older[1], retired[1]]]) {
  replace(frontend, `"${old}": "${replacement}"`, `"${old}": "openrouter/patron-free-llm"`);
}
replace(frontend, '// its upstream route; the existing OpenRouter choices remain unchanged.',
  '// its upstream route; the OpenLLM combo never falls back to paid inference.');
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
// Keep the upstream alias/mirror regressions aligned with the effort tiers.
replace(aliasTest,
  '    it("stary Claude na wlasnym kluczu -> Claude 5.5 na wlasnym kluczu", () => {\n        expect(dozwolonyModel("claude-opus-4-8")).toBe("claude-opus-5-5");\n        expect(dozwolonyModel("claude-sonnet-4-6")).toBe("claude-sonnet-5-5");\n    });',
  '    it("stary Claude na wlasnym kluczu -> Claude 5.5 na wlasnym kluczu", () => {\n        expect(dozwolonyModel("claude-opus-4-8")).toBe("claude-opus-5-5");\n        expect(dozwolonyModel("claude-sonnet-4-6")).toBe("claude-sonnet-5-5");\n    });\n\n    it("wycofane wybory GPT -> wybrany poziom effort", () => {\n        expect(dozwolonyModel("gpt-6.2-sol")).toBe("gpt-6.2-astra-low");\n        expect(dozwolonyModel("gpt-6.2-astra")).toBe("gpt-6.2-astra-medium");\n        expect(dozwolonyModel("gpt-6-astra")).toBe("gpt-6-astra-medium");\n        expect(dozwolonyModel("gpt-5.5")).toBe("gpt-6.2-astra-medium");\n    });');
replace('backend/src/lib/llm/openrouter.test.ts',
  'expect(resolveModel("gpt-5.5", "fb")).toBe("gpt-6.2-astra");',
  'expect(resolveModel("gpt-5.5", "fb")).toBe("gpt-6.2-astra-medium");');
replace('backend/src/lib/llm/models-mirror.test.ts',
  'expect([...CLAUDE_MAIN_MODELS]).toEqual(["claude-opus-5-5", "claude-sonnet-5-5"]);',
  'expect([...CLAUDE_MAIN_MODELS]).toEqual(["claude-fable-5-1", "claude-opus-5-5", "claude-sonnet-5-5"]);');
for (const [file, source] of changes) fs.writeFileSync(file, source);
console.log('Configured Business alias, effort tiers, prices, OpenLLM labels and auxiliary defaults.');
