import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

export const connectors = Object.freeze(['saos', 'nsa', 'isap', 'krs', 'eu-sparql', 'eu-compliance', 'eureka']);
const base = 'https://github.com/matematicsolutions/';
const patron = base + 'patron.git';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const commit = /^[0-9a-f]{40}$/;
const lockfile = 'sources.lock.json';

export function validateSources(input) {
  assert.deepEqual(Object.keys(input).sort(), ['mcp', 'patron']);
  assert.deepEqual(Object.keys(input.mcp).sort(), [...connectors].sort());
  for (const id of [input.patron, ...Object.values(input.mcp)]) {
    assert.ok(typeof id === 'string' && commit.test(id) && id !== '0'.repeat(40), 'Invalid source SHA');
  }
  return input;
}

export function resolveSources(query = (url, ref) => git('ls-remote', '--exit-code', url, ref)) {
  function head(url, ref) {
    const [sha, found, ...rest] = query(url, ref).trim().split(/\s+/);
    assert.ok(found === ref && !rest.length && commit.test(sha), 'Unexpected Git response for ' + url);
    return sha;
  }
  return validateSources({
    patron: head(patron, 'refs/heads/main'),
    mcp: Object.fromEntries(connectors.map(name => [name, head(base + 'mcp-' + name + '.git', 'HEAD')])),
  });
}

export function verifyCheckout({ status, sha, gitlink, url }) {
  assert.equal(url, patron, 'Unexpected submodule URL');
  assert.ok(commit.test(sha) && sha === gitlink, 'Submodule must match the recorded gitlink');
  assert.ok(status === '', 'Refusing a dirty Patron checkout');
  return sha;
}

function checkout() {
  const config = key => git('config', '--file', '.gitmodules', '--get', 'submodule.patron.' + key);
  assert.equal(config('branch'), 'main');
  assert.equal(config('path'), 'patron');
  assert.equal(git('-C', 'patron', 'rev-parse', '--show-superproject-working-tree'), process.cwd(), 'Initialize patron first');
  const entry = git('ls-files', '--stage', '--', 'patron').match(/^160000 ([a-f0-9]{40}) 0\tpatron$/);
  return verifyCheckout({
    status: git('-C', 'patron', 'status', '--porcelain', '--untracked-files=all', '--ignored'),
    sha: git('-C', 'patron', 'rev-parse', 'HEAD'),
    gitlink: entry?.[1], url: config('url'),
  });
}

export function readSources() {
  const sources = validateSources(JSON.parse(readFileSync(lockfile, 'utf8')));
  assert.equal(checkout(), sources.patron, 'Source lock and gitlink disagree');
  return sources;
}

function update() {
  const before = checkout();
  const sources = resolveSources();
  if (before !== sources.patron) {
    git('-C', 'patron', 'fetch', '--depth=1', '--no-tags', patron, sources.patron);
    assert.equal(git('-C', 'patron', 'rev-parse', 'FETCH_HEAD'), sources.patron);
    git('-C', 'patron', 'checkout', '--quiet', '--detach', sources.patron);
  }
  writeFileSync(lockfile, JSON.stringify(sources, null, 2) + '\n');
  git('add', '--', 'patron', lockfile);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--update') update();
  else if (process.argv[2]) throw Error('Expected only --update or no arguments');
  console.log(JSON.stringify(readSources(), null, 2));
}
