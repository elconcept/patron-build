import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const backendFiles = [
  "lib/llm/openai.js", "lib/llm/openrouter.js", "lib/llm/claude.js",
  "lib/llm/gemini.js", "lib/llm/models.js", "lib/llm/pricing.js", "lib/convert/ocrRunner.js",
  "lib/documentIngest.js", "lib/chat/tool-dispatch.js", "lib/convert/toMarkdown.js",
];
const googleBefore = '{id:"gemini-3.1-pro-preview",label:"Gemini 3.1 Pro (wlasny klucz Google)",group:"Google"},{id:"gemini-3-flash-preview",label:"Gemini 3 Flash (wlasny klucz Google)",group:"Google"}';
const googleAfter = ["hydrogen", "neon", "carbon", "argon"].map((id) => `{id:"gemini-4-${id}",label:"Gemini 4 ${id[0].toUpperCase() + id.slice(1)}",group:"Google"}`).join(",");
const openaiBefore = '{id:"gpt-5.5",label:"GPT-5.5 (wlasny klucz OpenAI)",group:"OpenAI"},{id:"gpt-5.4-mini",label:"GPT-5.4 Mini (wlasny klucz OpenAI)",group:"OpenAI"}';
const openaiAfter = '{id:"gpt-6.2-astra",label:"GPT-6.2 Astra",group:"OpenAI"},{id:"gpt-6-astra",label:"GPT-6 Astra",group:"OpenAI"}';
const aliases = {
  "gpt-5.5": "gpt-6.2-astra", "gpt-5.4-mini": "gpt-6-astra",
  "gemini-3.1-pro-preview": "gemini-4-hydrogen", "gemini-3-flash-preview": "gemini-4-hydrogen",
  "gemini-3.1-flash-lite-preview": "gemini-4-argon",
};

