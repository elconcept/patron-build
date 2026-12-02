// Generate the backend and browser mirrors from the same contract as Desktop.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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
    const ids = main;
    replace(be, new RegExp(`^export const ${name} = \\[[^\\]]+\\] as const;`, 'gm'),
      `export const ${name} = ${json(ids)} as const;`);
  }
}
for (const [name, id] of Object.entries({ MAIN: defaultModel, TITLE: helperModel, TABULAR: helperModel })) {
  replace(be, new RegExp(`^export const DEFAULT_${name}_MODEL = "[^"]+";`, 'gm'), `export const DEFAULT_${name}_MODEL = ${json(id)};`);
}
const routerModels = models.filter(m => m.provider === 'openrouter').map(m => m.id);
replace(be, 'const ALL_MODELS = new Set<string>([', `export const OPENROUTER_MAIN_MODELS = ${json(routerModels)} as const;\nexport const OPENROUTER_MID_MODELS = [${json(helperModel)}] as const;\nexport const OPENROUTER_LOW_MODELS = [${json(helperModel)}] as const;\n\nconst ALL_MODELS = new Set<string>([\n    ...OPENROUTER_MAIN_MODELS,`);
const aliasSource = `export const LEGACY_MODEL_ALIASES: Readonly<Record<string, string>> = ${json(aliases, null, 4)};`;
for (const file of [be, fe]) replace(file, /^export const LEGACY_MODEL_ALIASES:[^\n]+ = \{\n[\s\S]*?^\};/gm, aliasSource);
replace(be, aliasSource, `${aliasSource}\n\nexport function canonicalModelId(model: string): string {\n    return Object.prototype.hasOwnProperty.call(LEGACY_MODEL_ALIASES, model) ? LEGACY_MODEL_ALIASES[model]! : model;\n}\n\nexport function transportForModel(model: string): "responses" | "messages" | "chat-completions" | "gemini" {\n    model = canonicalModelId(model);\n${models.map(m => `    if (model === ${json(m.id)}) return ${json(m.transport)};`).join('\n')}\n    const provider = providerForModel(model);\n    return provider === "openai" ? "responses" : provider === "claude" ? "messages" : provider === "openrouter" ? "chat-completions" : "gemini";\n}`);


// Match the exact gateway ID before the native compatibility paths. Ollama
// still dispatches separately in llm/index.ts and remains the only local path.
const dispatch = 'export function providerForModel(model: string): Provider {';
replace(be, dispatch, `${dispatch}\n    model = canonicalModelId(model);\n${models.map(m => `    if (model === ${json(m.id)}) return ${json(m.provider)};`).join('\n')}`);
replace(be, 'ALL_MODELS.has(naNastepce) || isOpenRouterModel(naNastepce) || isOllamaModel(naNastepce)',
  'ALL_MODELS.has(naNastepce) || isOllamaModel(naNastepce)');
replace(be, 'const naNastepce = id ? LEGACY_MODEL_ALIASES[id] ?? id : id;',
  'const naNastepce = id ? canonicalModelId(id) : id;');
const audit = 'backend/src/lib/routing/auditLlmRoute.ts';
replace(audit, 'import { OPENROUTER_PREFIX } from "../llm/models";', 'import { providerForModel } from "../llm/models";');
replace(audit, /    if \(model.startsWith\(OPENROUTER_PREFIX\)\)[^\n]*\n(?:    if \(model.startsWith[^\n]*\n){3}    return "unknown";/g,
  '    try {\n        const provider = providerForModel(model);\n        return provider === "gemini" ? "google" : provider === "claude" ? "anthropic" : provider;\n    } catch {\n        return "unknown";\n    }');

const rows = models.map(({ id, label, group }) => `    { id: ${json(id)}, label: ${json(label)}, group: ${json(group)} },`);
replace(fe, /\/\/ Lokalny \(Ollama\)[\s\S]*?^export const DEFAULT_MODEL_ID = "[^"]+";/gm,
  `// Shared logical choices; protocol and credential family are independent.\nexport const MODELS: ModelOption[] = [\n${rows.join('\n')}\n];\nexport const MAIN_MODELS = MODELS;\nexport const DEFAULT_MODEL_ID = ${json(defaultModel)};`);
