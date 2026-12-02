'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { generate } = require('./generate-recipes.cjs');
const { sha256, planBackend, applyPlan } = require('./engine.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-recipe-regeneration-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const pristine = path.join(root, 'pristine'), configured = path.join(root, 'configured');
  const files = ['lib/llm/openai.js', 'lib/llm/openrouter.js', 'lib/llm/claude.js', 'lib/llm/gemini.js',
    'lib/llm/models.js', 'lib/llm/pricing.js', 'lib/convert/ocrRunner.js', 'lib/convert/toMarkdown.js',
    'lib/documentIngest.js', 'lib/chat/tool-dispatch.js', 'routes/chat.js', 'routes/projectChat.js',
    'lib/routing/auditLlmRoute.js', 'lib/userSettings.js', 'routes/user.js', 'lib/db/schema.sqlite.js',
    'lib/db/sqlite-connection.js', 'lib/mcp/index.js', 'lib/llm/index.js'];
  const before = 'const behavior = "pristine";\n', after = 'const behavior = "configured";\n';
  for (const [directory, contents] of [[pristine, before], [configured, after]]) {
    for (const file of files) {
      const target = path.join(directory, 'backend/dist', file);
      fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, contents);
    }
    for (const locale of ['de', 'en', 'es', 'fr', 'it', 'pl', 'pt']) {
      const target = path.join(directory, 'frontend/src/i18n', locale + '.ts');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, '        keysTitleGenHint: "' + (directory === pristine ? 'Old hint' : 'Current hint') + '",\n');
    }
  }
  const previous = { backend: files.filter(file => file !== 'lib/mcp/index.js').map(file => ({
    path: file, pristineSha256: sha256(before), configuredSha256: sha256(after), hunks: [{ before, after }],
    ...(file === 'lib/llm/models.js' ? { upgradeHunks: [{ before: 'const behavior = "old overlay";\n', after }] } : {}),
  })) };
  return { root, pristine, configured, previous, before, after };
}

test('generated resources include authenticated MCP alongside existing main modules', t => {
  const f = fixture(t), recipe = generate(f.pristine, f.configured, f.previous);
  const mcp = recipe.backend.find(item => item.path === 'lib/mcp/index.js');
  assert.ok(mcp, 'MCP must be part of the installed backend recipe');
  assert.ok(recipe.backend.some(item => item.path === 'lib/llm/index.js'), 'credential-independent dispatcher must be installed');
  assert.equal(mcp.configuredSha256, sha256(f.after));
  applyPlan(planBackend(f.pristine, recipe));
  assert.equal(fs.readFileSync(path.join(f.pristine, 'backend/dist/lib/mcp/index.js'), 'utf8'), f.after);
});

test('regenerating an unchanged module retains its existing contextual old-overlay migration', t => {
  const f = fixture(t), recipe = generate(f.pristine, f.configured, f.previous);
  const model = path.join(f.pristine, 'backend/dist/lib/llm/models.js');
  fs.writeFileSync(model, 'const behavior = "old overlay";\n// unrelated preserved code\n');
  applyPlan(planBackend(f.pristine, recipe));
  assert.equal(fs.readFileSync(model, 'utf8'), f.after + '// unrelated preserved code\n');
  assert.equal(planBackend(f.pristine, recipe).size, 0);
  assert.equal(recipe.titleHints['Old hint'], 'Current hint');
});

test('explicit older compilations produce exact-SHA contextual variants and migrate prior title hints', t => {
  const f = fixture(t), old = 'const behavior = "known older overlay";\n';
  const historical = { revision: 'older-fixture', titleHints: { 'Old hint': 'Previous helper hint' }, backend: [{ path: 'lib/llm/openai.js', pristineSha256: sha256(f.before), configuredSha256: sha256(old), hunks: [{ before: f.before, after: old }] }] };
  f.previous.titleHints = { 'Old hint': 'Main helper hint' };
  const recipe = generate(f.pristine, f.configured, f.previous, [historical]);
  const item = recipe.backend.find(item => item.path === 'lib/llm/openai.js');
  assert.ok(item.upgradeVariants?.length, "known older compilation must produce an explicit variant");
  assert.equal(item.upgradeVariants[0].fromSha256, sha256(old));
  assert.equal(item.upgradeVariants[0].sourceRevision, 'older-fixture');
  fs.writeFileSync(path.join(f.pristine, 'backend/dist/lib/llm/openai.js'), old);
  applyPlan(planBackend(f.pristine, recipe));
  assert.equal(fs.readFileSync(path.join(f.pristine, 'backend/dist/lib/llm/openai.js'), 'utf8'), f.after);
  assert.equal(recipe.titleHints['Previous helper hint'], 'Current hint');
  assert.equal(recipe.titleHints['Main helper hint'], 'Current hint');
});
