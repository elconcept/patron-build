import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, statSync, truncateSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checkInventory } from '../../runtime/inventory.mjs';
import { accounts } from '../../runtime/accounts.mjs';
import { services, bootstrap, up, restartBackend } from '../../runtime/up.mjs';
import { isolate } from './instance.mjs';
import { executeSteps, StepFailure, acceptanceProof, steps, yieldToEventLoop } from './steps.mjs';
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
export function scenarios({first,live,confirm,cleanup}, deps = {}) {
  const {
    checkAccounts: checkAccountsFn = checkAccounts,
    accounts: accountsFn = accounts,
    services: servicesFn = services,
    bootstrap: bootstrapFn = bootstrap,
    up: upFn = up,
    restartBackend: restartBackendFn = restartBackend,
    verifyBootstrap: verifyBootstrapFn = verifyBootstrap,
    operatorFile: operatorFileFn = operatorFile,
  } = deps;

  let inventory, item, doc, other, operator, before;
  const {config} = live;
  return {
    async images() {
      await servicesFn(first);
      confirm(first);
    },
    async accounts() {
      await checkAccountsFn(first.config);
      operator = (await accountsFn(first.config).session()).id;
      await servicesFn(live);
      confirm(live);
      assert.ok(operator && (await accountsFn(config).session()).id === operator);
    },
    async bootstrap() {
      await bootstrapFn(live);
      await verifyBootstrapFn(live);
      confirm(live);
      before = operatorFileFn(live);
    },
    async restart() {
      restartBackendFn(live);
      // Verify persistence BEFORE second start
      confirm(live);
      assert.ok(operatorFileFn(live) === before && (await accountsFn(config).session()).id === operator);
      await verifyBootstrapFn(live);
      // Now second idempotent start
      await upFn(live);
      confirm(live);
      assert.ok(operatorFileFn(live) === before && (await accountsFn(config).session()).id === operator);
      await verifyBootstrapFn(live);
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
      const {session,api} = accountsFn(config);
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
      assert.ok(operatorFileFn(live) === before);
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
  let stdoutFailed = false;
  let proofStartSize = null;

  function rollbackProof() {
    if (proofStartSize === null || !host.GITHUB_OUTPUT) return;
    try { truncateSync(host.GITHUB_OUTPUT, proofStartSize); } catch {}
    proofStartSize = null;
  }

  // Install signal handlers BEFORE isolate()
  // Use process.on (not once) so second SIGINT during cleanup cannot kill process before cleanup completes
  function onSignal() {
    abort.abort();
    process.exitCode = 1;
    rollbackProof();
  }
  for (const signal of ['SIGINT','SIGTERM']) process.on(signal, onSignal);

  // Handle EPIPE on stdout/stderr
  process.stdout.on('error', () => {
    stdoutFailed = true;
    process.exitCode = 1;
    abort.abort();
    rollbackProof();
  });
  process.stderr.on('error', () => {});

  // Logs from runtimes, errors and document assertions are never CI output.
  for (const level of ['debug','error','warn','info','log']) console[level] = () => {};

  const announce = async (name) => {
    assert.ok(steps.includes(name));
    if (stdoutFailed) {
      if (name === 'cleanup') return;
      throw new Error('stdout failed');
    }
    await new Promise((resolve, reject) => {
      process.stdout.write('E2E passed ' + name + '\n', (err) => {
        if (!err) return resolve();
        stdoutFailed = true;
        process.exitCode = 1;
        if (name === 'cleanup') return resolve();
        reject(err);
      });
    });
    if (!local && host.GITHUB_STEP_SUMMARY) {
      try {
        appendFileSync(host.GITHUB_STEP_SUMMARY,'- [x] ' + name + '\n');
      } catch (err) {
        stdoutFailed = true;
        process.exitCode = 1;
        if (name !== 'cleanup') throw err;
      }
    }
  };

  const trial = isolate({host,local});
  const completed = await executeSteps(scenarios(trial),announce,abort.signal);

  if (local) {
    assert.deepEqual(completed,steps);
    await yieldToEventLoop();
    if (abort.signal.aborted || stdoutFailed) throw new StepFailure('cleanup');
    await new Promise((resolve, reject) => {
      process.stdout.write('Local E2E complete\n', (err) => err ? reject(err) : resolve());
    });
    await yieldToEventLoop();
    if (abort.signal.aborted || stdoutFailed) throw new StepFailure('cleanup');
    return;
  }

  // Before writing proof, yield to event loop and check for abort/EPIPE
  await yieldToEventLoop();
  if (abort.signal.aborted || stdoutFailed) throw new StepFailure('cleanup');

  const proof = acceptanceProof(host,completed);
  abort.signal.throwIfAborted();
  proofStartSize = statSync(host.GITHUB_OUTPUT, { throwIfNoEntry: false })?.size ?? 0;
  try {
    appendFileSync(host.GITHUB_OUTPUT,'e2e_proof=' + proof + '\n');
  } catch (error) {
    rollbackProof();
    throw error;
  }
  await yieldToEventLoop();
  if (abort.signal.aborted || stdoutFailed) {
    rollbackProof();
    throw new StepFailure('cleanup');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => {
    process.stderr.write((error instanceof StepFailure ? error.message : 'E2E setup or proof failed') + '\n');
    process.exitCode = 1;
  });
}