replace(fe, 'const items = MODELS.filter(', 'const items = MAIN_MODELS.filter(');
const groupOrder = [...new Set(models.filter(m => m.picker).map(m => m.group))];
replace(fe, '    | "OpenAI";', '    | "OpenAI"\n    | "Automatyczny"\n    | "OpenLLM";');
replace(fe, /const GROUP_ORDER: ModelGroup\[\] = \[[^\]]+\];/g, `const GROUP_ORDER: ModelGroup[] = ${json(groupOrder)};`);
replace(account, /    const groups: \("Anthropic" \| "Google" \| "OpenAI"\)\[\] = \[[^\]]+\];/g,
  `    const groups = ${json(groupOrder)} as const;`);
replace('frontend/src/app/lib/modelAvailability.ts', '    if (group === "OpenRouter") return "openrouter";',
  '    if (group === "OpenRouter" || group === "Automatyczny" || group === "OpenLLM") return "openrouter";');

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
  pl: 'Tytuły czatów generuje automatycznie OpenLLM.', en: 'Chat titles are generated automatically by OpenLLM.',
  de: 'Chat-Titel werden automatisch von OpenLLM erstellt.', es: 'OpenLLM genera automáticamente los títulos de los chats.',
  fr: 'OpenLLM génère automatiquement les titres des conversations.', it: 'OpenLLM genera automaticamente i titoli delle chat.',
  pt: 'O OpenLLM gera automaticamente os títulos das conversas.',
};
for (const [locale, text] of Object.entries(titleHints)) {
  replace(`frontend/src/i18n/${locale}.ts`, /^        keysTitleGenHint:(?:\n            )?[^\n]+,$/gm, `        keysTitleGenHint: ${json(text)},`);
}

// Keep historical actual-model pricing. Dynamic Auto and retired logical routes
// have no fabricated static estimate; resolveCost reports unpriced unless a real
// provider cost is available.

// Align upstream compatibility specs with the changed contracts. Keep their
// native adapter, historical pricing, unknown-id and mirror coverage intact.
const mirror = 'backend/src/lib/llm/models-mirror.test.ts';
for (const tier of ['MAIN', 'MID', 'LOW']) replace(mirror, new RegExp(`expect\\(\\[\\.\\.\\.CLAUDE_${tier}_MODELS\\]\\)\\.toEqual\\(\\[[^\\]]+\\]\\);`, 'g'),
  `expect([...CLAUDE_${tier}_MODELS]).toEqual(["auto/claude-sonnet"]);`);
replace(mirror, 'expect(feIds.length).toBeGreaterThan(5);', 'expect(feIds.length).toBe(5);');
const routerTest = 'backend/src/lib/llm/openrouter.test.ts';
replace(routerTest, 'expect(resolveModel("gpt-5.5", "fb")).toBe("gpt-6.2-astra");', 'expect(resolveModel("gpt-5.5", "fb")).toBe("auto/gpt");');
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
for (const [asset, target] of [
  ['responses/native-auto-credentials.test.ts', 'backend/src/lib/llm/native-auto-credentials.test.ts'],
  ['catalog/native-auto-picker.test.tsx', 'frontend/src/app/components/assistant/native-auto-picker.test.tsx'],
]) changes.set(path.join(root, target), fs.readFileSync(new URL('../patches/' + asset, import.meta.url), 'utf8'));

for (const [file, text] of changes) fs.writeFileSync(file, text);
const credentialsPatch = fileURLToPath(new URL('../patches/responses-credentials.patch', import.meta.url));
const check = spawnSync('git', ['apply', '--check', credentialsPatch], { cwd: root, encoding: 'utf8' });
if (check.status === 0) {
  const applied = spawnSync('git', ['apply', credentialsPatch], { cwd: root, encoding: 'utf8' });
  if (applied.status !== 0) throw new Error(applied.stderr);
} else if (spawnSync('git', ['apply', '--reverse', '--check', credentialsPatch], { cwd: root }).status !== 0) {
  throw new Error('Responses credential-family patch drift: ' + check.stderr);
}
console.log(`Configured ${models.length} gateway routes and ${Object.keys(aliases).length} legacy migrations.`);
