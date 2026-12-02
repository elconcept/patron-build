import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { stripTypeScriptTypes } from "node:module";
const root = path.resolve(process.argv[2] || "");
if (!process.argv[2]) throw new Error("Usage: node --experimental-vm-modules verify-model-catalog.mjs UPSTREAM_DIR");
const backend = fs.readFileSync(path.join(root, "backend/src/lib/llm/models.ts"), "utf8");
const frontend = fs.readFileSync(path.join(root, "frontend/src/app/components/assistant/ModelToggle.tsx"), "utf8");
const module = new vm.SourceTextModule(stripTypeScriptTypes(backend));
await module.link(() => { throw new Error("Unexpected runtime dependency"); });
await module.evaluate();
const models = module.namespace;
// Reapplying source overlays can encounter the final gateway catalog rather
// than this intermediate catalog. Verify that contract before accepting it.
if (models.DEFAULT_MAIN_MODEL === 'auto/subscription') {
  await import('./verify-business-catalog.mjs');
  process.exit(0);
}
const google = ["gemini-4-hydrogen", "gemini-4-neon", "gemini-4-carbon", "gemini-4-argon"];
assert.deepEqual(Array.from(models.GEMINI_MAIN_MODELS), google);
const businessOverlay = Array.from(models.OPENAI_MAIN_MODELS).includes("gpt-business");
const openai = businessOverlay
  ? ["gpt-business", "gpt-6.2-astra-low", "gpt-6.2-astra-medium", "gpt-6.2-astra-high",
    "gpt-6.2-astra-xhigh", "gpt-6-astra-low", "gpt-6-astra-medium", "gpt-6-astra-high", "gpt-6-astra-xhigh"]
  : ["gpt-6.2-astra", "gpt-6-astra"];
assert.deepEqual(Array.from(models.OPENAI_MAIN_MODELS), openai);
const visible = [...frontend.matchAll(/\bid: "([^"]+)"/g)].map(m => m[1]);
for (const id of [...google, ...openai]) {
  assert.ok(visible.includes(id), `frontend missing ${id}`);
  assert.equal(models.resolveModel(id, "FALLBACK"), id);
}
for (const [old, current] of Object.entries({
  "gpt-5.5": businessOverlay ? "gpt-6.2-astra-medium" : "gpt-6.2-astra",
  "gpt-5.4-mini": businessOverlay ? "gpt-6-astra-medium" : "gpt-6-astra",
  "gpt-5.4-nano": businessOverlay ? "gpt-6-astra-low" : "gpt-6-luna",
  "gemini-3.1-pro-preview": "gemini-4-hydrogen", "gemini-3-flash-preview": "gemini-4-hydrogen",
  "gemini-3.1-flash-lite-preview": "gemini-4-argon",
})) {
  assert.equal(models.resolveModel(old, "FALLBACK"), current);
  assert.equal(models.providerForModel(current), models.providerForModel(old));
  if (visible.includes(current)) assert.ok(frontend.includes(`"${old}": "${current}"`));
}
assert.equal(models.DEFAULT_MAIN_MODEL, businessOverlay ? "gpt-business" : "gpt-6.2-astra");
const auxiliary = businessOverlay ? "openrouter/patron-free-llm" : "gemini-4-hydrogen";
assert.equal(models.DEFAULT_TITLE_MODEL, businessOverlay ? auxiliary : "gemini-4-argon");
assert.equal(models.DEFAULT_TABULAR_MODEL, auxiliary);
assert.ok(frontend.includes(`DEFAULT_MODEL_ID = "${businessOverlay ? "gpt-business" : "gpt-6.2-astra"}"`));
for (const relative of ["backend/schema.sql", "backend/src/lib/db/schema.sqlite.ts"]) {
  const schema = fs.readFileSync(path.join(root, relative), "utf8");
  const savedDefault = schema.match(/tabular_model[^\r\n,]*\bDEFAULT\s+'([^']+)'/i)?.[1];
  assert.ok(savedDefault, `tabular schema default missing in ${relative}`);
  assert.equal(models.resolveModel(savedDefault, models.DEFAULT_TABULAR_MODEL), auxiliary);
}
if (businessOverlay) {
  assert.deepEqual(visible.filter(id => id.startsWith("openrouter/")), ["openrouter/patron-free-llm"]);
} else {
  assert.ok(visible.includes("openrouter/google/gemini-3-flash-preview"));
  assert.ok(visible.includes("openrouter/anthropic/claude-opus-5.5"));
}
assert.deepEqual(Array.from(models.CLAUDE_MAIN_MODELS), businessOverlay
  ? ["claude-fable-5-1", "claude-opus-5-5", "claude-sonnet-5-5"]
  : ["claude-opus-5-5", "claude-sonnet-5-5"]);
console.log("Model catalog verified: native choices, frontend/backend parity, same-provider legacy migration and auxiliary defaults; compatible with the subsequent Business/free overlay.");
