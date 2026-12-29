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
