import fs from "node:fs";
import path from "node:path";

const root = process.argv[2];
if (!root) throw new Error("Usage: node configure-model-catalog.mjs UPSTREAM_DIR");
// The following Auto catalog replaces these intermediate native choices. A
// repeated full overlay pass must preserve its final channel mapping.
if (fs.readFileSync(path.join(root, "backend/src/lib/llm/models.ts"), "utf8")
  .includes('export const OPENAI_MAIN_MODELS = ["auto/gpt"] as const;')) {
  console.log("Native Auto catalog already supersedes the intermediate model list.");
  process.exit(0);
}
const changes = new Map();
function replace(relative, before, after) {
  const file = path.join(root, relative);
  const original = changes.get(file) ?? fs.readFileSync(file, "utf8");
  if (original.includes(after)) return;
  if (original.split(before).length !== 2) throw new Error("Model catalog drift: " + relative + " / " + before);
  changes.set(file, original.replace(before, () => after));
}
const be = "backend/src/lib/llm/models.ts";
const fe = "frontend/src/app/components/assistant/ModelToggle.tsx";
replace(be,
  'export const GEMINI_MAIN_MODELS = [\n    "gemini-3.1-pro-preview",\n    "gemini-3-flash-preview",\n] as const;',
  'export const GEMINI_MAIN_MODELS = [\n    "gemini-4-hydrogen",\n    "gemini-4-neon",\n    "gemini-4-carbon",\n    "gemini-4-argon",\n] as const;');
replace(be, 'export const OPENAI_MAIN_MODELS = ["gpt-5.5", "gpt-5.4-mini"] as const;', 'export const OPENAI_MAIN_MODELS = ["gpt-6.2-astra", "gpt-6-astra"] as const;');
for (const [name, old, current] of [
  ["GEMINI_MID_MODELS", "gemini-3-flash-preview", "gemini-4-carbon"],
  ["GEMINI_LOW_MODELS", "gemini-3.1-flash-lite-preview", "gemini-4-argon"],
  ["OPENAI_MID_MODELS", "gpt-5.4-mini", "gpt-6-astra"],
  ["OPENAI_LOW_MODELS", "gpt-5.4-nano", "gpt-6-luna"],
]) replace(be, `export const ${name} = ["${old}"] as const;`, `export const ${name} = ["${current}"] as const;`);
for (const [name, current] of [["MAIN", "gpt-6.2-astra"], ["TITLE", "gemini-4-argon"], ["TABULAR", "gemini-4-hydrogen"]])
  replace(be, `export const DEFAULT_${name}_MODEL = "openrouter/google/gemini-3-flash-preview";`, `export const DEFAULT_${name}_MODEL = "${current}";`);
replace(be,
  '// Domyslne modele dla WSZYSTKICH zadan pomocniczych (glowny fallback, generowanie\n// tytulu czatu, przeglad tabelaryczny). Celowo OpenRouter, nie chmura-direct:\n// jeden klucz OPENROUTER_API_KEY Operatora pokrywa je wszystkie, wiec gdy mecenas\n// wybierze dowolny model, KAZDA funkcja dziala na tym samym kluczu. Wczesniej byly\n// to modele Gemini-direct (wlasny klucz Google) - bez tego klucza tytuly i tabela\n// cicho padaly, mimo ze czat na OpenRouterze dzialal ("wybieram model, a czesc\n// rzeczy nie dziala"). OpenRouter Gemini Flash = tani i szybki do zadan pomocniczych.',
  '// Current native defaults. All provider keys and endpoint overrides are\n// configured by the operator; model-to-upstream routing belongs to the gateway.');
const migrations = {
  "gpt-5.5": "gpt-6.2-astra", "gpt-5.4-mini": "gpt-6-astra", "gpt-5.4-nano": "gpt-6-luna",
  "gemini-3.1-pro-preview": "gemini-4-hydrogen", "gemini-3-flash-preview": "gemini-4-hydrogen",
  "gemini-3.1-flash-lite-preview": "gemini-4-argon",
};
const aliasAnchor = "export const LEGACY_MODEL_ALIASES: Readonly<Record<string, string>> = {";
for (const file of [be, fe]) {
  const aliases = Object.entries(migrations).filter(([old]) => file === be || old !== "gpt-5.4-nano")
    .map(([old, current]) => `    "${old}": "${current}",`).join("\n");
  replace(file, aliasAnchor, aliasAnchor + "\n" + aliases);
}
replace(fe,
  '    { id: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro (wlasny klucz Google)", group: "Google" },\n    { id: "gemini-3-flash-preview", label: "Gemini 3 Flash (wlasny klucz Google)", group: "Google" },',
  ['hydrogen','neon','carbon','argon'].map(x => `    { id: "gemini-4-${x}", label: "Gemini 4 ${x[0].toUpperCase()+x.slice(1)}", group: "Google" },`).join("\n"));
replace(fe,
  '    { id: "gpt-5.5", label: "GPT-5.5 (wlasny klucz OpenAI)", group: "OpenAI" },\n    { id: "gpt-5.4-mini", label: "GPT-5.4 Mini (wlasny klucz OpenAI)", group: "OpenAI" },',
  '    { id: "gpt-6.2-astra", label: "GPT-6.2 Astra", group: "OpenAI" },\n    { id: "gpt-6-astra", label: "GPT-6 Astra", group: "OpenAI" },');
replace(fe, 'export const DEFAULT_MODEL_ID = "openrouter/google/gemini-3-flash-preview";', 'export const DEFAULT_MODEL_ID = "gpt-6.2-astra";');
replace(fe,
  '// Domyslny model: OpenRouter Gemini 3 Flash - tani i szybki, jeden klucz Operatora\n// pokrywa wszystkie modele OpenRouter, wiec dziala "z pudelka". Wczesniej domyslny\n// byl Gemini-direct (gemini-3-flash-preview), ktory wymaga osobnego klucza Google\n// -> swiezy build padal na starcie. Mecenas zmienia model jednym klikiem (Sonnet,\n// Bielik lokalny itd.) jesli chce mocniejszy/zero-cloud.',
  '// Native default, mirrored in the backend. The configured gateway determines\n// its upstream route; the existing OpenRouter choices remain unchanged.');
for (const file of [
  "frontend/src/contexts/UserProfileContext.tsx",
  "frontend/src/app/components/tabular/TRChatPanel.tsx",
  "frontend/src/app/components/tabular/TabularReviewView.tsx",
  "frontend/src/app/(pages)/account/models/page.tsx",
]) replace(file, '"gemini-3-flash-preview"', '"gemini-4-hydrogen"');
// Keep the upstream regression assertion aligned with the intentional legacy migration.
replace("backend/src/lib/llm/openrouter.test.ts",
  'expect(resolveModel("gpt-5.5", "fb")).toBe("gpt-5.5");',
  'expect(resolveModel("gpt-5.5", "fb")).toBe("gpt-6.2-astra");');
replace("backend/src/routes/chat-title-masking.test.ts",
  'import { chatRouter } from "../routes/chat";',
  'import { chatRouter } from "../routes/chat";\nimport { egressForModel } from "../lib/routing/egress";');
replace("backend/src/routes/chat-title-masking.test.ts",
  'expect(calls[0]!.model).toMatch(/^openrouter\\//); // model chmurowy',
  'expect(egressForModel(calls[0]!.model)).toBe("us-with-dpa"); // cloud classification is the contract');
for (const [file, content] of changes) fs.writeFileSync(file, content);
console.log("Updated native model catalog (" + changes.size + " files), preserving OpenRouter choices.");
