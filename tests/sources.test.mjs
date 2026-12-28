import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSources, validateSources, verifyCheckout } from '../tools/sources.mjs';

const sha = 'a'.repeat(40);
const refs = new Map();
const sources = resolveSources((url, ref) => {
  refs.set(url, ref);
  return sha + '\t' + ref + '\n';
});

test('one live branch and the seven Docker connectors are pinned by commit', () => {
  assert.equal(refs.size, 8);
  assert.equal(refs.get('https://github.com/matematicsolutions/patron.git'), 'refs/heads/main');
  assert.equal(sources.patron, sha);
  for (const name of ['saos', 'nsa', 'isap', 'krs', 'eu-sparql', 'eu-compliance', 'eureka']) {
    assert.equal(refs.get('https://github.com/matematicsolutions/mcp-' + name + '.git'), 'HEAD');
    assert.equal(sources.mcp[name], sha);
  }
  validateSources(sources);
});

test('missing, extra, malformed and ambiguous inputs fail closed', () => {
  for (const result of ['', sha, 'HEAD', sha+'\trefs/tags/latest', sha+'\tHEAD\n'+sha+'\trefs/heads/main']) {
    assert.throws(() => resolveSources(() => result));
  }
  for (const bad of [null, {}, {...sources, patron: 'main'}, {...sources, mcp:{}},
    {...sources, mcp:{...sources.mcp, krs:'a'.repeat(39)}},
    {...sources, mcp:{...sources.mcp, extra:sha}}, {...sources, extra:sha}]) {
    assert.throws(() => validateSources(bad));
  }
});

test('refuse any modified submodule or mismatched gitlink', () => {
  const clean = { status:'', sha, gitlink:sha, url:'https://github.com/matematicsolutions/patron.git' };
  verifyCheckout(clean);
  for (const patch of [{status:' M backend/Dockerfile'}, {status:'?? extra'}, {gitlink:'b'.repeat(40)}, {url:'https://example.com/patron'}]) {
    assert.throws(() => verifyCheckout({...clean, ...patch}));
  }
});
