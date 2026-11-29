import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as maintenance from "./windows-maintenance.mjs";
import { patchBuiltUi } from "./windows-maintenance.mjs";

const compiled = 'let models=[{id:"openrouter/google/gemini-3-flash-preview",label:"Gemini 3 Flash",group:"OpenRouter"},{id:"gemini-3.1-pro-preview",label:"Gemini 3.1 Pro (wlasny klucz Google)",group:"Google"},{id:"gemini-3-flash-preview",label:"Gemini 3 Flash (wlasny klucz Google)",group:"Google"},{id:"gpt-5.5",label:"GPT-5.5 (wlasny klucz OpenAI)",group:"OpenAI"},{id:"gpt-5.4-mini",label:"GPT-5.4 Mini (wlasny klucz OpenAI)",group:"OpenAI"}],defaultModel="openrouter/google/gemini-3-flash-preview",allowed=new Set(models.map(x=>x.id)),aliases={"claude-opus-4-8":"claude-opus-5-5"};return {models,defaultModel,aliases};';

test("installed model selection uses new native IDs while retaining the OpenRouter choice", () => {
  const result = Function(patchBuiltUi(compiled))();
  assert.deepEqual(result.models.filter((x) => x.group === "Google").map((x) => x.id), ["gemini-4-hydrogen", "gemini-4-neon", "gemini-4-carbon", "gemini-4-argon"]);
  assert.deepEqual(result.models.filter((x) => x.group === "OpenAI").map((x) => x.id), ["gpt-6.2-astra", "gpt-6-astra"]);
  assert.deepEqual(result.models[0], { id: "openrouter/google/gemini-3-flash-preview", label: "Gemini 3 Flash", group: "OpenRouter" });
  assert.equal(result.defaultModel, "gpt-6.2-astra");
  assert.equal(result.aliases["gemini-3-flash-preview"], "gemini-4-hydrogen");
  assert.equal(result.aliases["gpt-5.5"], "gpt-6.2-astra");
  assert.equal(patchBuiltUi(patchBuiltUi(compiled)), patchBuiltUi(compiled));
});

test("upstream picker drift refuses partial model replacement", () => {
  assert.throws(() => patchBuiltUi(compiled.replace('defaultModel="openrouter/google/gemini-3-flash-preview"', 'defaultModel="different"')), /default anchor changed/);
});

test("tabular fallback migration does not rewrite an OpenRouter slug", () => {
  assert.equal(patchBuiltUi('let p={tabularModel:"gemini-3-flash-preview"};return [p?.tabularModel??"gemini-3-flash-preview","openrouter/google/gemini-3-flash-preview"];'), 'let p={tabularModel:"gemini-4-hydrogen"};return [p?.tabularModel??"gemini-4-hydrogen","openrouter/google/gemini-3-flash-preview"];');
});

test("upgrading the first maintenance version changes defaults without changing Carbon choices", () => {
  const firstPicker = patchBuiltUi(compiled).replace('defaultModel="gpt-6.2-astra"', 'defaultModel="gemini-4-neon"').replace('"gemini-3-flash-preview":"gemini-4-hydrogen"', '"gemini-3-flash-preview":"gemini-4-carbon"');
  const first = 'let p={tabularModel:"gemini-4-carbon"};let tab=p?.tabularModel??"gemini-4-carbon";' + firstPicker.replace('return {models,defaultModel,aliases};', 'return {models,defaultModel,aliases,tab};');
  const upgraded = patchBuiltUi(first);
  const result = Function(upgraded)();
  assert.equal(result.defaultModel, "gpt-6.2-astra");
  assert.equal(result.tab, "gemini-4-hydrogen");
  assert.ok(result.models.some(model => model.id === "gemini-4-carbon"));
  assert.equal(result.aliases["gemini-3-flash-preview"], "gemini-4-hydrogen");
  assert.equal(patchBuiltUi(upgraded), upgraded);
});

test("cache invalidation preserves the database, sessions and local storage", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "patron-profile-cache-test-"));
  try {
    const files = ["patron.db", "patron.db-wal", "Preferences", "Local Storage/leveldb/data", "Session Storage/session", "Network/Cookies", "GPUCache/data", "Cache/Cache_Data/entry", "Code Cache/js/entry"];
    for (const file of files) {
      fs.mkdirSync(path.dirname(path.join(userData, file)), { recursive: true });
      fs.writeFileSync(path.join(userData, file), `retain-${file}`);
    }
    maintenance.clearElectronCaches(userData);
    assert.equal(fs.existsSync(path.join(userData, "Cache")), false);
    assert.equal(fs.existsSync(path.join(userData, "Code Cache")), false);
    for (const file of files.slice(0, 7)) assert.equal(fs.readFileSync(path.join(userData, file), "utf8"), `retain-${file}`);
    maintenance.clearElectronCaches(userData);
    assert.equal(fs.readFileSync(path.join(userData, "patron.db"), "utf8"), "retain-patron.db");
  } finally { fs.rmSync(userData, { recursive: true, force: true }); }
});

test("cache invalidation rejects a directory that is not a Patron profile", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "not-patron-profile-"));
  try {
    fs.mkdirSync(path.join(folder, "Cache"));
    fs.writeFileSync(path.join(folder, "Cache/keep"), "unrelated");
    assert.throws(() => maintenance.clearElectronCaches(folder), /Patron profile/);
    assert.equal(fs.readFileSync(path.join(folder, "Cache/keep"), "utf8"), "unrelated");
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

test("packaging a maintenance payload does not require an installed Electron profile", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "patron-package-test-"));
  try {
    const files = ["lib/llm/openai.js", "lib/llm/openrouter.js", "lib/llm/claude.js", "lib/llm/gemini.js", "lib/llm/models.js", "lib/llm/pricing.js", "lib/convert/ocrRunner.js", "lib/convert/toMarkdown.js", "lib/documentIngest.js", "lib/chat/tool-dispatch.js"];
    for (const file of files) {
      const target = path.join(root, "backend/dist", file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, "module.exports = {};\n");
    }
    const payloadFile = path.join(root, "payload.json");
    const result = spawnSync(process.execPath, [fileURLToPath(new URL("./windows-maintenance.mjs", import.meta.url)), "--package", root, payloadFile], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const payload = JSON.parse(fs.readFileSync(payloadFile, "utf8"));
    assert.deepEqual(Object.keys(payload.files).sort(), files.sort());
    assert.equal(payload.files["lib/llm/pricing.js"].content, "module.exports = {};\n");
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
