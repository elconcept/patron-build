import { createHash } from 'node:crypto';

// Record a step only once its own checks have succeeded.
export const steps = Object.freeze([
  'images','accounts','bootstrap','restart','inventory','mcp','templates','case',
  'scan','retrieval','chats','skills','tables','workflows','research','docx-case',
  'docx','surfaces','cleanup',
]);

// Field order and final LF are shared with tools/publish.sh --promote.
const digest = /^sha256:[0-9a-f]{64}$/;
const positive = /^[1-9][0-9]*$/;
const fields = {
  IMAGE_TAG: /^sha-[0-9a-f]{24}$/,
  EXPECTED_BACKEND_DIGEST: digest,
  EXPECTED_FRONTEND_DIGEST: digest,
  EXPECTED_MAIN: /^[a-f0-9]{40}$/,
  GITHUB_RUN_ID: positive,
  GITHUB_RUN_ATTEMPT: positive,
};

export function validateIdentity(env) {
  if (!env || typeof env !== 'object' || Array.isArray(env)) throw new Error('Invalid env');
  for (const [key,pattern] of Object.entries(fields)) {
    if (!Object.hasOwn(env,key) || typeof env[key] !== 'string' || !pattern.test(env[key])) {
      throw new Error('Invalid env ' + key);
    }
  }
  if (env.EXPECTED_BACKEND_DIGEST === env.EXPECTED_FRONTEND_DIGEST) {
    throw new Error('Image digests must differ');
  }
}

export function acceptanceProof(env, completed) {
  validateIdentity(env);
  if (!Array.isArray(completed) || completed.length !== steps.length
    || steps.some((name,i) => !Object.hasOwn(completed,i) || completed[i] !== name)) {
    throw new Error('Expected all steps completed exactly once in order');
  }
  const input = Object.keys(fields).map(key => env[key]).join('\n') + '\n';
  return createHash('sha256').update(input).digest('hex');
}

export class StepFailure extends Error {
  constructor(name,error) {
    // Surface only bounded diagnostics. SDK errors and assertion diffs may
    // contain credentials, full upstream responses or page content.
    const limit = /^Repertorium issuance HTTP 429\.( Retry after \d{1,8}s\.)?$/.test(error?.message);
    const line = error?.stack?.match(/\/(?:tests\/e2e|runtime)\/[a-z-]+\.mjs:\d+:\d+/)?.[0];
    const reason = limit ? error.message : line || 'check failed';
    super('E2E failed at ' + name + ' (' + reason + ')');
  }
}

export async function executeSteps(actions, emit, signal) {
  const completed = [];
  let active = 'setup';
  async function run(name) {
    active = name;
    if (name !== 'cleanup') signal?.throwIfAborted();
    if (await actions[name](Object.freeze([...completed])) === false) throw new Error();
    if (name !== 'cleanup') signal?.throwIfAborted();
    completed.push(name);
    await emit(name);
  }
  try {
    if (Object.keys(actions).length !== steps.length
        || !steps.every(name => Object.hasOwn(actions,name) && typeof actions[name] === 'function')) {
      throw new Error();
    }
    for (const step of steps.slice(0,-1)) await run(step);
  } catch (error) {
    throw new StepFailure(active,error);
  } finally {
    try { await run('cleanup'); }
    catch (error) { throw new StepFailure('cleanup',error); }
  }
  if (signal?.aborted) throw new StepFailure('cleanup');
  return completed;
}
