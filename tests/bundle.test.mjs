import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkInputs } from '../tools/guard.mjs';
import { connectors } from '../tools/sources.mjs';

test('Patron bundler rejects missing repositories, missing entry points and missing EU data', t => {
  checkInputs('patron');
  const root = mkdtempSync(join(tmpdir(), 'patron-bundle-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  const check = () => spawnSync(process.execPath,['patron/scripts/bundle-mcp.cjs','--check'], {
    env:{MCP_REPOS_DIR:root}, encoding:'utf8',
  });
  assert.equal(check().status,1);
  for (const name of connectors) {
    const dir = join(root,'mcp-' + name);
    mkdirSync(join(dir,'dist'),{recursive:true});
    mkdirSync(join(dir,'node_modules'));
    writeFileSync(join(dir,'dist/index.js'),'// placeholder');
    writeFileSync(join(dir,'package.json'),'{}');
  }
  assert.equal(check().status,1);
  mkdirSync(join(root,'mcp-eu-compliance/data'));
  // Upstream --check verifies only this directory. The wrapper and image
  // separately require a nonempty, readable regulations.db.
  assert.equal(check().status,0);
  rmSync(join(root,'mcp-krs/dist/index.js'));
  assert.equal(check().status,1);
});

test('the wrapper refuses an unprepared source before any fetch or npm install', t => {
  const root = mkdtempSync(join(tmpdir(),'patron-no-bundle-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  const result = spawnSync('bash',['tools/bundle.sh',root], {
    encoding:'utf8', env:{PATH:process.env.PATH,GIT_CEILING_DIRECTORIES:tmpdir()},
  });
  assert.notEqual(result.status,0);
  assert.doesNotMatch(result.stdout,/Preparing mcp/);
});

test('tools/test-patron.sh rejects bad shard syntax before Docker', t => {
  const result = spawnSync('bash', ['tools/test-patron.sh', 'backend', '0/4'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.equal(result.stderr, '');
  const result2 = spawnSync('bash', ['tools/test-patron.sh', 'backend', '5/4'], { encoding: 'utf8' });
  assert.notEqual(result2.status, 0);
  assert.equal(result2.stderr, '');
  const result3 = spawnSync('bash', ['tools/test-patron.sh', 'backend', '../x'], { encoding: 'utf8' });
  assert.notEqual(result3.status, 0);
  assert.equal(result3.stderr, '');
});

test('tools/test-patron.sh rejects unknown mode before Docker', t => {
  const result = spawnSync('bash', ['tools/test-patron.sh', 'unknown-mode'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.equal(result.stderr, '');
});

test('tools/build.sh rejects unknown argument', t => {
  const result = spawnSync('bash', ['tools/build.sh', '--unknown'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.equal(result.stderr, '');
});

test('tools/smoke.sh rejects unknown mode', t => {
  const result = spawnSync('bash', ['tools/smoke.sh', '--unknown'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.equal(result.stderr, '');
});

test('PATRON_MCP_JOBS validation rejects invalid values', t => {
  const root = mkdtempSync(join(tmpdir(), 'patron-mcp-jobs-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const value of ['0', '99', 'abc']) {
    const result = spawnSync('bash', ['tools/bundle.sh', root], {
      encoding: 'utf8',
      env: { ...process.env, PATRON_MCP_JOBS: value },
    });
    assert.notEqual(result.status, 0, `PATRON_MCP_JOBS=${value} should fail`);
    assert.match(result.stderr, /PATRON_MCP_JOBS must be 1-8/);
  }
});

test('tools/build.sh print validator accepts Compose 2.38.2 and 5.8.1 local docker outputs and rejects push/registry', async () => {
  const { readFileSync } = await import('node:fs');
  const script = readFileSync('tools/build.sh', 'utf8');
  const match = script.match(/node --input-type=module -e '(\nimport assert[\s\S]*?)' "\$svc"/);
  assert.ok(match, 'Missing compose print validator in tools/build.sh');
  const validator = match[1];
  const runCheck = output => spawnSync(process.execPath, ['--input-type=module', '-e', validator, 'backend'], {
    encoding: 'utf8',
    input: JSON.stringify({
      target: {
        backend: {
          context: '/tmp/x/patron/backend',
          dockerfile: '/tmp/x/patron/backend/Dockerfile',
          tags: ['patron-backend:latest'],
          output,
        },
      },
    }),
  });
  for (const good of [['type=docker'], ['type=docker,load=true,push=false']]) {
    const res = runCheck(good);
    assert.equal(res.status, 0, `${JSON.stringify(good)}: ${res.stderr}`);
  }
  for (const bad of [
    ['type=registry'],
    ['type=docker,load=true,push=true'],
    ['type=docker,push=true'],
    ['type=local,dest=/tmp/out'],
    ['type=docker', 'type=registry'],
    [],
  ]) {
    const res = runCheck(bad);
    assert.notEqual(res.status, 0, `Expected rejection for ${JSON.stringify(bad)}`);
  }

  // Verify Compose runs from $work (parent of patron/ and cache-in/cache-out) with relative cache paths.
  assert.match(script, /cd "\$work"/);
  assert.match(script, /compose_files=\(-f patron\/docker-compose\.yml\)/);
  assert.match(script, /write_cache_override "\$\{targets\[0\]\}" "cache-out" "cache-in"/);
});

test('tools/bundle.sh parallel wait loop propagates failure from any PID regardless of order', () => {
  const harness = `
    set -euo pipefail
    jobs=4
    names=(a b c d e f g)
    all_pids=()
    active_pids=()
    for name in "\${names[@]}"; do
      (
        if [[ "$name" == "$FAIL_TARGET" ]]; then
          sleep 0.02
          exit 7
        fi
        sleep 0.05
      ) &
      pid=$!
      all_pids+=("$pid")
      active_pids+=("$pid")
      while (( \${#active_pids[@]} >= jobs )); do
        wait -n 2>/dev/null || true
        remaining=()
        for p in "\${active_pids[@]}"; do
          if kill -0 "$p" 2>/dev/null; then remaining+=("$p"); fi
        done
        active_pids=("\${remaining[@]}")
      done
    done
    failed=0
    for i in "\${!all_pids[@]}"; do
      if ! wait "\${all_pids[$i]}"; then failed=1; fi
    done
    exit "$failed"
  `;
  for (const target of ['a', 'd', 'g']) {
    const res = spawnSync('bash', ['-c', harness], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, FAIL_TARGET: target },
    });
    assert.equal(res.status, 1, `Expected failure propagation when ${target} fails`);
  }
  const ok = spawnSync('bash', ['-c', harness], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, FAIL_TARGET: 'none' },
  });
  assert.equal(ok.status, 0);
});
