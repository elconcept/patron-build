// Generate the backend and browser mirrors from the same contract as Desktop.
import fs from 'node:fs';
import path from 'node:path';
import catalog from '../overlay/windows/catalog.cjs';

const root = process.argv[2];
if (!root) throw new Error('Usage: configure-business-catalog.mjs UPSTREAM_DIR');
const { models, defaultModel, helperModel, aliases } = catalog;
const changes = new Map();
function replace(file, before, after) {
  const name = path.join(root, file);
  const source = changes.get(name) ?? fs.readFileSync(name, 'utf8').replaceAll('\r\n', '\n');
  if (source.includes(after) && (typeof before !== 'string' || after.includes(before) || !source.includes(before))) return;
  const matches = typeof before === 'string' ? source.split(before).length - 1 : [...source.matchAll(before)].length;
  if (matches !== 1) throw new Error(`Catalog source drift: ${file} / ${before}`);
  changes.set(name, source.replace(before, () => after));
}
const be = 'backend/src/lib/llm/models.ts';
const fe = 'frontend/src/app/components/assistant/ModelToggle.tsx';
const account = 'frontend/src/app/(pages)/account/models/page.tsx';
const settings = 'backend/src/lib/userSettings.ts';
const json = JSON.stringify;
for (const provider of ['openai', 'claude', 'gemini']) {
  const main = models.filter(m => m.provider === provider && m.picker).map(m => m.id);
  for (const tier of ['MAIN', 'MID', 'LOW']) {
    const name = `${provider.toUpperCase()}_${tier}_MODELS`;
    const ids = tier === 'MAIN' ? main : provider === 'openai' ? [helperModel] : main;
    replace(be, new RegExp(`^export const ${name} = \\[[^\\]]+\\] as const;`, 'gm'),
      `export const ${name} = ${json(ids)} as const;`);
  }
}
for (const [name, id] of Object.entries({ MAIN: defaultModel, TITLE: helperModel, TABULAR: helperModel })) {
  replace(be, new RegExp(`^export const DEFAULT_${name}_MODEL = "[^"]+";`, 'gm'), `export const DEFAULT_${name}_MODEL = ${json(id)};`);
}
const aliasSource = `export const LEGACY_MODEL_ALIASES: Readonly<Record<string, string>> = ${json(aliases, null, 4)};`;
for (const file of [be, fe]) replace(file, /^export const LEGACY_MODEL_ALIASES:[^\n]+ = \{\n[\s\S]*?^\};/gm, aliasSource);

// Match the exact gateway ID before the native compatibility paths. Ollama
// still dispatches separately in llm/index.ts and remains the only local path.
const dispatch = 'export function providerForModel(model: string): Provider {';
replace(be, dispatch, `${dispatch}\n${models.map(m => `    if (model === ${json(m.id)}) return ${json(m.provider)};`).join('\n')}`);
replace(be, 'ALL_MODELS.has(naNastepce) || isOpenRouterModel(naNastepce) || isOllamaModel(naNastepce)',
  'ALL_MODELS.has(naNastepce) || isOllamaModel(naNastepce)');
replace(be, 'const naNastepce = id ? LEGACY_MODEL_ALIASES[id] ?? id : id;',
  'const naNastepce = id && Object.prototype.hasOwnProperty.call(LEGACY_MODEL_ALIASES, id) ? LEGACY_MODEL_ALIASES[id] : id;');
const audit = 'backend/src/lib/routing/auditLlmRoute.ts';
replace(audit, 'import { OPENROUTER_PREFIX } from "../llm/models";', 'import { providerForModel } from "../llm/models";');
replace(audit, /    if \(model.startsWith\(OPENROUTER_PREFIX\)\)[^\n]*\n(?:    if \(model.startsWith[^\n]*\n){3}    return "unknown";/g,
  '    try {\n        const provider = providerForModel(model);\n        return provider === "gemini" ? "google" : provider === "claude" ? "anthropic" : provider;\n    } catch {\n        return "unknown";\n    }');

const rows = models.map(({ id, label, group }) => `    { id: ${json(id)}, label: ${json(label)}, group: ${json(group)} },`);
replace(fe, /\/\/ Lokalny \(Ollama\)[\s\S]*?^export const DEFAULT_MODEL_ID = "[^"]+";/gm,
  `// Catalog includes auxiliary routes for account settings and saved choices.\nexport const MODELS: ModelOption[] = [\n${rows.join('\n')}\n];\nexport const MAIN_MODELS = MODELS.filter(m => m.id !== ${json(helperModel)});\nexport const DEFAULT_MODEL_ID = ${json(defaultModel)};`);
