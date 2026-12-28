import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, symlinkSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const sources = [
  ['obra/superpowers', '522986dabe61efd8bee711a6ffe30df679cf6195', null], // v7.1.0
  ['docker/skills', '80c327c9d2303393b0604aa04a61bfe84bb0e739', ['docker-build-strategies', 'docker-compose-patterns']],
];
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
process.chdir(git('rev-parse', '--show-toplevel'));
const catalog = resolve('.agents/skills');
for (const [repo, sha, selected] of sources) {
  const dir = resolve('.work/skills', repo, sha);
  mkdirSync(dir, { recursive: true });
  const run = (...args) => git('-C', dir, ...args);
  if (!existsSync(dir + '/.git')) run('init', '-q');
  if (!existsSync(dir + '/LICENSE')) {
    run('fetch', '-q', '--depth=1', '--no-tags', 'https://github.com/' + repo + '.git', sha);
    if (run('rev-parse', 'FETCH_HEAD') !== sha) throw Error(repo + ' revision mismatch');
    run('checkout', '-q', '--detach', sha);
  }
  if (run('rev-parse', 'HEAD') !== sha || run('status', '--porcelain', '--untracked-files=all', '--ignored', '--', 'skills', 'LICENSE')) {
    throw Error('Unexpected edits under ' + dir);
  }
  const names = selected ?? readdirSync(dir + '/skills').filter(name => existsSync(dir + '/skills/' + name + '/SKILL.md'));
  for (const name of names) {
    const target = resolve(dir, 'skills', name);
    if (!/^[a-z0-9-]+$/.test(name) || !readFileSync(target + '/SKILL.md', 'utf8').includes('name: ' + name)) throw Error(name);
    const link = resolve(catalog, name);
    const old = lstatSync(link, { throwIfNoEntry: false });
    if (!old) symlinkSync(relative(catalog, target), link, 'dir');
    else if (!old.isSymbolicLink() || resolve(catalog, readlinkSync(link)) !== target) throw Error('Check existing skill ' + name);
  }
  console.log(repo, sha, names.length, 'skills');
}
const hooks = git('config', '--get-regexp', '^core\\.hooks[Pp]ath$|^core\\.repositoryformatversion$')
  .split('\n').find(line => /^core\.hookspath /i.test(line));
if (!hooks && !existsSync(git('rev-parse', '--git-path', 'hooks/pre-commit'))) {
  git('config', '--local', 'core.hooksPath', '.githooks');
} else if (hooks !== 'core.hookspath .githooks') {
  console.warn('Existing Git hooks preserved. Include .githooks/pre-commit in the local hook chain.');
}