export function patchBuiltUi(original) {
  let result = original;
  const oldPicker = original.includes(googleBefore) || original.includes(openaiBefore);
  const newPicker = original.includes(googleAfter) || original.includes(openaiAfter);
  if (oldPicker) {
    for (const anchor of [googleBefore, openaiBefore, '={"claude-opus-4-8"']) {
      if (original.split(anchor).length !== 2) throw new Error("Installed model picker differs from PATRON 1.4.0");
    }
    result = result.replace(googleBefore, googleAfter).replace(openaiBefore, openaiAfter);
    result = result.replace('={"claude-opus-4-8"', `={${JSON.stringify(aliases).slice(1, -1)},"claude-opus-4-8"`);
  } else if (newPicker && !(original.includes(googleAfter) && original.includes(openaiAfter))) {
    throw new Error("Installed model picker differs from PATRON 1.4.0 maintenance");
  }
  if (oldPicker || newPicker) {
    const defaultAnchor = /="(?:openrouter\/google\/gemini-3-flash-preview|gemini-4-neon|gpt-6.2-astra)",(?=[\w$]+=new Set\()/g;
    if ([...result.matchAll(defaultAnchor)].length !== 1) throw new Error("Installed picker default anchor changed");
    result = result.replace(defaultAnchor, '="gpt-6.2-astra",');
    result = result.replaceAll('"gemini-3-flash-preview":"gemini-4-carbon"', '"gemini-3-flash-preview":"gemini-4-hydrogen"');
  }
  // Carbon remains an explicit selectable choice; defaults and the retired
  // Google Flash alias use available Hydrogen. OpenRouter IDs are untouched.
  return result.replace(/(\btabularModel(?:\?\?|:))"(?:gemini-3-flash-preview|gemini-4-carbon)"/g, '$1"gemini-4-hydrogen"');
}

const sha = (content) => crypto.createHash("sha256").update(content).digest("hex");
function cacheDirectories(userData) {
  if (!userData || !path.isAbsolute(userData) ||
      !fs.existsSync(path.join(userData, "patron.db")) ||
      !fs.existsSync(path.join(userData, "Preferences"))) {
    throw new Error("An explicit absolute Patron profile directory with patron.db and Preferences is required");
  }
  fs.accessSync(userData, fs.constants.W_OK);
  return ["Cache", "Code Cache"].map((name) => path.join(userData, name));
}

export function clearElectronCaches(userData) {
  // Next serves the existing chunk URLs with immutable cache headers. Remove
  // only compiled code/HTTP caches after an in-place patch; preserve user state.
  for (const directory of cacheDirectories(userData)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

function requireStoppedApp(resources) {
  if (process.platform !== "win32") return;
  const probe = spawnSync("powershell.exe", ["-NoProfile", "-Command", "@((Get-Process -Name PATRON -ErrorAction SilentlyContinue) | Select-Object -ExpandProperty Path) | ConvertTo-Json -Compress"], { encoding: "utf8" });
  if (probe.status !== 0) throw new Error("Could not verify PATRON is stopped");
  const running = probe.stdout.trim() ? JSON.parse(probe.stdout) : [];
  const expected = path.resolve(resources, "../PATRON.exe").toLowerCase();
  if ([running].flat().some((file) => typeof file === "string" && path.resolve(file).toLowerCase() === expected)) {
    throw new Error("Stop the installed PATRON application before applying maintenance");
  }
}

function installedVersion(resources) {
  const fd = fs.openSync(path.join(resources, "app.asar"), "r");
  try {
    const header = Buffer.alloc(16);
    fs.readSync(fd, header, 0, 16, 0);
    const json = Buffer.alloc(header.readUInt32LE(12));
    fs.readSync(fd, json, 0, json.length, 16);
    const file = JSON.parse(json).files["package.json"];
    const bytes = Buffer.alloc(file.size);
    fs.readSync(fd, bytes, 0, bytes.length, 8 + header.readUInt32LE(4) + Number(file.offset));
    return JSON.parse(bytes).version;
  } finally { fs.closeSync(fd); }
}

function main() {
  const [mode, directory, payloadFile, userData] = process.argv.slice(2);
  if (!directory || !payloadFile || !["--package", "--apply"].includes(mode) || (mode === "--apply" && !userData)) {
    throw new Error("Usage: windows-maintenance.mjs --package UPSTREAM_DIR PAYLOAD.json | --apply INSTALLED_RESOURCES PAYLOAD.json ABSOLUTE_ELECTRON_USER_DATA_DIR");
  }
  if (mode === "--package") {
    const files = Object.fromEntries(backendFiles.map((file) => {
      const content = fs.readFileSync(path.join(directory, "backend/dist", file), "utf8");
      return [file, { content, sha256: sha(content) }];
    }));
    fs.writeFileSync(payloadFile, JSON.stringify({ format: 1, appVersion: "1.4.0", files }));
    console.log(JSON.stringify({ packaged: backendFiles.length }));
    return;
  }
  cacheDirectories(userData);
  requireStoppedApp(directory);
  const payload = JSON.parse(fs.readFileSync(payloadFile, "utf8"));
  if (payload.format !== 1 || installedVersion(directory) !== payload.appVersion) throw new Error("Installed version does not match maintenance payload");
  if (Object.keys(payload.files).sort().join("\n") !== [...backendFiles].sort().join("\n")) throw new Error("Unexpected backend file list");
  const changes = new Map();
  for (const file of backendFiles) {
    const item = payload.files[file];
    if (sha(item.content) !== item.sha256) throw new Error("Payload checksum mismatch: " + file);
    const target = path.join(directory, "backend/dist", file);
    fs.accessSync(target, fs.constants.W_OK);
    changes.set(target, item.content);
  }
  let pickers = 0;
  function inspect(folder) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) inspect(file);
      else if (entry.name.endsWith(".js")) {
        const before = fs.readFileSync(file, "utf8");
        if (before.includes(googleBefore) || before.includes(googleAfter)) pickers++;
        const after = patchBuiltUi(before);
        if (after !== before) {
          fs.accessSync(file, fs.constants.W_OK);
          changes.set(file, after);
        }
      }
    }
  }
  for (const area of ["server/chunks", "static/chunks"]) inspect(path.join(directory, "frontend/.next", area));
  if (pickers !== 2) throw new Error("Expected both server and browser model-picker chunks, found " + pickers);
  // The caller stops PATRON first. All paths, checksums and UI anchors have
  // been checked before any modification; no backup files are created.
  for (const [file, content] of changes) fs.writeFileSync(file, content);
  clearElectronCaches(userData);
  console.log(JSON.stringify({ patchedFiles: changes.size, modelPickers: pickers, backendFiles: backendFiles.length, clearedCaches: ["Cache", "Code Cache"] }));
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) main();
