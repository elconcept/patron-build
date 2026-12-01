'use strict';
// Uses freshly extracted official resources, never a copy of a user's install.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const engine = require('./engine.cjs');

async function verify(official, scratch) {
  const config = { home: path.join(scratch, 'external'), installRoot: path.join(scratch, 'installation'), userData: path.join(scratch, 'profile'), nodePath: process.execPath };
  if (fs.existsSync(scratch)) throw Error('Verification requires a fresh scratch directory');
  fs.mkdirSync(config.home, { recursive: true }); fs.mkdirSync(config.userData, { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'recipes.json'), path.join(config.home, 'recipes.json'));
  fs.writeFileSync(path.join(config.home, 'overlay.env'), 'OPENAI_API_KEY="synthetic-test-key"\n');
  const preserved = ['patron.db', 'Local Storage/data', 'Session Storage/data'];
  for (const file of [...preserved, 'Cache/data', 'Code Cache/data']) {
    fs.mkdirSync(path.dirname(path.join(config.userData, file)), { recursive: true }); fs.writeFileSync(path.join(config.userData, file), 'synthetic-' + file);
  }
  const replace = () => { fs.rmSync(config.installRoot, { recursive: true, force: true }); fs.cpSync(official, config.installRoot, { recursive: true }); };
  replace();
  const resources = path.join(config.installRoot, 'resources');
  const feed = fs.readFileSync(path.join(resources, 'app-update.yml'));
  const first = engine.repair(config); assert.equal(first.compatible, true); assert.ok(first.changedFiles >= 10);
  assert.equal(engine.repair(config).changedFiles, 0);
  assert.equal(fs.existsSync(path.join(config.userData, 'Cache')), false);
  for (const file of preserved) assert.equal(fs.readFileSync(path.join(config.userData, file), 'utf8'), 'synthetic-' + file);
  // Actual file replacement with pristine official release bytes, then a
  // compatible newer-version simulation that retains unrelated new code.
  replace();
  const asar = path.join(resources, 'app.asar'), raw = fs.readFileSync(asar), archive = engine.readArchive(raw);
  const pkg = JSON.parse(archive.read('package.json').toString()); pkg.version = '99.0.0-overlay-simulation';
  fs.writeFileSync(asar, engine.replaceArchiveEntry(raw, 'package.json', JSON.stringify(pkg)));
  const models = path.join(resources, 'backend/dist/lib/llm/models.js');
  fs.appendFileSync(models, '\n// unrelated-future-upstream-feature\n');
  const second = engine.repair(config); assert.equal(second.compatible, true); assert.equal(second.upstreamVersion, pkg.version);
  assert.match(fs.readFileSync(models, 'utf8'), /unrelated-future-upstream-feature/);
  assert.match(fs.readFileSync(models, 'utf8'), /DEFAULT_MAIN_MODEL = "openrouter\/auto\/subscription"/);
  assert.deepEqual(fs.readFileSync(path.join(resources, 'app-update.yml')), feed);
  assert.equal(fs.readFileSync(path.join(config.home, 'overlay.env'), 'utf8'), 'OPENAI_API_KEY="synthetic-test-key"\n');
  // Incompatible NEW files: no partial backend/UI writes and no version rollback.
  replace();
  const firstFile = path.join(resources, 'backend/dist/lib/llm/openai.js'), firstHash = engine.sha256(fs.readFileSync(firstFile));
  fs.writeFileSync(models, '// new incompatible upstream implementation\n');
  const failed = engine.repair(config); assert.equal(failed.compatible, false);
  assert.equal(engine.sha256(fs.readFileSync(firstFile)), firstHash);
  assert.equal(fs.readFileSync(models, 'utf8'), '// new incompatible upstream implementation\n');
  assert.match(engine.readArchive(fs.readFileSync(asar)).read('main.js').toString(), /patron-overlay-bootstrap:v1/);
  assert.deepEqual(fs.readFileSync(path.join(resources, 'app-update.yml')), feed);
  return { officialVersion: first.upstreamVersion, recipe: first.overlayRevision, officialReplacementRecovered: true, compatibleNewVersionPreserved: true, incompatibleNewFilesPreservedWithBootstrap: true, privateConfigurationPreserved: true, profilePreserved: true, officialFeedPreserved: true };
}
if (require.main === module) {
  const [official, scratch] = process.argv.slice(2);
  if (!official || !scratch) throw Error('Usage: verify-replacement.cjs EXTRACTED_OFFICIAL_ROOT FRESH_SCRATCH');
  verify(official, scratch).then(result => console.log(JSON.stringify(result))).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { verify };
