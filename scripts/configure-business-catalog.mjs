// A repeatable source overlay; native OmniRoute Auto owns candidate selection.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import catalog from '../overlay/windows/catalog.cjs';
const root = process.argv[2];
if (!root) throw Error('Usage: configure-business-catalog.mjs UPSTREAM_DIR');
const recipeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const changes = new Map();
const read = file => changes.get(path.join(root, file)) ?? fs.readFileSync(path.join(root, file), 'utf8');
function replace(file, before, after) {
  const source = read(file);
  if (source.includes(after)) return;
  if (source.split(before).length !== 2) throw Error('Auto catalog drift: ' + file);
  changes.set(path.join(root, file), source.replace(before, () => after));
}
function block(file, pattern, after) {
  const source = read(file);
  if (source.split(after).length === 2) return;
  const matches = [...source.matchAll(pattern)];
  if (matches.length !== 1) throw Error('Auto catalog structure changed: ' + file);
  if (matches[0][0] !== after) changes.set(path.join(root, file), source.replace(pattern, () => after));
}
const backend = 'backend/src/lib/llm/models.ts';
const frontend = 'frontend/src/app/components/assistant/ModelToggle.tsx';
const { choices, main, auxiliary, routes, aliases } = catalog;
for (const [family, route] of [['OPENAI', routes.openai], ['CLAUDE', routes.claude], ['GEMINI', routes.gemini]]) {
  for (const tier of ['MAIN', 'MID', 'LOW']) block(backend,
    new RegExp(`export const ${family}_${tier}_MODELS = \\[[^\\]]*\\] as const;`, 'g'),
    `export const ${family}_${tier}_MODELS = [${JSON.stringify(route)}] as const;`);
}
for (const [name, id] of [['MAIN', main], ['TITLE', auxiliary], ['TABULAR', auxiliary]]) {
  block(backend, new RegExp(`export const DEFAULT_${name}_MODEL = "[^"]+";`, 'g'), `export const DEFAULT_${name}_MODEL = ${JSON.stringify(id)};`);
}
replace(backend, 'export function providerForModel(model: string): Provider {',
  'export function providerForModel(model: string): Provider {\n    // Native Auto channel IDs retain their family protocol and key.\n    if (model === "auto/gpt") return "openai";\n    if (model === "auto/claude-sonnet") return "claude";\n    if (model === "auto/gemini") return "gemini";');
replace('backend/src/lib/routing/auditLlmRoute.ts', 'export function providerLabelForModel(model: string): string {',
  'export function providerLabelForModel(model: string): string {\n    if (model === "auto/gpt") return "openai";\n    if (model === "auto/claude-sonnet") return "anthropic";\n    if (model === "auto/gemini") return "google";');
const aliasBlock = 'export const LEGACY_MODEL_ALIASES: Readonly<Record<string, string>> = {\n'
  + Object.entries(aliases).map(([id, route]) => `    ${JSON.stringify(id)}: ${JSON.stringify(route)},`).join('\n') + '\n};';
for (const file of [backend, frontend]) block(file, /export const LEGACY_MODEL_ALIASES: Readonly<Record<string, string>> = \{[\s\S]*?\n\};/g, aliasBlock);
block(frontend, /export const MODELS: ModelOption\[\] = \[[\s\S]*?\n\];/g,
  'export const MODELS: ModelOption[] = [\n' + choices.map(x => `    { id: ${JSON.stringify(x.id)}, label: ${JSON.stringify(x.label)}, group: ${JSON.stringify(x.group)} },`).join('\n') + '\n];');
block(frontend, /export const DEFAULT_MODEL_ID = "[^"]+";/g, `export const DEFAULT_MODEL_ID = ${JSON.stringify(main)};`);
block(frontend, /const GROUP_ORDER: ModelGroup\[\] = \[[\s\S]*?\n\];/g,
  'const GROUP_ORDER: ModelGroup[] = ["OpenRouter", "OpenAI", "Anthropic", "Google"];');
const account = 'frontend/src/app/(pages)/account/models/page.tsx';
block(account, /    const groups: \([^\n]+\)\[\] = \[[\s\S]*?\n    \];/g,
  '    const groups: ("OpenRouter" | "Anthropic" | "Google" | "OpenAI")[] = [\n        "OpenRouter",\n        "OpenAI",\n        "Anthropic",\n        "Google",\n    ];');
