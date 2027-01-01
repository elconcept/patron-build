import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { edition } from '../tools/edition.mjs';
import { recipe } from '../tools/guard.mjs';

const workflow = readFileSync('.github/workflows/patron.yml', 'utf8');
const env = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://example.org',
  NEXT_PUBLIC_API_BASE_URL: 'https://example.org/patron',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_publishable_fake',
};

const stripComments = text => text
  .split('\n')
  .map(line => (line.trimStart().startsWith('#') ? '' : line.replace(/\s+#.*$/, '')))
  .join('\n');

function extractJob(source, name) {
  const parts = source.split('\n  ' + name + ':\n');
  assert.equal(parts.length, 2, `Missing or duplicate job: ${name}`);
  return parts[1].split(/\n  [a-z0-9_]+:\n/)[0];
}

function assertOrder(text, first, second) {
  const active = stripComments(text);
  const i = active.indexOf(first);
  const j = active.indexOf(second);
  assert.ok(i >= 0, `Missing required executable fragment: ${first}`);
  assert.ok(j >= 0, `Missing required executable fragment: ${second}`);
  assert.ok(i < j, `Expected ${first} before ${second}`);
}

const RECIPE_CMD = "git ls-tree -rz HEAD -- .github/workflows .gitmodules tools tests runtime compose.yaml changes policy UPSTREAM-EXCEPTIONS.md AGENTS.md package.json package-lock.json .gitattributes | sha256sum | cut -d' ' -f1";

// Reusable validator exercised on both the real workflow and mutated negative fixtures.
function validateWorkflow(source) {
  const active = stripComments(source);
  const job = name => extractJob(active, name);

  assert.match(active, /\n  pull_request:/);
  assert.match(active, /cron: '[0-5]?\d \* \* \* \*'/);
  assert.match(active, /workflow_dispatch:/);
  assert.match(active, /cancel-in-progress: false/);
  assert.doesNotMatch(active, /pull_request_target|workflow_run|secrets: inherit|upload-artifact|docker compose up|SUPABASE_SECRET_KEY|workflow_call|crazy-max/);
  assert.equal(active.match(/contents: write/g)?.length, 2);

  // Pin every action to a 40-char SHA from the closed allowlist.
  const actions = [...active.matchAll(/uses:\s*(\S+)/g)].map(m => m[1]);
  assert.ok(actions.length > 0);
  for (const action of actions) {
    assert.match(
      action,
      /^(?:actions\/(?:checkout|setup-node|cache\/restore|cache\/save)|docker\/setup-buildx-action)@[0-9a-f]{40}$/,
      `Unapproved or unpinned action: ${action}`,
    );
  }
  assert.equal(
    active.match(/uses: actions\/checkout@/g)?.length,
    active.match(/persist-credentials: false/g)?.length,
    'Every checkout must set persist-credentials: false',
  );

  // Push trigger watches runtime and compose.yaml, and excludes release.json.
  const pushPaths = active.split('\n  push:\n')[1].split('\npermissions:')[0];
  assert.match(pushPaths, /- runtime\/\*\*/);
  assert.match(pushPaths, /- compose\.yaml/);
  assert.doesNotMatch(active.split('permissions:')[0], /release\.json/);

  // sync and record are the ONLY jobs with contents: write, never run on PRs, no secrets/docker/npm.
  for (const name of ['sync', 'record']) {
    const body = job(name);
    assert.match(body, /contents: write/);
    assert.match(body, /github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'/);
    assert.doesNotMatch(body, /secrets\.|npm (ci|install|run|test)|docker |--force|always\(|continue-on-error/);
  }

  // No workflow-level env may inherit secrets across jobs.
  const topHeader = active.split('\njobs:\n')[0];
  assert.doesNotMatch(topHeader, /\benv:|secrets\.|DOCKERHUB/, 'Workflow must not declare top-level env/secrets');

  // sync HARDGATE before any repository script.
  const sync = job('sync');
  assert.ok(sync.includes('vars.PATRON_APPROVED_RECIPE'));
  assert.match(sync, /if \[\[ "\$actual" != "\$APPROVED" \]\]; then[\s\S]*?\bexit 1\b[\s\S]*?fi/);
  assertOrder(sync, RECIPE_CMD, 'if [[ "$actual" != "$APPROVED" ]]; then');
  assertOrder(sync, 'exit 1', 'node tools/sources.mjs --update');

  // inspect checks guard, receipt, and registry via publish.sh --check (read-only token supported).
  const inspect = job('inspect');
  assert.match(inspect, /needs: sync/);
  assert.match(inspect, /recorded_backend: \$\{\{ steps\.receipt\.outputs\.backend_digest \}\}/);
  assert.match(inspect, /recorded_frontend: \$\{\{ steps\.receipt\.outputs\.frontend_digest \}\}/);
  assert.match(inspect, /node tools\/guard\.mjs/);
  assert.match(inspect, /node tools\/receipt\.mjs --check/);
  assert.match(inspect, /bash tools\/publish\.sh --check/);
  assert.match(inspect, /secrets\.DOCKERHUB_READ_TOKEN \|\| secrets\.DOCKERHUB_TOKEN/);

  // verify: 6-VM matrix, runs after build wave on main (and standalone on PR), HARDGATE before submodule/cache/code.
  const verify = job('verify');
  assert.match(verify, /needs: \[sync, inspect, image_backend, image_frontend\]/);
  assert.match(verify, /always\(\) && !cancelled\(\)/);
  assert.match(verify, /github\.event_name == 'pull_request'/);
  assert.match(verify, /needs\.inspect\.outputs\.current != 'true'/);
  assert.match(verify, /needs\.image_backend\.result == 'success' && needs\.image_frontend\.result == 'success'/);
  assert.doesNotMatch(verify, /secrets\.|contents: write|push |publish\.sh/);
  assert.match(verify, /strategy:/);
  assert.match(verify, /fail-fast: false/);
  const maxParallel = Number(verify.match(/max-parallel:\s*(\d+)/)?.[1]);
  assert.ok(maxParallel >= 2 && maxParallel <= 20, `Invalid verify max-parallel: ${maxParallel}`);
  for (const entry of [
    "{ name: repo, mode: repo }",
    "{ name: patron-backend-1, mode: backend, shard: '1/4' }",
    "{ name: patron-backend-2, mode: backend, shard: '2/4' }",
    "{ name: patron-backend-3, mode: backend, shard: '3/4' }",
    "{ name: patron-backend-4, mode: backend, shard: '4/4' }",
    "{ name: patron-frontend, mode: frontend }",
  ]) assert.ok(verify.includes(entry), `Missing verify matrix entry: ${entry}`);
  assert.ok(verify.includes('vars.PATRON_APPROVED_RECIPE'));
  assert.ok(verify.includes('[[ "$actual" == "$APPROVED" ]] || { echo \'::error::HARDGATE unreviewed recipe\'; exit 1; }'));
  assertOrder(verify, RECIPE_CMD, 'git submodule update');
  assertOrder(verify, RECIPE_CMD, 'npm run verify');
  assertOrder(verify, RECIPE_CMD, 'actions/cache/restore');
  assertOrder(verify, RECIPE_CMD, 'bash tools/test-patron.sh backend "${{ matrix.shard }}"');
  assertOrder(verify, RECIPE_CMD, 'bash tools/test-patron.sh frontend');
  const verifySteps = verify.split('\n      - ').slice(1);
  const verifySaveSteps = verifySteps.filter(s => s.includes('actions/cache/save@'));
  assert.equal(verifySaveSteps.length, 1);
  assert.match(verifySaveSteps[0], /github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'/);

  // Parallel build wave: image_backend, image_frontend, minio_cache run immediately after [sync, inspect] (MVP order).
  for (const name of ['image_backend', 'image_frontend', 'minio_cache']) {
    const body = job(name);
    assert.match(body, /needs: \[sync, inspect\]/);
    assert.match(body, /github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'/);
    assert.match(body, /needs\.inspect\.outputs\.current != 'true'/);
    assert.doesNotMatch(body, /always\(|continue-on-error|--promote|--pull|AZURE_DOCUMENT|E2E_OPENROUTER/);
  }
  const backend = job('image_backend');
  assert.doesNotMatch(backend, /NEXT_PUBLIC_/);
  assert.ok(backend.includes('steps.pair.outputs.digest'));
  const backendStage = backend.split('\n      - ').find(b => b.includes('bash tools/publish.sh --stage-backend'));
  assert.ok(backendStage, 'Missing stage-backend step');
  assert.match(backendStage, /if: vars\.PUBLISH_IMAGES == 'true'/);
  assert.ok(backendStage.includes('RECORDED_BACKEND_DIGEST: ${{ needs.inspect.outputs.recorded_backend }}'));
  assert.ok(backendStage.includes('EXPECTED_FRONTEND_DIGEST: ${{ needs.inspect.outputs.recorded_frontend }}'));
  assert.ok(backendStage.includes('STAGED_CACHE_HIT: ${{ steps.staged-receipt.outputs.cache-hit }}'));
  assert.ok(backendStage.includes('"$STAGED_CACHE_HIT" == "true"'));
  assert.ok(backendStage.includes('"$(stat -c %s "$f")" == "71"'));
  assert.ok(backendStage.includes("REQUIRE_EXPECTED_EXISTING: '1'"));
  assert.ok(backend.includes("printf '%s' \"$DIGEST\" > /tmp/staged-backend-digest/digest"));
  assertOrder(backend, 'bash tools/build.sh --backend', 'Save backend Buildx layer cache before registry login');
  assertOrder(backend, 'Save backend Buildx layer cache before registry login', 'git ls-remote');
  assertOrder(backend, 'git ls-remote', 'resolveSources()');
  assertOrder(backend, 'resolveSources()', 'secrets.DOCKERHUB_TOKEN');
  assertOrder(backend, 'bash tools/build.sh --backend', 'bash tools/publish.sh --stage-backend');
  assertOrder(backend, 'Restore trusted staged backend digest receipt', 'bash tools/publish.sh --stage-backend');
  assertOrder(backend, 'bash tools/publish.sh --stage-backend', 'Persist trusted staged backend digest across runs');

  const frontend = job('image_frontend');
  assert.ok(frontend.includes('steps.pair.outputs.digest'));
  assert.ok(frontend.includes('NEXT_PUBLIC_API_BASE_URL'));
  assert.ok(frontend.includes('NEXT_PUBLIC_SUPABASE_URL'));
  assert.ok(frontend.includes('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY'));
  const frontendStage = frontend.split('\n      - ').find(b => b.includes('bash tools/publish.sh --stage-frontend'));
  assert.ok(frontendStage, 'Missing stage-frontend step');
  assert.match(frontendStage, /if: vars\.PUBLISH_IMAGES == 'true'/);
  assert.ok(frontendStage.includes('EXPECTED_BACKEND_DIGEST: ${{ needs.inspect.outputs.recorded_backend }}'));
  assert.ok(frontendStage.includes('RECORDED_FRONTEND_DIGEST: ${{ needs.inspect.outputs.recorded_frontend }}'));
  assert.ok(frontendStage.includes('STAGED_CACHE_HIT: ${{ steps.staged-receipt.outputs.cache-hit }}'));
  assert.ok(frontendStage.includes('"$STAGED_CACHE_HIT" == "true"'));
  assert.ok(frontendStage.includes('"$(stat -c %s "$f")" == "71"'));
  assert.ok(frontendStage.includes("REQUIRE_EXPECTED_EXISTING: '1'"));
  assert.ok(frontend.includes("printf '%s' \"$DIGEST\" > /tmp/staged-frontend-digest/digest"));
  assertOrder(frontend, 'bash tools/build.sh --frontend', 'Save frontend Buildx layer cache before registry login');
  assertOrder(frontend, 'Save frontend Buildx layer cache before registry login', 'git ls-remote');
  assertOrder(frontend, 'git ls-remote', 'resolveSources()');
  assertOrder(frontend, 'resolveSources()', 'secrets.DOCKERHUB_TOKEN');
  assertOrder(frontend, 'bash tools/build.sh --frontend', 'bash tools/publish.sh --stage-frontend');
  assertOrder(frontend, 'Restore trusted staged frontend digest receipt', 'bash tools/publish.sh --stage-frontend');
  assertOrder(frontend, 'bash tools/publish.sh --stage-frontend', 'Persist trusted staged frontend digest across runs');

  const minio = job('minio_cache');
  assert.doesNotMatch(minio, /secrets\.|DOCKERHUB/);
  assert.match(minio, /vars\.PUBLISH_IMAGES == 'true'/);

  // e2e: pulls exact pushed digests from image_backend & image_frontend, separates credentials from run.mjs.
  const e2e = job('e2e');
  const e2eHeader = e2e.split('\n    steps:\n')[0];
  assert.doesNotMatch(e2eHeader, /\benv:|DOCKERHUB|secrets\./, 'e2e must not inherit secrets at job level');
  assert.match(e2e, /needs: \[sync, inspect, image_backend, image_frontend, minio_cache\]/);
  assert.match(e2e, /github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'/);
  assert.match(e2e, /vars\.PUBLISH_IMAGES == 'true'/);
  assert.match(e2e, /needs\.image_backend\.result == 'success'/);
  assert.match(e2e, /needs\.image_frontend\.result == 'success'/);
  assert.match(e2e, /ref: \$\{\{ needs\.sync\.outputs\.commit \}\}/);
  assert.match(e2e, /npm ci --ignore-scripts/);
  assert.match(e2e, /playwright-core\/cli\.js install chromium --only-shell/);
  assert.match(e2e, /docker buildx build [\s\S]*--load -t patron-build-minio:2025-10-15 runtime\/storage/);
  assert.match(e2e, /docker buildx rm/);
  assert.doesNotMatch(e2e, /contents: write|continue-on-error|always\(|system prune|builder prune|--promote|--stage|--local/);
  assert.ok(e2e.includes('steps.accept.outputs.e2e_proof'));
  const e2eBlocks = e2e.split('\n      - ');
  const pullBlock = e2eBlocks.find(b => b.includes('bash tools/publish.sh --pull'));
  const acceptBlock = e2eBlocks.find(b => b.includes('node tests/e2e/run.mjs'));
  assert.ok(pullBlock && acceptBlock && e2eBlocks.indexOf(pullBlock) < e2eBlocks.indexOf(acceptBlock));
  for (const block of [pullBlock, acceptBlock]) {
    assert.ok(block.includes('EXPECTED_BACKEND_DIGEST: ${{ needs.image_backend.outputs.digest }}'));
    assert.ok(block.includes('EXPECTED_FRONTEND_DIGEST: ${{ needs.image_frontend.outputs.digest }}'));
  }
  assert.match(pullBlock, /secrets\.DOCKERHUB_READ_TOKEN \|\| secrets\.DOCKERHUB_TOKEN/);
  assert.equal(e2e.match(/DOCKERHUB_TOKEN/g)?.length, 2, 'DOCKERHUB_TOKEN may only appear in pullBlock');
  assert.doesNotMatch(acceptBlock, /DOCKERHUB_TOKEN|DOCKERHUB_READ_TOKEN|GITHUB_TOKEN|GH_TOKEN|github\.token/);
  assert.match(acceptBlock, /vars\.PATRON_APPROVED_RECIPE/);
  assert.match(acceptBlock, /GITHUB_OUTPUT/);
  for (const key of ['AZURE_DOCUMENT_ENDPOINT', 'AZURE_DOCUMENT_KEY', 'E2E_OPENROUTER_API_KEY']) {
    assert.equal(active.split('secrets.' + key).length, 2, `Secret ${key} must appear only once in workflow`);
    assert.ok(acceptBlock.includes('secrets.' + key));
    assert.ok(!pullBlock.includes(key));
  }

  // promote: requires verify + e2e success, fresh main/recipe/sources, E2E_PROOF before DOCKERHUB_TOKEN.
  const promote = job('promote');
  assert.match(promote, /needs: \[sync, inspect, image_backend, image_frontend, verify, e2e\]/);
  assert.match(promote, /github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'/);
  assert.match(promote, /vars\.PUBLISH_IMAGES == 'true'/);
  assert.match(promote, /needs\.verify\.result == 'success'/);
  assert.match(promote, /needs\.e2e\.result == 'success'/);
  assert.match(promote, /ref: \$\{\{ needs\.sync\.outputs\.commit \}\}/);
  assert.doesNotMatch(promote, /contents: write|continue-on-error|always\(|AZURE_DOCUMENT|E2E_OPENROUTER|tests\/e2e\/run|--pull|--stage|Published/);
  assert.ok(promote.includes('EXPECTED_BACKEND_DIGEST: ${{ needs.image_backend.outputs.digest }}'));
  assert.ok(promote.includes('EXPECTED_FRONTEND_DIGEST: ${{ needs.image_frontend.outputs.digest }}'));
  assert.ok(promote.includes('E2E_PROOF: ${{ needs.e2e.outputs.e2e_proof }}'));
  assertOrder(promote, 'node tools/guard.mjs --recipe', 'secrets.DOCKERHUB_TOKEN');
  assertOrder(promote, 'resolveSources()', 'secrets.DOCKERHUB_TOKEN');
  assertOrder(promote, 'E2E_PROOF', 'bash tools/publish.sh --promote');
  assert.equal(active.match(/bash tools\/publish\.sh --promote/g)?.length, 1);

  // record: requires e2e + promote success, checks fresh main + live sources + E2E_PROOF, Published only after push.
  const record = job('record');
  assert.match(record, /needs: \[sync, inspect, e2e, promote\]/);
  assert.match(record, /vars\.PUBLISH_IMAGES == 'true'/);
  assert.match(record, /needs\.e2e\.result == 'success'/);
  assert.match(record, /needs\.promote\.result == 'success'/);
  assert.doesNotMatch(record, /needs\.image_backend\.outputs|needs\.image_frontend\.outputs/);
  assert.match(record, /needs\.e2e\.outputs\.e2e_proof/);
  assert.match(record, /needs\.promote\.outputs\.backend_digest/);
  assert.match(record, /needs\.promote\.outputs\.frontend_digest/);
  assert.match(record, /ref: \$\{\{ needs\.sync\.outputs\.commit \}\}/);
  assert.match(record, /git ls-remote --exit-code origin refs\/heads\/main/);
  assert.match(record, /git diff --cached --name-only[\s\S]+== release\.json/);
  assert.match(record, /commit .* -- release\.json/);
  assertOrder(record, 'resolveSources()', 'node tools/receipt.mjs --write');
  assertOrder(record, '[[ "$proof" == "$E2E_PROOF" ]]', 'node tools/receipt.mjs --write');
  assertOrder(record, 'node tools/receipt.mjs --write', 'git push origin HEAD:refs/heads/main');
  assertOrder(record, 'git push origin HEAD:refs/heads/main', 'Published');
}

test('the pair ID changes with inputs but never with runtime secrets', () => {
  const sources = { patron: 'upstream', mcp: { saos: 'a' } };
  const tag = edition(sources, 'recipe', env);
  assert.match(tag, /^sha-[a-f0-9]{24}$/);
  assert.equal(tag, edition(sources, 'recipe', { ...env, SUPABASE_SECRET_KEY: 'secret', PATRON_MODELS: 'gpt-dev' }));
  assert.notEqual(tag, edition(sources, 'new recipe', env));
  assert.notEqual(tag, edition({ ...sources, patron: 'new' }, 'recipe', env));
  assert.notEqual(tag, edition({ ...sources, mcp: { saos: 'b' } }, 'recipe', env));
  for (const key of Object.keys(env)) assert.notEqual(tag, edition(sources, 'recipe', { ...env, [key]: env[key] + '2' }));
  assert.throws(() => edition(sources, 'recipe', { ...env, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_secret_x' }));
});

test('workflow satisfies all HARDGATE, parallel matrix, cache, secret isolation and promotion invariants', () => {
  validateWorkflow(workflow);
  assert.equal(execFileSync('bash', ['-c', RECIPE_CMD], { encoding: 'utf8' }).trim(), recipe());
  const codeowners = readFileSync('.github/CODEOWNERS', 'utf8');
  assert.match(codeowners, /^\/runtime\/ @elconcept$/m);
  assert.match(codeowners, /^\/compose\.yaml @elconcept$/m);
});

test('negative: commenting out or removing any critical gate causes workflow validation to fail', () => {
  const mutations = [
    ['commented backend build', workflow.replace('bash tools/build.sh --backend', '# bash tools/build.sh --backend')],
    ['commented frontend build', workflow.replace('bash tools/build.sh --frontend', '# bash tools/build.sh --frontend')],
    ['commented E2E run', workflow.replace('node tests/e2e/run.mjs', '# node tests/e2e/run.mjs')],
    ['commented proof check in record', workflow.replace('[[ "$proof" == "$E2E_PROOF" ]]', '# [[ "$proof" == "$E2E_PROOF" ]]')],
    ['commented recipe check in promote', workflow.replace('[[ "$(node tools/guard.mjs --recipe)" == "$APPROVED" ]]', '# skipped')],
    ['removed resolveSources in record', workflow.replace("assert.deepEqual(readSources(), resolveSources(), 'Sources changed during promotion');", '# skipped')],
    ['removed HARDGATE in verify', workflow.replace('[[ "$actual" == "$APPROVED" ]]', '# bypassed')],
    ['allowed PR cache save in verify', workflow.replace("github.event_name != 'pull_request' && github.ref == 'refs/heads/main' &&\n          steps.npm-cache", "steps.npm-cache")],
    ['added upload-artifact', workflow + '\n# ok\n  extra:\n    steps:\n      - uses: actions/upload-artifact@0000000000000000000000000000000000000000\n'],
    ['dropped persist-credentials: false', workflow.replace('persist-credentials: false', 'persist-credentials: true')],
    ['leaked DOCKERHUB_TOKEN into E2E run.mjs step', workflow.replace('E2E_OPENROUTER_API_KEY: ${{ secrets.E2E_OPENROUTER_API_KEY }}', 'E2E_OPENROUTER_API_KEY: ${{ secrets.E2E_OPENROUTER_API_KEY }}\n          DOCKERHUB_TOKEN: ${{ secrets.DOCKERHUB_TOKEN }}')],
    ['exposed NEXT_PUBLIC in image_backend', workflow.replace('PATRON_MCP_JOBS: \'4\'', 'PATRON_MCP_JOBS: \'4\'\n          NEXT_PUBLIC_API_BASE_URL: x')],
    ['removed HARDGATE comparison in sync', workflow.replace('if [[ "$actual" != "$APPROVED" ]]; then', '# skipped check')],
    ['removed always() from verify', workflow.replace('always() && !cancelled() &&', '!cancelled() &&')],
    ['dropped recorded_backend from image_backend stage', workflow.replace('RECORDED_BACKEND_DIGEST: ${{ needs.inspect.outputs.recorded_backend }}', '# dropped')],
    ['dropped REQUIRE_EXPECTED_EXISTING from image_backend stage', workflow.replace("REQUIRE_EXPECTED_EXISTING: '1'", '# dropped')],
    ['dropped exit 1 from sync HARDGATE', workflow.replace("            echo '::error::HARDGATE requires a review of the recipe and user approval for every upstream deviation.'\n            exit 1", "            echo '::error::HARDGATE requires a review of the recipe and user approval for every upstream deviation.'")],
    ['dropped shard argument from backend verify', workflow.replace('bash tools/test-patron.sh backend "${{ matrix.shard }}"', 'bash tools/test-patron.sh backend')],
    ['added top-level workflow env with secret', workflow.replace('\ndefaults:\n', '\nenv:\n  DOCKERHUB_TOKEN: ${{ secrets.DOCKERHUB_TOKEN }}\n\ndefaults:\n')],
    ['dropped PUBLISH_IMAGES guard from frontend stage', workflow.replace("      - name: Stage frontend candidate version without moving latest\n        id: pair\n        if: vars.PUBLISH_IMAGES == 'true'", "      - name: Stage frontend candidate version without moving latest\n        id: pair")],
    ['dropped frontend digest from accept step', workflow.replace("      - name: Verify both profiles and every required Patron scenario\n        id: accept\n        env:\n          EXPECTED_MAIN: ${{ needs.sync.outputs.commit }}\n          IMAGE_TAG: ${{ needs.inspect.outputs.tag }}\n          EXPECTED_BACKEND_DIGEST: ${{ needs.image_backend.outputs.digest }}\n          EXPECTED_FRONTEND_DIGEST: ${{ needs.image_frontend.outputs.digest }}", "      - name: Verify both profiles and every required Patron scenario\n        id: accept\n        env:\n          EXPECTED_MAIN: ${{ needs.sync.outputs.commit }}\n          IMAGE_TAG: ${{ needs.inspect.outputs.tag }}\n          EXPECTED_BACKEND_DIGEST: ${{ needs.image_backend.outputs.digest }}")],
    ['passed secrets.GITHUB_TOKEN to run.mjs', workflow.replace('E2E_OPENROUTER_API_KEY: ${{ secrets.E2E_OPENROUTER_API_KEY }}', 'E2E_OPENROUTER_API_KEY: ${{ secrets.E2E_OPENROUTER_API_KEY }}\n          TOKEN: ${{ secrets.GITHUB_TOKEN }}')],
    ['inherited DOCKERHUB_TOKEN at e2e job level', workflow.replace("  e2e:\n    name: Accept the two registry manifests on a fresh stack", "  e2e:\n    name: Accept the two registry manifests on a fresh stack\n    env:\n      DOCKERHUB_TOKEN: ${{ secrets.DOCKERHUB_TOKEN }}")],
    ['dropped STAGED_CACHE_HIT check in image_backend', workflow.replace('&& "$STAGED_CACHE_HIT" == "true"', '&& -f /tmp/staged-backend-digest/digest')],
    ['dropped 71-byte check in image_frontend', workflow.replace('"$(stat -c %s "$f")" == "71"', '-s "$f"')],
  ];
  for (const [label, mutated] of mutations) {
    assert.throws(() => validateWorkflow(mutated), `Expected validator to reject: ${label}`);
  }
});

test('staged digest receipt reader ignores local file on cache miss and rejects non-71-byte or split digests', async () => {
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'staged-receipt-'));
  const file = join(dir, 'digest');
  const valid = 'sha256:' + 'a'.repeat(64);
  const snippet = `
    set -euo pipefail
    expected=""
    if [[ -z "$expected" && "\${STAGED_CACHE_HIT:-}" == "true" ]]; then
      f="$RECEIPT_FILE"
      [[ -f "$f" && ! -L "$f" && "$(stat -c %s "$f")" == "71" ]] || exit 2
      expected=$(<"$f")
      [[ "$expected" =~ ^sha256:[0-9a-f]{64}$ ]] || exit 3
    fi
    printf '%s' "$expected"
  `;
  try {
    writeFileSync(file, valid);
    const miss = execFileSync('bash', ['-c', snippet], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, RECEIPT_FILE: file, STAGED_CACHE_HIT: 'false' },
    });
    assert.equal(miss, '');

    const hit = execFileSync('bash', ['-c', snippet], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, RECEIPT_FILE: file, STAGED_CACHE_HIT: 'true' },
    });
    assert.equal(hit, valid);

    for (const bad of [valid + '\n', valid.slice(0, 20) + '\n' + valid.slice(20) + '\n']) {
      writeFileSync(file, bad);
      assert.throws(() => execFileSync('bash', ['-c', snippet], {
        encoding: 'utf8',
        env: { PATH: process.env.PATH, RECEIPT_FILE: file, STAGED_CACHE_HIT: 'true' },
      }));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
