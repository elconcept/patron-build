import { createHash } from 'node:crypto';

// Record a step only once its own checks have succeeded.
export const steps = Object.freeze([
  'images','accounts','bootstrap','restart','inventory','mcp','templates','case',
  'scan','retrieval','chats','skills','tables','workflows','research','docx-case',
  'docx','surfaces','cleanup',
]);

const validSteps = new Set(['setup', ...steps]);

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

const retryPattern = /^Repertorium issuance HTTP 429\.( Retry after \d{1,8}s\.)?$/;

// Yield through a full event-loop poll cycle so pending signal watchers (uv_signal_t)
// fire even when the previous await settled in the poll phase before a synchronous call.
export function yieldToEventLoop() {
  return new Promise(resolve => setImmediate(() => setImmediate(resolve)));
}

export class StepFailure extends Error {
  constructor(name, error, cleanupFailed = false) {
    // Validate name against closed set
    const stepName = (typeof name === 'string' && validSteps.has(name)) ? name : 'setup';

    // Safely read message ONCE, never touch error.stack
    let message = '';
    try { message = error?.message; } catch {}

    // Strict match only for Repertorium HTTP 429
    const baseReason = (typeof message === 'string' && retryPattern.test(message))
      ? message
      : 'check failed';
    const reason = cleanupFailed ? baseReason + '; cleanup failed' : baseReason;

    super('E2E failed at ' + stepName + ' (' + reason + ')');
    this.name = 'StepFailure';
    this.step = stepName;
    this.reason = reason;
    // Ensure cause is undefined (don't leak the original error)
    Object.defineProperty(this, 'cause', { value: undefined, enumerable: false, configurable: true });
  }
}

export async function executeSteps(actions, emit, signal) {
  const completed = [];
  let active = 'setup';
  let primary = null;

  let cleanupDone = false;
  async function run(name) {
    active = name;
    if (signal) {
      await yieldToEventLoop();
      if (name !== 'cleanup') signal.throwIfAborted();
    }
    if (await actions[name](Object.freeze([...completed])) === false) throw new Error();
    if (name === 'cleanup') cleanupDone = true;
    if (signal) {
      await yieldToEventLoop();
      if (name !== 'cleanup') signal.throwIfAborted();
    }
    completed.push(name);
    await emit(name);
    if (signal) {
      await yieldToEventLoop();
      if (name !== 'cleanup') signal.throwIfAborted();
    }
  }

  try {
    if (Object.keys(actions).length !== steps.length
        || !steps.every(name => Object.hasOwn(actions,name) && typeof actions[name] === 'function')) {
      throw new Error();
    }
    // Check signal before first step (catches signal sent during isolate() sync phase)
    if (signal) {
      await yieldToEventLoop();
      signal.throwIfAborted();
    }
    for (const step of steps.slice(0,-1)) await run(step);
  } catch (error) {
    primary = new StepFailure(active, error);
  } finally {
    try {
      await run('cleanup');
    } catch (cleanupError) {
      if (primary) {
        if (cleanupDone) throw primary;
        throw new StepFailure(primary.step, { message: primary.reason }, true);
      }
      throw new StepFailure('cleanup', cleanupError);
    }
  }

  if (primary) throw primary;

  // Final signal check after cleanup completes
  if (signal) {
    await yieldToEventLoop();
    if (signal.aborted) throw new StepFailure('cleanup');
  }

  return completed;
}