replace(fe, 'const items = MODELS.filter(', 'const items = MAIN_MODELS.filter(');
// Saved local choices must never silently become a cloud default.
replace(fe, '    const n = LEGACY_MODEL_ALIASES[id] ?? id;', '    if (id.startsWith("ollama/")) return id;\n    const n = LEGACY_MODEL_ALIASES[id] ?? id;');
replace(fe, 'selected?.label ?? t("chat.modelLabel")', 'selected?.label ?? (value.startsWith("ollama/") ? value : t("chat.modelLabel"))');
replace(account, 'selected?.label ?? t("models.selectModel")', 'selected?.label ?? (value.startsWith("ollama/") ? value : t("models.selectModel"))');
replace('frontend/src/app/lib/modelAvailability.ts', '    if (!model) return false;', '    if (!model) return modelId.startsWith("ollama/");');
for (const file of [account, 'frontend/src/contexts/UserProfileContext.tsx',
  'frontend/src/app/components/tabular/TRChatPanel.tsx', 'frontend/src/app/components/tabular/TabularReviewView.tsx']) {
  replace(file, '"gemini-4-hydrogen"', json(helperModel));
}
for (const file of ['backend/schema.sql', 'backend/src/lib/db/schema.sqlite.ts']) {
  replace(file, "tabular_model text not null default 'gemini-3-flash-preview'", `tabular_model text not null default '${helperModel}'`);
}
replace('backend/src/lib/db/sqlite-connection.ts', "?, 'gemini-3-flash-preview', ?, ?", `?, '${helperModel}', ?, ?`);
replace('backend/src/routes/user.ts', '    user_id: userId,\n    tier: "Free",',
  '    user_id: userId,\n    tabular_model: DEFAULT_TABULAR_MODEL,\n    tier: "Free",');
replace(settings, '    DEFAULT_TABULAR_MODEL,\n    OPENAI_LOW_MODELS,\n    CLAUDE_LOW_MODELS,\n    type UserApiKeys,', '    DEFAULT_TABULAR_MODEL,\n    type UserApiKeys,');
replace(settings, /\/\/ Title generation is a lightweight task[\s\S]*?^\}\n\nexport async function getUserModelSettings/gm,
  '// The operator helper handles titles independently of which other keys are present.\nexport async function getUserModelSettings');
replace(settings, 'title_model: resolveTitleModel(api_keys),', 'title_model: DEFAULT_TITLE_MODEL,');
const titleHints = {
  pl: 'Tytuły czatów generuje automatycznie model patron-helper.', en: 'Chat titles are generated automatically by patron-helper.',
  de: 'Chat-Titel werden automatisch von patron-helper erstellt.', es: 'patron-helper genera automáticamente los títulos de los chats.',
  fr: 'patron-helper génère automatiquement les titres des conversations.', it: 'patron-helper genera automaticamente i titoli delle chat.',
  pt: 'O patron-helper gera automaticamente os títulos das conversas.',
};
for (const [locale, text] of Object.entries(titleHints)) {
  replace(`frontend/src/i18n/${locale}.ts`, /^        keysTitleGenHint:(?:\n            )?[^\n]+,$/gm, `        keysTitleGenHint: ${json(text)},`);
}

// Retain the old price keys for historical usage. Fixed-family gateway routes
// use first-step estimates; auto/thrifty has no single defensible estimate.
const pricing = 'backend/src/lib/llm/pricing.ts';
const priceAnchor = '    "gpt-6-luna": currentGptPrice(0.1, 0.5),';
const estimates = { 'patron-gpt': 'gpt-6.2-astra', 'patron-gpt-deep': 'gpt-6.2-astra',
  'patron-claude': 'claude-opus-5-5', 'patron-gemini': 'gemini-4-hydrogen', [helperModel]: 'gpt-6-luna',
  'claude-fable-5-1': 'claude-opus-5-5', 'gpt-business': 'gpt-6.2-astra' };
