#!/usr/bin/env node
// Runtime LLM contract: default/helper/tabular models come from the
// exchangeable patron/llm.json bind (PATRON_LLM_CONFIG), not a hardcoded
// catalog overlay. Secrets stay in backend.env, referenced by env-var name.
import fs from 'node:fs';
import path from 'node:path';
const root = process.argv[2];
if (!root) throw new Error('Usage: configure-llm-runtime.mjs <temporary-patron-checkout>');
const file = path.join(root, 'backend/src/lib/llm/models.ts');
let source = fs.readFileSync(file, 'utf8');
const replace = (before, after) => {
  if (source.includes(after)) return;
  if (source.split(before).length !== 2) throw new Error('Expected one llm-runtime patch anchor: ' + before);
  source = source.replace(before, () => after);
};
replace('import type { Provider } from "./types";',
  'import fs from "node:fs";\nimport type { Provider } from "./types";');
const fallback = '"openrouter/google/gemini-3-flash-preview"';
replace('export const DEFAULT_MAIN_MODEL = ' + fallback + ';',
  'function runtimeModel(key: string, fallback: string): string {\n' +
  '    try {\n' +
  '        const configPath = process.env.PATRON_LLM_CONFIG;\n' +
  '        if (!configPath) return fallback;\n' +
  '        const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));\n' +
  '        const value = parsed?.models?.[key];\n' +
  '        return typeof value === "string" && value ? value : fallback;\n' +
  '    } catch { return fallback; }\n' +
  '}\n' +
  'export const DEFAULT_MAIN_MODEL = runtimeModel("default", ' + fallback + ');');
replace('export const DEFAULT_TITLE_MODEL = ' + fallback + ';',
  'export const DEFAULT_TITLE_MODEL = runtimeModel("helper", ' + fallback + ');');
replace('export const DEFAULT_TABULAR_MODEL = ' + fallback + ';',
  'export const DEFAULT_TABULAR_MODEL = runtimeModel("tabular", runtimeModel("helper", ' + fallback + '));');
fs.writeFileSync(file, source);
console.log('Configured runtime llm.json default models.');
