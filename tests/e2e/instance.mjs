import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkImages, digestImages, trialStacks } from '../../runtime/up.mjs';
import { edition } from '../../tools/edition.mjs';
import { recipe } from '../../tools/guard.mjs';
import { readSources } from '../../tools/sources.mjs';
import { validateIdentity } from './steps.mjs';
import { origins } from './origin.mjs';

export function candidateImages(env,{sources,hash,commit}) {
  validateIdentity(env);
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_REPOSITORY !== 'elconcept/patron-build'
      || env.GITHUB_REF !== 'refs/heads/main'
      || !['schedule','workflow_dispatch','push'].includes(env.GITHUB_EVENT_NAME)
      || env.EXPECTED_MAIN !== commit || !/^[a-f0-9]{64}$/.test(hash)
      || env.PATRON_APPROVED_RECIPE !== hash || env.IMAGE_TAG !== edition(sources,hash,env)) {
    throw new Error('Unapproved acceptance inputs');
  }
  origins({FRONTEND_URL:'http://127.0.0.1:3100',NEXT_PUBLIC_API_BASE_URL:env.NEXT_PUBLIC_API_BASE_URL,
    NEXT_PUBLIC_SUPABASE_URL:env.NEXT_PUBLIC_SUPABASE_URL});
  return digestImages(env.DOCKERHUB_USERNAME,env.EXPECTED_BACKEND_DIGEST,env.EXPECTED_FRONTEND_DIGEST);
}

function fromCheckout(host) {
  const git = (...args) => execFileSync('git',args,{encoding:'utf8',stdio:'pipe',
    env:{PATH:host.PATH,HOME:host.HOME}}).trim();
  if (git('status','--porcelain','--untracked-files=normal')) throw new Error('Dirty acceptance checkout');
  return candidateImages(host,{commit:git('rev-parse','HEAD'),sources:readSources(),hash:recipe()});
}

// Check both the name and the Compose project label before and after the
// trial. A pre-existing volume can have the expected name and a foreign owner.
export function resources(project,docker) {
  if (!/^patron-e2e-[a-f0-9]{24}$/.test(project)) throw new Error('Invalid trial project');
  let found = false;
  for (const [command,field,sep] of [
    [['volume','ls'],'Name','_'],[['network','ls'],'Name','_'],[['ps','-a'],'Names','-'],
  ]) {
    const prefix = project + sep;
    const label = 'com.docker.compose.project';
    const rows = docker(...command,'--filter','name=^' + (sep === '-' ? '/' : '') + prefix,
      '--format','{{.' + field + '}} {{.Label "' + label + '"}}');
    for (const line of rows.split('\n').filter(Boolean)) {
      const [name,owner,...extra] = line.split(' ');
      if (!name.startsWith(prefix) || owner !== project || extra.length) throw new Error('Foreign Docker resource');
      found = true;
    }
  }
  return found;
}

function fingerprint(file) {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o777) !== 0o600) {
    throw new Error('Invalid trial configuration');
  }
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

export function isolate({host=process.env,local=false}={}) {
  if (local && host.GITHUB_ACTIONS) throw new Error('No local images in CI');
  if (!local) validateIdentity(host);
  const candidate = local ? undefined : fromCheckout(host);
  const project = 'patron-e2e-' + randomBytes(12).toString('hex');
  const root = resolve('.work');
  const directory = resolve(root,project);
  mkdirSync(root,{recursive:true,mode:0o700});
  if (!lstatSync(root).isDirectory()) throw new Error('Invalid trial directory');
  mkdirSync(directory,{mode:0o700});
  const identity = lstatSync(directory);
  const sameDirectory = () => {
    const current = lstatSync(directory);
    if (!current.isDirectory() || current.ino !== identity.ino || current.dev !== identity.dev) {
      throw new Error('Changed trial directory');
    }
  };
  // No registry login, inherited Compose settings or paths to the host's .env.
  const env = {PATH:host.PATH,HOME:directory};
  const docker = (...args) => {
    try {
      return execFileSync('docker',args,{env,encoding:'utf8',stdio:'pipe',timeout:60000});
    } catch { throw new Error('Docker trial inspection failed'); }
  };
  try {
    if (resources(project,docker)) throw new Error('Trial project already exists');
    const {first,live} = trialStacks({project,candidate,host:{...env,
      ...Object.fromEntries(['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_API_BASE_URL',
        'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY','DOCKERHUB_USERNAME',
        'EXPECTED_BACKEND_DIGEST','EXPECTED_FRONTEND_DIGEST',
        'E2E_OPENROUTER_API_KEY','AZURE_DOCUMENT_ENDPOINT','AZURE_DOCUMENT_KEY'].map(k => [k,host[k]]))}});
    const fingerprintBefore = fingerprint(live.file);
    let volumes;
    function confirm(instance) {
      sameDirectory();
      if (![first,live].includes(instance) || fingerprint(live.file) !== fingerprintBefore
          || !resources(project,docker)) throw new Error('Changed trial state');
      checkImages(instance);
      const current = docker('volume','inspect','--format','{{.Name}} {{.CreatedAt}}',
        ...['db-config','db-data','minio-data','patron-home'].map(id => project + '_' + id));
      if (current.trim().split('\n').length !== 4 || (volumes && volumes !== current)) {
        throw new Error('Trial volumes changed');
      }
      volumes = current;
    }
    function cleanup() {
      sameDirectory();
      if (resources(project,docker)) {
        if (fingerprint(live.file) !== fingerprintBefore) throw new Error('Changed trial configuration');
        live.compose('down','--volumes','--timeout','20');
        if (resources(project,docker)) throw new Error('Trial resources remain');
      }
      sameDirectory();
      rmSync(directory,{recursive:true});
    }
    return {first,live,confirm,cleanup};
  } catch (error) {
    // At this point no containers have been started by this run.
    sameDirectory();
    rmSync(directory,{recursive:true});
    throw error;
  }
}
