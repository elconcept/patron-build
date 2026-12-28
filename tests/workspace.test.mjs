import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

test('one project rulebook and one catalog across clients', () => {
  assert.equal(readFileSync('CLAUDE.md', 'utf8').trim(), '@AGENTS.md');
  for (const dir of ['.claude/skills', '.opencode/skills']) {
    assert.equal(realpathSync(dir), realpathSync('.agents/skills'));
  }
  for (const name of ['patron-gate', 'patron-task']) {
    assert.ok(readFileSync(`.agents/skills/${name}/SKILL.md`, 'utf8').includes('name: ' + name));
  }
});

test('staged-file guard rejects credentials and generated build output', () => {
  for (const file of ['.env', 'a/.env.docker', 'src/token.key', 'ops/tls.pem', '.work/tmp', 'x/node_modules/y']) {
    assert.throws(() => execFileSync('node', ['tools/staged.mjs', '--stdin'], { input: file + '\0', stdio: 'pipe' }));
  }
  execFileSync('node', ['tools/staged.mjs', '--stdin'], { input: '.env.example\0docs/notes.md\0', stdio: 'pipe' });
});
