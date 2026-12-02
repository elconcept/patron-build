'use strict';
// Verify generated Windows resources against independently compiled sources.
// Previous recipes are applied only in disposable directories, never installed.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const engine = require('./engine.cjs');
const recipes = require('./recipes.json');

function verify(pristine, configured, previousFiles = []) {
  const normalize = value => value.replace(/\r\n/g, '\n');
  const compiled = (root, file) => normalize(fs.readFileSync(path.join(root, 'backend/dist', file), 'utf8'));
  const previous = previousFiles.map(file => JSON.parse(fs.readFileSync(file, 'utf8')));
  const expected = new Map(recipes.backend.map(item => {
    assert.equal(engine.sha256(compiled(pristine, item.path)), item.pristineSha256, item.path + ' pristine');
    const text = compiled(configured, item.path);
    assert.equal(engine.sha256(text), item.configuredSha256, item.path + ' configured');
    return [item.path, text];
  }));
  const scenarios = [];
  for (const prior of [null, ...previous]) for (const eol of ['LF', 'CRLF']) {
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-recipe-upgrade-'));
    try {
      for (const item of recipes.backend) {
        const target = path.join(temporary, 'backend/dist', item.path);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        const text = compiled(pristine, item.path);
        fs.writeFileSync(target, eol === 'CRLF' ? text.replace(/\n/g, '\r\n') : text);
      }
      if (prior) {
        engine.applyPlan(engine.planBackend(temporary, prior));
        for (const item of prior.backend) {
          const text = fs.readFileSync(path.join(temporary, 'backend/dist', item.path), 'utf8');
          assert.equal(engine.sha256(normalize(text)), item.configuredSha256, item.path + ' previous');
        }
      }
      engine.applyPlan(engine.planBackend(temporary, recipes));
      for (const [file, text] of expected) {
        assert.equal(fs.readFileSync(path.join(temporary, 'backend/dist', file), 'utf8'),
          eol === 'CRLF' ? text.replace(/\n/g, '\r\n') : text, file);
      }
      assert.equal(engine.planBackend(temporary, recipes).size, 0, 'repeat application');
      scenarios.push({ from: prior?.revision || 'pristine', eol, modules: expected.size });
    } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
  }
  return { recipe: recipes.revision, modules: expected.size, scenarios, repeatChanges: 0 };
}
if (require.main === module) {
  const [pristine, configured, ...previousFiles] = process.argv.slice(2);
  if (!pristine || !configured) throw Error('Usage: verify-recipe-upgrade.cjs PRISTINE_ROOT CONFIGURED_ROOT [PREVIOUS_RECIPE_JSON ...]');
  console.log(JSON.stringify(verify(pristine, configured, previousFiles), null, 2));
}
module.exports = { verify };
