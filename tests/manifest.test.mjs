import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateManifest } from '../tools/manifest.mjs';

const entry = (name) => ({
  name,
  transport: 'stdio',
  command: 'node',
  args: [`/app/mcp-bundled/${name}/dist/index.js`],
  enabled: true,
});

const names = ['saos', 'nsa', 'isap', 'krs', 'eu-sparql', 'eu-compliance', 'eureka'];

test('accepts a complete manifest regardless of entry order', () => {
  const manifest = names.map(entry);
  assert.doesNotThrow(() => validateManifest(manifest, names));
  assert.doesNotThrow(() => validateManifest([...manifest].reverse(), [...names].reverse()));
  assert.doesNotThrow(() => validateManifest([manifest[3], manifest[0], ...manifest.slice(4), manifest[1], manifest[2]], names));
  assert.doesNotThrow(() => validateManifest([entry('only')], ['only']));
});

test('rejects missing, extra, and duplicate entries', () => {
  const manifest = names.map(entry);
  assert.throws(() => validateManifest(manifest.slice(1), names), /missing/i);
  assert.throws(() => validateManifest([...manifest, entry('other')], names), /unexpected/i);
  assert.throws(() => validateManifest([...manifest, entry('saos')], names), /duplicate/i);
  assert.throws(() => validateManifest([entry('saos'), entry('nsa')], names), /missing/i);
});

test('rejects wrong paths and arguments', () => {
  const manifest = names.map(entry);
  const replace = (name, patch) => manifest.map((item) => item.name === name ? { ...item, ...patch } : item);

  assert.throws(() => validateManifest(replace('nsa', { args: ['./mcp-bundled/nsa/dist/index.js'] }), names));
  assert.throws(() => validateManifest(replace('nsa', { args: ['/app/mcp-bundled/saos/dist/index.js'] }), names));
  assert.throws(() => validateManifest(replace('nsa', { args: ['/app/mcp-bundled/nsa/dist/other.js'] }), names));
  assert.throws(() => validateManifest(replace('nsa', { args: ['/app/mcp-bundled/nsa/dist/index.js', '--verbose'] }), names));
  assert.throws(() => validateManifest(replace('nsa', { args: [] }), names));
  assert.throws(() => validateManifest(replace('nsa', { args: '/app/mcp-bundled/nsa/dist/index.js' }), names));
});

test('rejects invalid transport, command, and enabled values', () => {
  const manifest = names.map(entry);
  const replace = (name, patch) => manifest.map((item) => item.name === name ? { ...item, ...patch } : item);

  assert.throws(() => validateManifest(replace('krs', { transport: 'http' }), names));
  assert.throws(() => validateManifest(replace('krs', { command: '/usr/bin/node' }), names));
  assert.throws(() => validateManifest(replace('krs', { command: 'node ' }), names));
  assert.throws(() => validateManifest(replace('krs', { enabled: false }), names));
  assert.throws(() => validateManifest(replace('krs', { enabled: 'true' }), names));
  assert.throws(() => validateManifest(replace('krs', { enabled: 1 }), names));
});

test('rejects unexpected and missing fields', () => {
  const manifest = names.map(entry);
  const replace = (name, patch) => manifest.map((item) => item.name === name ? { ...item, ...patch } : item);

  assert.throws(() => validateManifest(replace('isap', { cwd: '/app' }), names), /field/i);
  assert.throws(() => validateManifest(replace('isap', { env: {} }), names), /field/i);
  assert.throws(() => validateManifest(replace('isap', { args: ['/app/mcp-bundled/isap/dist/index.js'], extra: true }), names), /field/i);

  const missingField = manifest.map((item) => {
    if (item.name !== 'isap') return item;
    const { enabled, ...rest } = item;
    return rest;
  });
  assert.throws(() => validateManifest(missingField, names), /field/i);
});

test('rejects malformed manifest and names inputs', () => {
  assert.throws(() => validateManifest([], []), /names/i);
  assert.throws(() => validateManifest([entry('saos')], 'saos'), /names/i);
  assert.throws(() => validateManifest([entry('saos')], ['']), /name/i);
  assert.throws(() => validateManifest([entry('saos')], [42]), /name/i);
  assert.throws(() => validateManifest([entry('saos')], ['a/b']), /name/i);
  assert.throws(() => validateManifest([entry('saos')], ['saos', 'saos']), /duplicate/i);
  assert.throws(() => validateManifest(null, ['saos']), /array/i);
  assert.throws(() => validateManifest({}, ['saos']), /array/i);
  assert.throws(() => validateManifest([null], ['saos']), /object/i);
  assert.throws(() => validateManifest([entry('saos'), 'saos'], ['saos', 'nsa']), /object/i);
});
