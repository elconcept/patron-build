import assert from 'node:assert/strict';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checkInventory } from '../../runtime/inventory.mjs';
import { accounts } from '../../runtime/accounts.mjs';
import { services, bootstrap, up, restartBackend } from '../../runtime/up.mjs';
import { isolate } from './instance.mjs';
import { executeSteps, StepFailure, acceptanceProof, steps } from './steps.mjs';
import { checkAccounts } from './accounts.mjs';
import { verifyBootstrap } from './bootstrap.mjs';
import { verifyCase } from './cases.mjs';
import { verifyMcp } from './mcp.mjs';
import { uploadScan, verifyRetrieval } from './documents.mjs';
import { verifyChats } from './chat.mjs';
import { verifySkills } from './skills.mjs';
import { verifyTables } from './tables.mjs';
import { verifyWorkflows } from './workflows.mjs';
import { verifyResearch, checkSurfaces } from './surfaces.mjs';
import { verifyDocx } from './docx.mjs';

const surfaces = ['templates','skills','tables','workflows','research','docx'];

function operatorFile({compose}) {
  const path = '/home/patron/.patron/mcp-servers.operator.json';
  const digest = compose('exec','-T','backend','sha256sum',path);
  assert.ok(/^[a-f0-9]{64}  /.test(digest) && digest.slice(66) === path + '\n');
  return digest;
}

// The same two running images, DB, operator and volumes must survive both
// phases, connector activation, the second start and the OCR restart.
export function scenarios({first,live,confirm,cleanup}) {
  let inventory, item, doc, other, operator, before;
  const {config} = live;
  return {
    async images() {
      await services(first);
      confirm(first);
    },
    async accounts() {
      await checkAccounts(first.config);
      operator = (await accounts(first.config).session()).id;
      await services(live);
      confirm(live);
      assert.ok(operator && (await accounts(config).session()).id === operator);
    },
    async bootstrap() {
      await bootstrap(live);
      await verifyBootstrap(live);
      confirm(live);
      before = operatorFile(live);
    },
    async restart() {
      restartBackend(live);
      await up(live);
      await verifyBootstrap(live);
      confirm(live);
      assert.ok(operatorFile(live) === before && (await accounts(config).session()).id === operator);
    },
    inventory() {
      const probe = readFileSync('runtime/inventory.mjs');
      inventory = checkInventory(JSON.parse(live.pipe(probe,'exec','-T','backend','node','--input-type=module','-','--image')));
    },
    mcp() { verifyMcp(live); },
    async templates() {
      const {createCase} = await import('./web.mjs');
      const {verifyTemplates} = await import('./templates.mjs');
      let checked = 0;
      item = await createCase(config,async (...args) => {
        await verifyTemplates(...args);
        checked++;
      });
      assert.equal(checked,1);
    },
    async case() {
      const {session,api} = accounts(config);
      await verifyCase(api((await session()).token),item);
    },
    async scan() { doc = await uploadScan(live,item); },
    retrieval() {
      verifyRetrieval(live,doc);
      confirm(live);
    },
    chats:() => verifyChats(live,item,doc),
    skills:() => verifySkills(live,item,inventory),
    tables:() => verifyTables(live,item,doc),
    workflows:() => verifyWorkflows(live,inventory),
    research:() => verifyResearch(live),
    async 'docx-case'() {
      const {createCase} = await import('./web.mjs');
      other = await createCase(config);
      assert.ok(other.id && item.id !== other.id);
    },
    docx:() => verifyDocx(live,other),
    surfaces(completed) {
      checkSurfaces(completed.filter(name => surfaces.includes(name)));
      confirm(live);
      assert.ok(operatorFile(live) === before);
    },
    cleanup,
  };
}

async function main(args) {
  const local = args.length === 1 && args[0] === '--local';
  if (!local && (args.length || !process.env.GITHUB_OUTPUT)) throw new Error();
  const host = {...process.env};
  for (const key of ['GITHUB_OUTPUT','GITHUB_STEP_SUMMARY','GITHUB_ENV','GITHUB_PATH',
    'E2E_OPENROUTER_API_KEY','AZURE_DOCUMENT_ENDPOINT','AZURE_DOCUMENT_KEY']) delete process.env[key];
  const abort = new AbortController();
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,() => abort.abort());
  // Logs from runtimes, errors and document assertions are never CI output.
  for (const level of ['debug','error','warn','info','log']) console[level] = () => {};
  const announce = name => {
    assert.ok(steps.includes(name));
    process.stdout.write('E2E passed ' + name + '\n');
    if (!local && host.GITHUB_STEP_SUMMARY) appendFileSync(host.GITHUB_STEP_SUMMARY,'- [x] ' + name + '\n');
  };
  const trial = isolate({host,local});
  const completed = await executeSteps(scenarios(trial),announce,abort.signal);
  if (local) {
    assert.deepEqual(completed,steps);
    process.stdout.write('Local E2E complete\n');
    return;
  }
  const proof = acceptanceProof(host,completed);
  abort.signal.throwIfAborted();
  appendFileSync(host.GITHUB_OUTPUT,'e2e_proof=' + proof + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => {
    process.stderr.write((error instanceof StepFailure ? error.message : 'E2E setup or proof failed') + '\n');
    process.exitCode = 1;
  });
}
