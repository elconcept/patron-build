import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { edition } from '../tools/edition.mjs';
import { recipe } from '../tools/guard.mjs';
import { publicConfig } from '../tools/public-config.mjs';
import { expectedPair, readReceipt } from '../tools/receipt.mjs';
import { connectors, readSources } from '../tools/sources.mjs';
import { ensureConfig } from './config.mjs';
import { materialize } from './db/inputs.mjs';
import { accounts } from './accounts.mjs';
import { setupConnectors } from './connectors.mjs';

const localPair = { PATRON_BACKEND_IMAGE:'patron-backend:latest', PATRON_FRONTEND_IMAGE:'patron-frontend:latest' };
const localWeb = {
  NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:8800',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY:'sb_publishable_patron_local_e2e',
  NEXT_PUBLIC_API_BASE_URL:'http://127.0.0.1:8800/backend',
};
const model = 'openrouter/openrouter/free';
const minio = 'patron-build-minio:2025-10-15';

export function digestImages(namespace,backend,frontend) {
  if (typeof namespace !== 'string' || !/^[a-z0-9][a-z0-9_-]{1,38}$/.test(namespace)) {
    throw new Error('Invalid Hub namespace');
  }
  if (backend === frontend || ![backend,frontend].every(d => typeof d === 'string' && /^sha256:[a-f0-9]{64}$/.test(d))) {
    throw new Error('Invalid Hub digest pair');
  }
  return {
    PATRON_BACKEND_IMAGE:namespace + '/patron@' + backend,
    PATRON_FRONTEND_IMAGE:namespace + '/patron@' + frontend,
  };
}

