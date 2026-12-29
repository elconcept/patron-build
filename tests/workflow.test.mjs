import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { edition } from '../tools/edition.mjs';
import { recipe } from '../tools/guard.mjs';

const workflow = readFileSync('.github/workflows/patron.yml','utf8');
const env = {
  NEXT_PUBLIC_SUPABASE_URL:'https://example.org',
  NEXT_PUBLIC_API_BASE_URL:'https://example.org/patron',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY:'sb_publishable_fake',
};
const job = name => workflow.split('\n  ' + name + ':\n')[1].split(/\n  \w+:\n/)[0];

test('the pair ID changes with inputs but never with runtime secrets', () => {
  const sources = {patron:'upstream',mcp:{saos:'a'}};
  const tag = edition(sources, 'recipe', env);
  assert.match(tag, /^sha-[a-f0-9]{24}$/);
  assert.equal(tag,edition(sources, 'recipe', {...env, SUPABASE_SECRET_KEY:'secret', PATRON_MODELS:'gpt-dev'}));
  assert.notEqual(tag,edition(sources, 'new recipe', env));
  assert.notEqual(tag,edition({...sources,patron:'new'}, 'recipe', env));
  assert.notEqual(tag,edition({...sources,mcp:{saos:'b'}}, 'recipe', env));
  for (const key of Object.keys(env)) assert.notEqual(tag,edition(sources, 'recipe', {...env,[key]:env[key]+'2'}));
  assert.throws(() => edition(sources,'recipe',{...env,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY:'sb_secret_x'}));
});

test('PRs can only run read-only checks without release credentials', () => {
  assert.match(workflow, /\n  pull_request:/);
  assert.doesNotMatch(workflow, /pull_request_target|workflow_run|secrets: inherit/);
  assert.equal(workflow.match(/contents: write/g)?.length,2);
  for (const name of ['sync','record']) {
    assert.match(job(name), /contents: write/);
    assert.match(job(name), /github.event_name != 'pull_request' && github.ref == 'refs\/heads\/main'/);
    assert.doesNotMatch(job(name), /secrets\.|npm (ci|install|run|test)|docker |--force|always\(|continue-on-error/);
  }
  assert.doesNotMatch(job('verify'), /secrets\.|contents: write|push |publish\.sh/);
  assert.match(job('verify'), /github.event_name == 'pull_request'/);
  assert.match(job('inspect'), /needs: sync/);
  assert.match(job('images'), /needs: \[sync, inspect, verify\]/);
  assert.doesNotMatch(job('images'), /always\(|continue-on-error/);
  for (const [,action] of workflow.matchAll(/uses:\s*(\S+)/g)) assert.match(action,/^actions\/(checkout|setup-node)@[0-9a-f]{40}$/);
  assert.equal(workflow.match(/uses: actions\/checkout@/g).length, workflow.match(/persist-credentials: false/g).length);
});

test('only a published, verified pair can write the single release file', () => {
  const record = job('record');
  assert.match(record,/needs: \[sync, inspect, images\]/);
  assert.match(record,/vars.PUBLISH_IMAGES == 'true'/);
  assert.match(record,/needs.images.result == 'success'/);
  assert.match(record,/ref: \$\{\{ needs.sync.outputs.commit \}\}/);
  assert.match(record,/git ls-remote --exit-code origin refs\/heads\/main/);
  assert.match(record,/git diff --cached --name-only[\s\S]+== release.json/);
  assert.match(record,/commit .* -- release.json/);
  assert.ok(record.indexOf('node tools/receipt.mjs') < record.indexOf('git push origin'));
  assert.doesNotMatch(workflow.split('permissions:')[0],/release\.json/);
  assert.match(job('inspect'),/node tools\/receipt.mjs --check/);
  assert.match(job('verify'),/needs.inspect.outputs.current != 'true'/);
  for (const component of ['backend','frontend']) {
    const digest = component + '_digest';
    assert.ok(job('images').includes('steps.pair.outputs.' + digest));
    assert.ok(record.includes('needs.images.outputs.' + digest));
    for (const name of ['inspect','images']) assert.ok(job(name).includes('EXPECTED_' + digest.toUpperCase()));
  }
});

test('approval checked before sync, version checked before promotion, no release event needed', () => {
  assert.match(workflow,/cron: '[0-5]?\d \* \* \* \*'/);
  assert.match(workflow,/workflow_dispatch:/);
  assert.match(workflow,/cancel-in-progress: false/);
  const sync = job('sync');
  assert.match(sync, /vars.PATRON_APPROVED_RECIPE/);
  const command = sync.match(/git ls-tree -rz HEAD -- [^|]+\| sha256sum \| cut -d' ' -f1/)?.[0];
  assert.ok(command);
  assert.equal(execFileSync('bash',['-c', command], {encoding:'utf8'}).trim(), recipe());
  assert.ok(sync.indexOf(command) < sync.indexOf('node tools/sources.mjs --update'));
  assert.doesNotMatch(sync,/push .*--force/);
  const main = job('images');
  assert.ok(main.indexOf('bash tools/build.sh') < main.indexOf('git ls-remote'));
  assert.ok(main.indexOf('git ls-remote') < main.indexOf('bash tools/publish.sh'));
  assert.ok(main.indexOf('bash tools/build.sh') < main.indexOf('secrets.DOCKERHUB_TOKEN'));
  assert.match(main, /needs.inspect.outputs.current != 'true'/);
  assert.match(main, /vars.PUBLISH_IMAGES == 'true'/);
  assert.match(job('inspect'), /bash tools\/publish.sh --check/);
  assert.doesNotMatch(workflow, /upload-artifact|docker compose up|SUPABASE_SECRET_KEY|workflow_call/);
});

test('PRs must pass the same external approval check before repository code executes', () => {
  const verify = job('verify');
  const hash = "git ls-tree -rz HEAD -- .github/workflows .gitmodules tools tests runtime compose.yaml changes policy UPSTREAM-EXCEPTIONS.md AGENTS.md package.json package-lock.json .gitattributes | sha256sum | cut -d' ' -f1";
  assert.ok(job('sync').includes(hash));
  assert.ok(verify.includes(hash));
  assert.ok(verify.includes('vars.PATRON_APPROVED_RECIPE'));
  assert.ok(verify.indexOf(hash) < verify.indexOf('npm run verify'));
  assert.ok(verify.indexOf(hash) < verify.indexOf('git submodule update'));
  assert.ok(verify.includes('[[ "$actual" == "$APPROVED" ]]'));
  assert.ok(!workflow.includes('pull_request_target'));
});

test('push of runtime or compose.yaml triggers verification and stays owner-reviewed', () => {
  const pushPaths = workflow.split('\n  push:\n')[1].split('\npermissions:')[0];
  assert.match(pushPaths, /- runtime\/\*\*/);
  assert.match(pushPaths, /- compose\.yaml/);
  const codeowners = readFileSync('.github/CODEOWNERS', 'utf8');
  assert.match(codeowners, /^\/runtime\/ @elconcept$/m);
  assert.match(codeowners, /^\/compose\.yaml @elconcept$/m);
});
