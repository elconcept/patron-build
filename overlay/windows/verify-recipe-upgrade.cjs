'use strict';
// Compare actual patched bytes with an independently configured compilation.
// This does not read or modify an installed Windows application or profile.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { sha256, patchText, planBackend, applyPlan } = require('./engine.cjs');
const normalize = text => text.replace(/\r\n/g, '\n');

function verify(pristine, configured, recipes, previous) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-recipe-upgrade-'));
  const scenarios = [];
  try {
    for (const prior of [false, true]) for (const crlf of [false, true]) {
      const label = (prior ? 'previous-overlay' : 'pristine') + (crlf ? '-crlf' : '-lf');
      const resources = path.join(scratch, label), targets = new Map();
      for (const item of recipes.backend) {
        const pristineText = normalize(fs.readFileSync(path.join(pristine, 'backend/dist', item.path), 'utf8'));
        const configuredText = normalize(fs.readFileSync(path.join(configured, 'backend/dist', item.path), 'utf8'));
        assert.equal(sha256(pristineText), item.pristineSha256, item.path + ' pristine input');
        assert.equal(sha256(configuredText), item.configuredSha256, item.path + ' configured input');
        const old = prior && previous.backend.find(candidate => candidate.path === item.path);
        let initial = pristineText;
        if (old) {
          assert.equal(sha256(pristineText), old.pristineSha256, item.path + ' prior pristine input');
          initial = patchText(initial, old.hunks, item.path);
          assert.equal(sha256(initial), old.configuredSha256, item.path + ' prior configured input');
        }
        const target = path.join(resources, 'backend/dist', item.path);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, crlf ? initial.replace(/\n/g, '\r\n') : initial);
        targets.set(target, configuredText);
      }
      const changes = planBackend(resources, recipes);
      applyPlan(changes);
      for (const [file, expected] of targets) assert.equal(normalize(fs.readFileSync(file, 'utf8')), expected, label + ': ' + path.basename(file));
      assert.equal(planBackend(resources, recipes).size, 0, label + ' second application');
      scenarios.push({ scenario: label, filesVerified: targets.size, filesChanged: changes.size, repeatChanges: 0 });
    }
  } finally { fs.rmSync(scratch, { recursive: true, force: true }); }
  return { revision: recipes.revision, scenarios };
}
if (require.main === module) {
  const [pristine, configured, previousFile] = process.argv.slice(2);
  if (!pristine || !configured || !previousFile) throw Error('Usage: verify-recipe-upgrade.cjs PRISTINE_ROOT CONFIGURED_ROOT PREVIOUS_RECIPE_JSON');
  console.log(JSON.stringify(verify(pristine, configured, require('./recipes.json'), JSON.parse(fs.readFileSync(previousFile, 'utf8')))));
}
module.exports = { verify };