export function releaseImages(namespace, config, {
  receipt = readReceipt(), sources = readSources(), hash = recipe(),
} = {}) {
  const pair = expectedPair(receipt,edition(sources,hash,config),sources,hash);
  if (!pair) throw new Error('No matching release. Check recipe, source SHAs and web configuration.');
  return digestImages(namespace,pair.backend_digest,pair.frontend_digest);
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
function docker(args, env, input) {
  try {
    return execFileSync('docker',args,{env,encoding:'utf8',input,stdio:'pipe',
      maxBuffer:16 * 1024 * 1024,timeout:1200000});
  } catch {
    throw new Error('Docker operation failed');
  }
}

export function stack({local=false,e2e=false,host=process.env,
  project=e2e ? 'patron-e2e' : local ? 'patron-local' : 'patron-dev',
  directory=e2e ? '.work/e2e' : local ? '.work/local' : '.'} = {}) {
  return configuredStack({local,e2e,host,project,directory});
}

// For the acceptance runner only. Neither the CLI nor an .env can switch a
// normal dev installation from release.json to a pair awaiting acceptance.
export function trialStacks({project,host,candidate}) {
  if (!/^patron-e2e-[a-f0-9]{24}$/.test(project)) throw new Error('Invalid trial project');
  if (candidate !== undefined) {
    const expected = digestImages(host.DOCKERHUB_USERNAME,host.EXPECTED_BACKEND_DIGEST,host.EXPECTED_FRONTEND_DIGEST);
    if (!candidate || Object.keys(candidate).length !== 2 ||
        Object.keys(expected).some(key => candidate[key] !== expected[key])) throw new Error('Invalid trial pair');
    candidate = expected;
  }
  const directory = resolve('.work',project);
  if (existsSync(resolve(directory,'.env'))) throw new Error('Trial configuration already exists');
  const options = {project,host,directory,local:!candidate,candidate};
  const first = configuredStack({...options,e2e:false});
  const live = configuredStack({...options,e2e:true});
  return {first,live};
}

function configuredStack({local,e2e,host,project,directory,candidate}) {
  if (!/^[a-z][a-z0-9-]+$/.test(project)) throw new Error('Invalid Compose project');
  const file = resolve(directory,'.env');
  const inputs = resolve('.work',project,'inputs');
  mkdirSync(directory,{recursive:true,mode:0o700});
  let defaults = {};
  if (!existsSync(file)) {
    const web = local ? localWeb : publicConfig(host);
    const images = local ? localPair : candidate ?? releaseImages(host.DOCKERHUB_USERNAME,web);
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
  const images = local ? localPair : candidate ?? releaseImages(config.DOCKERHUB_USERNAME,config);
  for (const [k,v] of Object.entries(local ? {...images,...localWeb} : images)) {
    if (v !== config[k]) throw new Error('Configuration differs from selected images');
  }
  if (config.PATRON_INPUTS !== inputs) throw new Error('Invalid private inputs directory');
  const env = stackEnvironment(config,host,e2e);
  const command = ['compose','--project-name',project,'--env-file',file,
    '--file','compose.dev.yaml',...(e2e ? ['--profile','e2e'] : [])];
  const compose = (...args) => docker([...command,...args],env);
  const pipe = (input,...args) => docker([...command,...args],env,input);
  return {compose, pipe, config, inputs, env, local, project, e2e, images, trial:Boolean(candidate),file};
}

export function restartBackend({compose}) {
  compose('restart','--no-deps','backend');
  compose('up','--detach','--wait','--wait-timeout','120','--no-build','--no-deps','--no-recreate','backend');
}

export async function prepareOperator(instance) {
  const {config,pipe} = instance;
  const web = publicConfig(config);
  if (web.NEXT_PUBLIC_API_BASE_URL !== web.NEXT_PUBLIC_SUPABASE_URL + '/backend') {
    throw new Error('Expected shared origin with /backend');
  }
  pipe(JSON.stringify(web),'exec','-T','frontend','node','-e',readFileSync('runtime/gateway/web.cjs','utf8'));
  console.log('Verified public settings in Next assets');
  const {operator,api} = accounts(config);
  const {token} = await operator();
  const request = api(token);
  const call = async (path,body) => {
    const result = await request(path,body ? 'POST' : 'GET',body);
    if (path === '/connectors/repertorium/chat' && result.status === 429) {
      const after = result.retryAfter === undefined ? '' : ' Retry after ' + result.retryAfter + 's.';
      throw new Error('Repertorium issuance HTTP 429.' + after);
    }
    if (result.status !== 200 || !result.data) throw new Error('Bootstrap failed at ' + path + ' HTTP ' + result.status);
    return result.data;
  };
  const flags = await call('/api/config/egress');
  if (flags.us_providers?.allowed !== (config.ALLOW_US_PROVIDERS === 'true')
    || flags.privileged_cloud?.allowed !== (config.PATRON_ALLOW_PRIVILEGED_CLOUD === 'true')) {
    throw new Error('Cloud settings mismatch');
  }
  if (instance.e2e) {
    const result = await request('/user/profile','PATCH',{tabularModel:model});
    if (result.status !== 200 || result.data?.tabularModel !== model) throw new Error('E2E table profile mismatch');
  }
  console.log('Verified Studio, operator account and cloud flags');
  return call;
}

export async function bootstrap(instance) {
  const call = await prepareOperator(instance);
  await setupConnectors(call,() => restartBackend(instance));
  for (const name of connectors) {
    if (name === 'eu-sparql') continue;
    const state = await call('/connectors/' + name + '/gateway');
    if (!['allowed','audit'].includes(state.gatewayAction)) throw new Error('Unexpected MCP decision');
  }
  const list = (await call('/connectors')).connectors;
  for (const name of [...connectors,'repertorium']) {
    const item = list.find(entry => entry.name === name);
    if (!item?.enabled || item.gateway || (name === 'repertorium' && !item.chatTools)) {
      throw new Error('Inactive connector ' + name);
    }
  }
  console.log('Verified seven bundled connectors and Repertorium');
}

export async function services(instance) {
  const {compose, inputs, env, local, images} = instance;
  console.log('Checking source inputs and schema');
  const hash = await materialize(inputs);
  compose('config','-q');
  if (local || instance.trial) {
    for (const image of Object.values(images)) docker(['image','inspect','--format','{{.Id}}',image],env);
  }
  if (!docker(['image','ls','--quiet',minio],env).trim()) {
    console.log('Building pinned MinIO');
    compose('build','minio');
  }
  console.log('Starting isolated Compose services');
  compose('up','--detach','--wait','--wait-timeout','180','--no-build');
  checkMarker(hash,compose('exec','-T','db','sh','-ec','cat "$PGDATA/.patron-schema"'));
  checkImages(instance,true);
  console.log('Database marker and both running images verified');
}

export function checkImages({compose,images,env},recreate=false) {
  for (const [service,image] of [['backend',images.PATRON_BACKEND_IMAGE],['frontend',images.PATRON_FRONTEND_IMAGE]]) {
    const expected = docker(['image','inspect','--format','{{.Id}}',image],env);
    const running = () => {
      const id = compose('ps','-q',service).trim();
      if (!/^[a-f0-9]{64}$/.test(id)) throw new Error('Missing container');
      return docker(['inspect','--format','{{.Image}}',id],env);
    };
    // Compose can reuse a container when only the provenance manifest changed.
    if (running() !== expected) {
      if (!recreate) throw new Error('Running image mismatch');
      console.log('Recreating ' + service + ' to match the selected image');
      compose('up','--detach','--no-deps','--no-build','--force-recreate','--wait','--wait-timeout','120',service);
      if (running() !== expected) throw new Error('Running image mismatch');
    }
  }
}

export async function up(instance) {
  await services(instance);
  await bootstrap(instance);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const flags = process.argv.slice(2);
  if (flags.some(flag => !['--local','--e2e'].includes(flag))) throw new Error('Unknown option');
  try {
    await up(stack({local:flags.includes('--local'),e2e:flags.includes('--e2e')}));
  } catch (error) {
    const reason = /^(No matching release|Configuration differs|Missing private configuration for existing volumes|Missing E2E input|Changed input file|Unexpected database marker|Invalid Hub namespace|Docker operation failed)\b/.exec(error.message);
    const limit = /^Repertorium issuance HTTP 429\.( Retry after \d{1,8}s\.)?$/.test(error.message);
    console.error('Startup incomplete. ' + (limit ? error.message : reason?.[1] || 'Check inputs, private configuration and services.'));
    process.exitCode = 1;
  }
}
