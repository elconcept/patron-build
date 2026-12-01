'use strict';
// Build-time recipe generator. Inputs are independently compiled pristine and
// configured checkouts of the same upstream revision, never an old payload.
const fs = require('node:fs');
const path = require('node:path');
const { sha256, patchText } = require('./engine.cjs');
const files = [
  'lib/llm/openai.js', 'lib/llm/openrouter.js', 'lib/llm/claude.js', 'lib/llm/gemini.js',
  'lib/llm/models.js', 'lib/llm/pricing.js', 'lib/convert/ocrRunner.js',
  'lib/convert/toMarkdown.js', 'lib/documentIngest.js', 'lib/chat/tool-dispatch.js',
  'routes/chat.js', 'routes/projectChat.js', 'lib/routing/auditLlmRoute.js',
  'lib/userSettings.js', 'routes/user.js', 'lib/db/schema.sqlite.js', 'lib/db/sqlite-connection.js',
];

function contextualDiff(before, after, context = 3) {
  const a = before.match(/[^\n]*\n|[^\n]+$/g) || [], b = after.match(/[^\n]*\n|[^\n]+$/g) || [];
  const width = b.length + 1, table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    table[i * width + j] = a[i] === b[j] ? 1 + table[(i + 1) * width + j + 1] : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  }
  let i = 0, j = 0; const ops = [];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { ops.push(['=', a[i++]]); j++; }
    else if (i < a.length && (j === b.length || table[(i + 1) * width + j] >= table[i * width + j + 1])) ops.push(['-', a[i++]]);
    else ops.push(['+', b[j++]]);
  }
  const ranges = [];
  ops.forEach(([type], index) => {
    if (type === '=') return;
    const start = Math.max(0, index - context), end = Math.min(ops.length, index + context + 1);
    if (ranges.length && start <= ranges.at(-1)[1]) ranges.at(-1)[1] = end;
    else ranges.push([start, end]);
  });
  return ranges.map(([start, end]) => ({
    before: ops.slice(start, end).filter(([type]) => type !== '+').map(([, text]) => text).join(''),
    after: ops.slice(start, end).filter(([type]) => type !== '-').map(([, text]) => text).join(''),
  }));
}

function verifiedDiff(before, after, file) {
  const hunks = contextualDiff(before, after);
  if (patchText(before, hunks, file) !== after || patchText(after, hunks, file) !== after) throw Error('Non-reproducible contextual diff: ' + file);
  return hunks;
}

function generate(pristine, configured, previous) {
  const backend = files.map(file => {
    const before = fs.readFileSync(path.join(pristine, 'backend/dist', file), 'utf8').replace(/\r\n/g, '\n');
    const after = fs.readFileSync(path.join(configured, 'backend/dist', file), 'utf8').replace(/\r\n/g, '\n');
    const hunks = verifiedDiff(before, after, file);
    const result = { path: file, pristineSha256: sha256(before), configuredSha256: sha256(after), hunks };
    const old = previous.backend.find(item => item.path === file);
    if (old) {
      const installed = patchText(before, old.hunks, file);
      if (sha256(installed) !== old.configuredSha256) throw Error('Previous compilation mismatch: ' + file);
      let covered = false;
      try { covered = patchText(installed, hunks, file) === after; } catch { /* needs upgrade context */ }
      if (!covered) result.upgradeHunks = verifiedDiff(installed, after, file);
    }
    return result;
  });
  const titleHints = {};
  for (const locale of ['de', 'en', 'es', 'fr', 'it', 'pl', 'pt']) {
    const readHint = root => {
      const source = fs.readFileSync(path.join(root, `frontend/src/i18n/${locale}.ts`), 'utf8');
      const matches = [...source.matchAll(/^        keysTitleGenHint:\s*("[^"\n]*"),/gm)];
      if (matches.length !== 1) throw Error(`Missing unique title hint: ${locale}`);
      return JSON.parse(matches[0][1]);
    };
    titleHints[readHint(pristine)] = readHint(configured);
  }
  return { format: 1, revision: sha256(JSON.stringify({ backend, titleHints })).slice(0, 16), backend, titleHints };
}

if (require.main === module) {
  const [pristine, configured, previous, output] = process.argv.slice(2);
  if (!output) throw Error('Usage: generate-recipes.cjs PRISTINE_ROOT CONFIGURED_ROOT PREVIOUS_RECIPES_JSON OUTPUT_JSON');
  const result = generate(pristine, configured, JSON.parse(fs.readFileSync(previous, 'utf8'))); fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ revision: result.revision, files: result.backend.length, hunks: result.backend.reduce((n, item) => n + item.hunks.length, 0) }));
}
module.exports = { contextualDiff, generate };
