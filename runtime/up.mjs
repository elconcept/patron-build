import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { edition } from '../tools/edition.mjs';
import { recipe } from '../tools/guard.mjs';
import { publicConfig } from '../tools/public-config.mjs';
import { expectedPair, readReceipt } from '../tools/receipt.mjs';
import { readSources } from '../tools/sources.mjs';
import { ensureConfig } from './config.mjs';
import { materialize } from './db/inputs.mjs';

const localPair = { PATRON_BACKEND_IMAGE:'patron-backend:latest', PATRON_FRONTEND_IMAGE:'patron-frontend:latest' };
const localWeb = {
  NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:8800',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY:'sb_publishable_patron_local_e2e',
  NEXT_PUBLIC_API_BASE_URL:'http://127.0.0.1:3101',
};
const model = 'openrouter/openrouter/free';
const minio = 'patron-build-minio:2025-10-15';

export function releaseImages(namespace, config, {
  receipt = readReceipt(), sources = readSources(), hash = recipe(),
} = {}) {
  if (!/^[a-z0-9][a-z0-9_-]{1,38}$/.test(namespace ?? '')) throw new Error('Invalid Hub namespace');
  const pair = expectedPair(receipt,edition(sources,hash,config),sources,hash);
  if (!pair) throw new Error('No matching release. Check recipe, source SHAs and web configuration.');
  return {
    PATRON_BACKEND_IMAGE:namespace + '/patron@' + pair.backend_digest,
    PATRON_FRONTEND_IMAGE:namespace + '/patron@' + pair.frontend_digest,
  };
}

export function checkMarker(hash, marker) {
  if (!/^[a-f0-9]{64}$/.test(hash) || marker !== hash + '  /opt/patron/schema.sql\n') {
    throw new Error('Unexpected database marker');
  }
}

export function stackEnvironment(config, host, e2e) {
  const env = {PATH:host.PATH, HOME:host.HOME};
  if (host.DOCKER_CONFIG) env.DOCKER_CONFIG = host.DOCKER_CONFIG;
  if (!e2e) return env;
  for (const key of ['E2E_OPENROUTER_API_KEY','AZURE_DOCUMENT_ENDPOINT','AZURE_DOCUMENT_KEY']) {
    if (!host[key]) throw new Error('Missing E2E input ' + key);
    env[key] = host[key];
  }
  return {
    ...env, OPENROUTER_BASE_URL:'http://free-router:8080/v1', OPENROUTER_API_KEY:config.ROUTER_TOKEN,
    PATRON_MODELS:model, PATRON_DEFAULT_MODEL:model,
    ANTHROPIC_API_KEY:'', OPENAI_API_KEY:'', GEMINI_API_KEY:'',
  };
}

// Give Compose the validated private file and only the explicitly selected host values.
// The error object from Docker may include interpolated values and must stay private.
function docker(args, env) {
  try {
    return execFileSync('docker',args,{env,encoding:'utf8',stdio:['ignore','pipe','pipe'],
      maxBuffer:16 * 1024 * 1024,timeout:1200000});
  } catch {
    throw new Error('Docker operation failed');
  }
}

export function stack({local=false,e2e=false,host=process.env,
  project=e2e ? 'patron-e2e' : local ? 'patron-local' : 'patron-dev',
  directory=e2e ? '.work/e2e' : local ? '.work/local' : '.'} = {}) {
  if (!/^[a-z][a-z0-9-]+$/.test(project)) throw new Error('Invalid Compose project');
  const file = resolve(directory,'.env');
  const inputs = resolve('.work',project,'inputs');
  mkdirSync(directory,{recursive:true,mode:0o700});
  let defaults = {};
  if (!existsSync(file)) {
    const web = local ? localWeb : publicConfig(host);
    const images = local ? localPair : releaseImages(host.DOCKERHUB_USERNAME,web);
    if (docker(['volume','ls','--quiet','--filter','label=com.docker.compose.project=' + project],
      stackEnvironment({},host,false)).trim()) {
      throw new Error('Missing private configuration for existing volumes');
    }
    defaults = {
      ...images,...web,...(local ? {} : { DOCKERHUB_USERNAME:host.DOCKERHUB_USERNAME }),
      PATRON_INPUTS:inputs, FRONTEND_URL:host.FRONTEND_URL || 'http://127.0.0.1:3100',
      ALLOW_US_PROVIDERS:'true', PATRON_ALLOW_PRIVILEGED_CLOUD:'true',
      PATRON_MODELS:model, PATRON_DEFAULT_MODEL:model,
    };
  }
  const config = ensureConfig(file,defaults);
  const images = local ? localPair : releaseImages(config.DOCKERHUB_USERNAME,config);
  for (const [k,v] of Object.entries(local ? {...images,...localWeb} : images)) {
    if (v !== config[k]) throw new Error('Configuration differs from selected images');
  }
  if (config.PATRON_INPUTS !== inputs) throw new Error('Invalid private inputs directory');
  const env = stackEnvironment(config,host,e2e);
  const compose = (...args) => docker(['compose','--project-name',project,'--env-file',file,
    '--file','compose.yaml',...(e2e ? ['--profile','e2e'] : []),...args],env);
  return {compose, config, inputs, env, local, project, e2e, images};
}

export async function up(instance) {
  const {compose, inputs, env, local, images} = instance;
  console.log('Checking source inputs and schema');
  const hash = await materialize(inputs);
  compose('config','-q');
  if (local) {
    for (const image of Object.values(images)) docker(['image','inspect','--format','{{.Id}}',image],env);
  }
  if (!docker(['image','ls','--quiet',minio],env).trim()) {
    console.log('Building pinned MinIO');
    compose('build','minio');
  }
  console.log('Starting isolated Compose services');
  compose('up','--detach','--wait','--wait-timeout','180','--no-build');
  checkMarker(hash,compose('exec','-T','db','sh','-ec','cat "$PGDATA/.patron-schema"'));
  for (const [service,image] of [['backend',images.PATRON_BACKEND_IMAGE],['frontend',images.PATRON_FRONTEND_IMAGE]]) {
    const id = compose('ps','-q',service).trim();
    if (!/^[a-f0-9]{64}$/.test(id) || docker(['inspect','--format','{{.Image}}',id],env) !==
        docker(['image','inspect','--format','{{.Id}}',image],env)) throw new Error('Running image mismatch');
  }
  console.log('Database marker and both running images verified');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const flags = process.argv.slice(2);
  if (flags.some(flag => !['--local','--e2e'].includes(flag))) throw new Error('Unknown option');
  try {
    await up(stack({local:flags.includes('--local'),e2e:flags.includes('--e2e')}));
  } catch (error) {
    const reason = /^(No matching release|Configuration differs|Missing private configuration for existing volumes|Missing E2E input|Changed input file|Unexpected database marker|Invalid Hub namespace|Docker operation failed)\b/.exec(error.message);
    console.error('Compose stopped. ' + (reason?.[1] || 'Check inputs, private configuration and services.'));
    process.exitCode = 1;
  }
}
