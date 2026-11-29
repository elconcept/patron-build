'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');
const engine = require('./engine.cjs');
function migrate(config) {
  const legacy = path.join(config.installRoot, 'resources/backend/.env');
  const target = path.join(config.home, 'overlay.env');
  const old = fs.existsSync(legacy) ? fs.readFileSync(legacy, 'utf8') : '';
  const existing = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
  const allowed = engine.parsePrivateEnv(old), complete = parseEnv(old);
  const unknown = Object.keys(complete).filter(key => !(key in allowed));
  if (unknown.length) throw Error('Review unsupported legacy configuration names before migration: ' + unknown.join(', '));
  const merged = { ...allowed, ...engine.parsePrivateEnv(existing) };
  const text = engine.serializePrivateEnv(merged);
  if (JSON.stringify(engine.parsePrivateEnv(text)) !== JSON.stringify(merged)) throw Error('Environment round-trip failed');
  engine.writeAtomic(target, text);
  fs.rmSync(legacy, { force: true });
  return { migrated: true, names: Object.keys(merged).sort(), privateConfigurationOutsideResources: true };
}
if (require.main === module) console.log(JSON.stringify(migrate(engine.loadConfig(__dirname))));
module.exports = { migrate };
