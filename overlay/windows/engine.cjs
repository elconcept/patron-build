'use strict';
// Electron virtualizes ordinary fs access to ASAR paths. This engine operates
// on the physical installed archive; never change global process.noAsar.
const fs = require(process.versions.electron ? 'original-fs' : 'node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { parseEnv } = require('node:util');

const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
const normalize = value => value.replace(/\r\n/g, '\n');
const PRIVATE_KEYS = new Set([
  'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY',
  'OPENAI_BASE_URL', 'ANTHROPIC_BASE_URL', 'GOOGLE_GEMINI_BASE_URL', 'GEMINI_BASE_URL', 'OPENROUTER_BASE_URL',
  'PATRON_OCR_CMD', 'TESSDATA_PREFIX', 'PATRON_OCR_RELAY_URL', 'PATRON_OCR_RELAY_TOKEN',
  'PATRON_OCR_SERVICE_URL', 'PATRON_OCR_SERVICE_TOKEN',
]);

function parsePrivateEnv(text) {
  return Object.fromEntries(Object.entries(parseEnv(text)).filter(([key]) => PRIVATE_KEYS.has(key) || /^PATRON_(?:OCR|MCP)_[A-Z0-9_]+$/.test(key)));
}
function serializePrivateEnv(env) {
  return Object.entries(env).map(([key, value]) => {
    const quote = ["'", '"', '`'].find(candidate => !value.includes(candidate));
    if (!quote) throw Error('Environment value cannot be represented safely');
    return key + '=' + quote + value + quote;
  }).join('\n') + '\n';
}

function safeChild(root, relative) {
  if (path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) throw Error('Invalid overlay path');
  return path.join(root, relative);
}

function patchText(original, hunks, label) {
  let result = normalize(original);
  for (const { before, after } of hunks) {
    if (!before || !after) throw Error('Invalid contextual recipe: ' + label);
    const hasAfter = result.split(after).length - 1;
    if (hasAfter === 1) continue;
    const hasBefore = result.split(before).length - 1;
    if (hasBefore !== 1 || hasAfter > 1) throw Error('Overlay incompatible with upstream: ' + label);
    result = result.replace(before, () => after);
  }
  return original.includes('\r\n') ? result.replace(/\n/g, '\r\n') : result;
}

function planBackend(resources, recipes) {
  const changes = new Map();
  for (const item of recipes.backend) {
    const target = safeChild(path.join(resources, 'backend/dist'), item.path);
    const before = fs.readFileSync(target, 'utf8');
    const label = 'backend/' + item.path;
    let after;
    try { after = patchText(before, item.hunks, label); }
    catch (error) {
      // Every candidate starts from untouched bytes; never combine partial
      // attempts. Existing contextual upgrades keep their previous behavior.
      if (item.upgradeHunks) {
        try {
          const candidate = patchText(before, item.upgradeHunks, label);
          if (patchText(candidate, item.hunks, label) === candidate) after = candidate;
        } catch { /* an explicit historical variant may apply instead */ }
      }
      if (after === undefined) {
        const digest = sha256(normalize(before));
        const variants = (item.upgradeVariants || []).filter(variant => variant.fromSha256 === digest);
        if (variants.length !== 1) throw error;
        after = patchText(before, variants[0].hunks, label);
        if (sha256(normalize(after)) !== item.configuredSha256) throw Error('Overlay variant output digest mismatch: ' + label);
        if (patchText(after, item.hunks, label) !== after) throw error;
      }
    }
    new vm.Script(after, { filename: 'backend/' + item.path });
    if (after !== before) { fs.accessSync(target, fs.constants.W_OK); changes.set(target, after); }
  }
  return changes;
}

function writeAtomic(file, data) {
  const temporary = file + '.overlay-tmp-' + process.pid;
  try { fs.writeFileSync(temporary, data); fs.renameSync(temporary, file); }
  finally { fs.rmSync(temporary, { force: true }); }
}

function applyPlan(plan) { for (const [file, contents] of plan) writeAtomic(file, contents); }

function readArchive(buffer) {
  if (buffer.length < 16 || buffer.readUInt32LE(0) !== 4) throw Error('Invalid ASAR header');
  const start = 8 + buffer.readUInt32LE(4);
  const jsonLength = buffer.readUInt32LE(12);
  if (start > buffer.length || 16 + jsonLength > start) throw Error('Invalid ASAR bounds');
  const header = JSON.parse(buffer.subarray(16, 16 + jsonLength).toString());
  const entry = name => {
    let item = header;
    for (const part of name.split('/')) { if (!part || part === '..') throw Error('Invalid ASAR path'); item = item.files?.[part]; if (!item) throw Error('Missing ASAR entry: ' + name); }
    return item;
  };
  const read = name => {
    const item = entry(name), offset = Number(item.offset);
    if (item.unpacked || !Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(item.size) || start + offset + item.size > buffer.length) throw Error('Unsupported ASAR entry: ' + name);
    return buffer.subarray(start + offset, start + offset + item.size);
  };
  return { header, start, entry, read };
}

function packArchive(header, data) {
  const json = Buffer.from(JSON.stringify(header));
  const padding = (4 - (json.length % 4)) % 4;
  const pickle = Buffer.alloc(8 + json.length + padding);
  pickle.writeUInt32LE(4 + json.length + padding, 0);
  pickle.writeUInt32LE(json.length, 4); json.copy(pickle, 8);
  const size = Buffer.alloc(8); size.writeUInt32LE(4, 0); size.writeUInt32LE(pickle.length, 4);
  return Buffer.concat([size, pickle, data]);
}

function integrity(data) {
  const blockSize = 4 * 1024 * 1024, blocks = [];
  for (let i = 0; i < data.length; i += blockSize) blocks.push(sha256(data.subarray(i, i + blockSize)));
  return { algorithm: 'SHA256', hash: sha256(data), blockSize, blocks };
}

function createArchive(files) {
  const header = { files: {} }, payload = []; let offset = 0;
  for (const [name, value] of Object.entries(files)) {
    let tree = header;
    const parts = name.split('/');
    for (const part of parts.slice(0, -1)) tree = tree.files[part] ||= { files: {} };
    const data = Buffer.from(value);
    tree.files[parts.at(-1)] = { size: data.length, offset: String(offset), integrity: integrity(data) };
    payload.push(data); offset += data.length;
  }
  return packArchive(header, Buffer.concat(payload));
}

function directivePrologueEnd(source) {
  function trivia(start) {
    let position = start;
    while (position < source.length) {
      if (/\s/.test(source[position])) { position++; continue; }
      if (source.startsWith('//', position)) {
        const end = source.indexOf('\n', position + 2);
        position = end < 0 ? source.length : end + 1; continue;
      }
      if (source.startsWith('/*', position)) {
        const end = source.indexOf('*/', position + 2);
        position = end < 0 ? source.length : end + 2; continue;
      }
      break;
    }
    return position;
  }
  let position = source.startsWith('#!') ? source.indexOf('\n') + 1 : 0;
  position = trivia(position);
  while (source[position] === '"' || source[position] === "'") {
    const quote = source[position]; let end = position + 1;
    while (end < source.length && source[end] !== quote) {
      if (source[end] === '\\') {
        end += source[end + 1] === '\r' && source[end + 2] === '\n' ? 3 : 2;
      } else if (source[end] === '\n' || source[end] === '\r') return position;
      else end++;
    }
    if (source[end] !== quote) return position;
    const literalEnd = end + 1, next = trivia(literalEnd);
    if (source[next] === ';') { position = trivia(next + 1); continue; }
    // A newline terminates a bare directive only when the following token
    // cannot continue its expression (call/member/operator/template, in, etc.).
    const following = source.slice(next);
    const continuation = /[([.`/*?,:<>=%&|^]/.test(source[next] || '')
      || following.startsWith('!=')
      || (following.startsWith('+') && !following.startsWith('++'))
      || (following.startsWith('-') && !following.startsWith('--'))
      || /^(?:in|instanceof)\b/.test(following);
    const asi = /[\r\n]/.test(source.slice(literalEnd, next)) && !continuation;
    if (next === source.length || asi) { position = next; continue; }
    break;
  }
  return position;
}

function injectBootstrap(buffer, bootstrap) {
  const archive = readArchive(buffer);
  const main = mainEntry(archive);
  const old = archive.read(main);
  let source = old.toString().replace(/^\/\* patron-overlay-bootstrap:v\d+ \*\/[^\n]*\r?\n/gm, '');
  const line = `/* patron-overlay-bootstrap:v1 */ try { require(${JSON.stringify(bootstrap)}).install(); } catch (_) { console.error('[Patron overlay] bootstrap unavailable; starting upstream'); }\n`;
  // A directive and executable code may share one minified line. Insert after
  // complete directive statements, never merely before their containing line.
  const at = directivePrologueEnd(source);
  const prefix = source.slice(0, at);
  const separator = prefix && !prefix.endsWith('\n') ? '\n' : '';
  const replacement = Buffer.from(prefix + separator + line + source.slice(at));
  new vm.Script(replacement.toString(), { filename: main });
  if (replacement.equals(old)) return buffer;
  return replaceArchiveEntry(buffer, main, replacement);
}

function mainEntry(archive) {
  const pkg = JSON.parse(archive.read('package.json').toString());
  const supplied = pkg.main || 'index.js';
  if (typeof supplied !== 'string' || supplied.includes('\\') || path.posix.isAbsolute(supplied) || /^[a-z]:/i.test(supplied)) throw Error('Unsupported ASAR main path');
  const normalized = path.posix.normalize(supplied);
  if (normalized === '..' || normalized.startsWith('../')) throw Error('Unsupported ASAR main path');
  return normalized;
}

function replaceArchiveEntry(buffer, name, replacement) {
  const archive = readArchive(buffer), old = archive.read(name), item = archive.entry(name);
  replacement = Buffer.from(replacement);
  const offset = Number(item.offset), delta = replacement.length - old.length;
  function shift(node) {
    for (const child of Object.values(node.files || {})) {
      if (child.files) shift(child);
      else if (child !== item && child.offset !== undefined && Number(child.offset) > offset) child.offset = String(Number(child.offset) + delta);
    }
  }
  shift(archive.header); item.size = replacement.length; item.integrity = integrity(replacement);
  return packArchive(archive.header, Buffer.concat([buffer.subarray(archive.start, archive.start + offset), replacement, buffer.subarray(archive.start + offset + old.length)]));
}

function versionOf(resources) {
  return JSON.parse(readArchive(fs.readFileSync(path.join(resources, 'app.asar'))).read('package.json').toString()).version;
}

function updateState(config, patch) {
  const file = path.join(config.home, 'status.json'); let previous = {};
  try { previous = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  const state = { ...previous, ...patch, updatedAt: new Date().toISOString() };
  writeAtomic(file, JSON.stringify(state, null, 2));
  const log = path.join(config.home, 'overlay.log'); let lines = [];
  try { lines = fs.readFileSync(log, 'utf8').trim().split('\n').slice(-99); } catch {}
  lines.push(JSON.stringify({ at: state.updatedAt, ...patch })); writeAtomic(log, lines.join('\n') + '\n');
  return state;
}

function withLock(config, action) {
  const lock = require('./lock.cjs');
  const lease = lock.acquire(config.home);
  if (lease.busy) return { busy: true };
  const release = () => lock.release(config.home, lease.token);
  let result;
  try { result = action(); } catch (error) { release(); throw error; }
  if (result && typeof result.then === 'function') return Promise.resolve(result).finally(release);
  release(); return result;
}

function planUi(resources, titleHints) {
  const ui = require('./ui.cjs'); const changes = new Map(); let pickers = 0;
  function walk(folder) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name.endsWith('.js')) {
        const before = fs.readFileSync(file, 'utf8');
        if (ui.isPicker(before)) pickers++;
        const after = ui.patchBuiltUi(before, titleHints);
        if (after !== before) new vm.Script(after, { filename: path.basename(file) });
        if (after !== before) { fs.accessSync(file, fs.constants.W_OK); changes.set(file, after); }
      }
    }
  }
  for (const part of ['server/chunks', 'static/chunks']) walk(path.join(resources, 'frontend/.next', part));
  if (pickers !== 2) throw Error('Overlay incompatible with upstream: model-picker layout');
  return changes;
}

function repair(config) {
  const resources = path.join(config.installRoot, 'resources');
  let version = 'unknown', recipes, original, bootstrapped;
  const asarPath = path.join(resources, 'app.asar');
  try {
    version = versionOf(resources);
    recipes = JSON.parse(fs.readFileSync(path.join(config.home, 'recipes.json'), 'utf8'));
    original = fs.readFileSync(asarPath);
    bootstrapped = injectBootstrap(original, path.join(config.home, 'bootstrap.cjs'));
  } catch {
    // Bootstrap layout is optional too. Do not touch any new upstream resource
    // when its main module cannot be safely instrumented (e.g. unpacked/ESM).
    return updateState(config, { upstreamVersion: version, overlayRevision: recipes?.revision || 'unknown', compatible: false,
      phase: 'upstream-without-optional-overlay', detail: 'bootstrap-preflight-failed', changedFiles: 0, bootstrapInstalled: false });
  }
  let plan, failure = null;
  try { plan = new Map([...planBackend(resources, recipes), ...planUi(resources, recipes.titleHints)]); }
  catch (error) { failure = error.message.startsWith('Overlay incompatible') ? error.message : 'Overlay preflight failed: ' + error.code; }
  if (plan) applyPlan(plan);
  if (!bootstrapped.equals(original)) writeAtomic(asarPath, bootstrapped);
  // Only an identified Patron profile may have these expendable caches removed.
  if (plan?.size && fs.existsSync(path.join(config.userData, 'patron.db'))) {
    for (const cache of ['Cache', 'Code Cache']) fs.rmSync(path.join(config.userData, cache), { recursive: true, force: true });
  }
  return updateState(config, { upstreamVersion: version, overlayRevision: recipes.revision, compatible: !failure, phase: failure ? 'upstream-without-optional-overlay' : 'ready', detail: failure, changedFiles: plan?.size || 0, bootstrapInstalled: true });
}

function loadConfig(home = __dirname) {
  const config = JSON.parse(fs.readFileSync(path.join(home, 'config.json'), 'utf8'));
  if (![home, config.installRoot, config.userData, config.nodePath].every(value => typeof value === 'string' && path.isAbsolute(value))) throw Error('Overlay configuration requires absolute paths');
  return { ...config, home };
}

module.exports = { sha256, patchText, planBackend, planUi, applyPlan, writeAtomic, readArchive, createArchive, mainEntry, injectBootstrap, replaceArchiveEntry, versionOf, parsePrivateEnv, serializePrivateEnv, updateState, withLock, repair, loadConfig };