for (const file of ['frontend/src/contexts/UserProfileContext.tsx', 'frontend/src/app/components/tabular/TRChatPanel.tsx', 'frontend/src/app/components/tabular/TabularReviewView.tsx', account]) {
  const source = read(file);
  const result = source.replace(/"(?:gemini-3-flash-preview|gemini-4-hydrogen|openrouter\/patron-free-llm)"/g, JSON.stringify(auxiliary));
  if (!result.includes(JSON.stringify(auxiliary))) throw Error('Missing auxiliary default: ' + file);
  if (source !== result) changes.set(path.join(root, file), result);
}
for (const file of ['backend/schema.sql', 'backend/src/lib/db/schema.sqlite.ts']) {
  block(file, /tabular_model text not null default '[^']+'/g, `tabular_model text not null default '${auxiliary}'`);
}
replace('backend/src/routes/user.ts', '    user_id: userId,\n    tier: "Free",', '    user_id: userId,\n    tabular_model: DEFAULT_TABULAR_MODEL,\n    tier: "Free",');
const settings = 'backend/src/lib/userSettings.ts';
block(settings, /function resolveTitleModel\([^)]*\): string \{[\s\S]*?\n\}/g,
  'function resolveTitleModel(): string {\n    return DEFAULT_TITLE_MODEL;\n}');
replace(settings, '    DEFAULT_TABULAR_MODEL,\n    OPENAI_LOW_MODELS,\n    CLAUDE_LOW_MODELS,\n    type UserApiKeys,', '    DEFAULT_TABULAR_MODEL,\n    type UserApiKeys,');
replace(settings, 'title_model: resolveTitleModel(api_keys),', 'title_model: resolveTitleModel(),');
const hints = {
  pl: 'Tytuły czatów generuje automatycznie OpenLLM.', en: 'OpenLLM generates chat titles automatically.',
  de: 'OpenLLM erstellt automatisch Chat-Titel.', es: 'OpenLLM genera automáticamente los títulos de los chats.',
  fr: 'OpenLLM génère automatiquement les titres des conversations.', it: 'OpenLLM genera automaticamente i titoli delle chat.',
  pt: 'O OpenLLM gera automaticamente os títulos das conversas.',
};
for (const [locale, hint] of Object.entries(hints)) block(`frontend/src/i18n/${locale}.ts`, /^        keysTitleGenHint:(?:\n            )?[^\n]+,$/gm, `        keysTitleGenHint: ${JSON.stringify(hint)},`);
// Update upstream regression expectations for this intentionally replaced catalog;
// preserve unrelated provider, security and pricing tests.
const aliasTest = 'frontend/src/app/components/assistant/model-aliases.test.ts';
for (const [old, route] of [['openrouter/anthropic/claude-opus-4.8', auxiliary], ['openrouter/anthropic/claude-sonnet-4.6', auxiliary], ['claude-opus-4-8', routes.claude], ['claude-sonnet-4-6', routes.claude]]) {
  block(aliasTest, new RegExp(`expect\\(dozwolonyModel\\("${old.replaceAll('.', '\\.')}"\\)\\)\\.toBe\\("[^"]+"\\);`, 'g'), `expect(dozwolonyModel("${old}")).toBe("${route}");`);
}
const mirror = 'backend/src/lib/llm/models-mirror.test.ts';
for (const tier of ['MAIN', 'MID', 'LOW']) block(mirror, new RegExp(`expect\\(\\[\\.\\.\\.CLAUDE_${tier}_MODELS\\]\\)\\.toEqual\\(\\[[^\\]]*\\]\\);`, 'g'), `expect([...CLAUDE_${tier}_MODELS]).toEqual(["${routes.claude}"]);`);
replace(mirror, 'expect(feIds.length).toBeGreaterThan(5);', 'expect(feIds.length).toBeGreaterThanOrEqual(5);');
block('backend/src/lib/llm/openrouter.test.ts', /expect\(resolveModel\("gpt-5\.5", "fb"\)\)\.toBe\("[^"]+"\);/g, 'expect(resolveModel("gpt-5.5", "fb")).toBe("auto/gpt");');
replace('backend/src/routes/draft-model-project.test.ts', 'const CLOUD = "openrouter/google/gemini-3-flash-preview";', `const CLOUD = "${auxiliary}";`);
for (const [file, contents] of changes) fs.writeFileSync(file, contents);
for (const test of ['auto-channel-contract.test.ts', 'auto-routing-metadata.test.ts'])
  fs.copyFileSync(path.join(recipeRoot, 'patches/catalog', test), path.join(root, 'backend/src/lib/llm', test));
console.log('Configured five native Auto channels, family key mapping, saved-choice migration and OpenLLM auxiliary defaults.');