for (const id of Object.keys(aliases).filter(id => /^gpt-6(?:\.2)?-astra-/.test(id))) estimates[id] = id.slice(0, id.lastIndexOf('-'));
replace(pricing, priceAnchor, [priceAnchor, ...Object.entries(estimates).map(([id, base]) => `    get ${json(id)}() { return PRICING[${json(base)}]!; },`)].join('\n'));

// Align upstream compatibility specs with the changed contracts. Keep their
// native adapter, historical pricing, unknown-id and mirror coverage intact.
const mirror = 'backend/src/lib/llm/models-mirror.test.ts';
replace(mirror, 'expect(providerForModel(nowy)).toBe(providerForModel(stary));',
  'expect(providerForModel(nowy)).toBe(nowy === "patron-claude" ? "claude" : nowy === "patron-gemini" ? "gemini" : "openai");');
for (const tier of ['MAIN', 'MID', 'LOW']) replace(mirror, new RegExp(`expect\\(\\[\\.\\.\\.CLAUDE_${tier}_MODELS\\]\\)\\.toEqual\\(\\[[^\\]]+\\]\\);`, 'g'),
  `expect([...CLAUDE_${tier}_MODELS]).toEqual(["patron-claude"]);`);
const routerTest = 'backend/src/lib/llm/openrouter.test.ts';
replace(routerTest, 'expect(resolveModel("gpt-5.5", "fb")).toBe("gpt-6.2-astra");', 'expect(resolveModel("gpt-5.5", "fb")).toBe("patron-gpt");');
replace(routerTest, '"openrouter/meta-llama/llama-3.3-70b",\n    );', '"fb", // arbitrary cloud model outside the gateway catalog\n    );');
replace('backend/src/routes/draft-model-project.test.ts', 'const CLOUD = "openrouter/google/gemini-3-flash-preview";', `const CLOUD = ${json(defaultModel)};`);
// Local models may be saved by older clients even though no local model is
// advertised. Exercise that real input in both residency and draft UI tests.
const draftTest = 'frontend/src/app/components/assistant/DraftRefinePanel.test.tsx';
replace(draftTest, 'import { MODELS } from "./ModelToggle";\nimport { modelOfTurn }', 'import { modelOfTurn }');
replace(draftTest, 'const LOCAL = MODELS.find((m) => m.id.startsWith("ollama/"))!.id;', 'const LOCAL = "ollama/llama3.3:70b";');
replace(draftTest, 'const label = MODELS.find((m) => m.id === LOCAL)!.label;', 'const label = LOCAL; // unlisted local models display their full ID');
replace('frontend/src/lib/modelEgress.test.ts', /    it\("kazda pozycja grupy 'Lokalny'[\s\S]*?^    \}\);/gm,
  `    it("the cloud catalog has no local entries; a saved Ollama model stays local", () => {\n        expect(MODELS.filter(m => m.group === "Lokalny")).toHaveLength(0);\n        expect(isLocalModel("ollama/llama3.3:70b")).toBe(true);\n    });`);
const aliasTest = 'frontend/src/app/components/assistant/model-aliases.test.ts';
for (const [old, former] of [['openrouter/anthropic/claude-opus-4.8', 'openrouter/anthropic/claude-opus-5.5'],
  ['openrouter/anthropic/claude-sonnet-4.6', 'openrouter/anthropic/claude-sonnet-5.5'], ['claude-opus-4-8', 'claude-opus-5-5'], ['claude-sonnet-4-6', 'claude-sonnet-5-5']]) {
  replace(aliasTest, `expect(dozwolonyModel(${json(old)})).toBe(${json(former)});`, `expect(dozwolonyModel(${json(old)})).toBe(${json(aliases[old])});`);
}
const contract = fs.readFileSync(new URL('../patches/catalog/gateway-catalog.test.ts', import.meta.url), 'utf8');
changes.set(path.join(root, 'backend/src/lib/llm/gateway-catalog.test.ts'), contract);
for (const [file, text] of changes) fs.writeFileSync(file, text);
console.log(`Configured ${models.length} gateway routes and ${Object.keys(aliases).length} legacy migrations.`);
