import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureConfig } from '../runtime/config.mjs';

import { saveInput } from '../runtime/db/inputs.mjs';
import { releaseImages, stackEnvironment, checkMarker } from '../runtime/up.mjs';
import { edition } from '../tools/edition.mjs';
import { readReceipt } from '../tools/receipt.mjs';

test('verified inputs keep bind mount identity and refuse changed or linked schema', t => {
  const temp = mkdtempSync(join(tmpdir(), 'db-input-'));
  t.after(() => rmSync(temp,{recursive:true,force:true}));
  const file = join(temp,'schema.sql');
  const bytes = Buffer.from('verified');
  saveInput(file, bytes);
  const original = statSync(file).ino;
  saveInput(file, bytes);
  assert.equal(statSync(file).ino,original);
  assert.throws(() => saveInput(file, Buffer.from('another version')), /Changed/);
  assert.deepEqual(readFileSync(file),bytes);
  const link = join(temp,'link');
  symlinkSync(file,link);
  assert.throws(() => saveInput(link,bytes));
  writeFileSync(file,'edited');
  assert.throws(() => saveInput(file,bytes), /Changed/);
  const hash = 'a'.repeat(64);
  checkMarker(hash, hash + '  /opt/patron/schema.sql\n');
  assert.throws(() => checkMarker(hash, 'b'.repeat(64) + '  /opt/patron/schema.sql\n'));
});

test('release binds both digests to the exact sources, recipe and three public values', t => {
  const { env } = compose(t);
  const previous = readReceipt();
  const { sources, recipe } = previous;
  const receipt = {...previous,tag:edition(sources,recipe,env)};
  const options = {receipt,sources,hash:recipe};
  const images = releaseImages('sample',env,options);
  assert.equal(images.PATRON_BACKEND_IMAGE,'sample/patron@' + receipt.backend_digest);
  assert.equal(images.PATRON_FRONTEND_IMAGE,'sample/patron@' + receipt.frontend_digest);
  assert.throws(() => releaseImages('sample',env,{...options,hash:'c'.repeat(64)}));
  assert.throws(() => releaseImages('sample',env,{...options,receipt:null}));
  assert.throws(() => releaseImages('user@remote',env,options));
  for (const key of Object.keys(env).filter(key => key.startsWith('NEXT_PUBLIC_'))) {
    assert.throws(() => releaseImages('sample',{...env,[key]:env[key]+'z'},options));
  }
});

test('E2E isolates the provider key, enforces the router and excludes unrelated credentials', t => {
  const { env } = compose(t);
  const supplied = { PATH:'/usr/bin', HOME:'/tmp', DOCKERHUB_TOKEN:'hidden', GH_TOKEN:'private',
    OPENROUTER_API_KEY:'operator', E2E_OPENROUTER_API_KEY:'sk-or-synthetic',
    AZURE_DOCUMENT_ENDPOINT:'https://test.cognitiveservices.azure.com', AZURE_DOCUMENT_KEY:'synthetic' };
  const clean = stackEnvironment(env,supplied,true);
  assert.equal(clean.OPENROUTER_API_KEY,env.ROUTER_TOKEN);
  assert.equal(clean.OPENROUTER_BASE_URL,'http://free-router:8080/v1');
  assert.equal(clean.E2E_OPENROUTER_API_KEY,supplied.E2E_OPENROUTER_API_KEY);
  assert.equal(clean.AZURE_DOCUMENT_KEY,supplied.AZURE_DOCUMENT_KEY);
  assert.ok(!clean.DOCKERHUB_TOKEN && !clean.GH_TOKEN);
  assert.throws(() => stackEnvironment(env,{},true));
  const plain = stackEnvironment(env,supplied,false);
  assert.ok(!plain.E2E_OPENROUTER_API_KEY && !plain.OPENROUTER_API_KEY);
});

function compose(t) {
  const temp = mkdtempSync(join(tmpdir(), 'compose-test-'));
  t.after(() => rmSync(temp,{recursive:true,force:true}));
  const file = join(temp,'.env');
  const env = ensureConfig(file, {
    PATRON_BACKEND_IMAGE:'patron-backend:latest', PATRON_FRONTEND_IMAGE:'patron-frontend:latest',
    FRONTEND_URL:'http://127.0.0.1:3100', NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:8800',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY:'sb_publishable_sample',
    NEXT_PUBLIC_API_BASE_URL:'http://127.0.0.1:3101', PATRON_INPUTS:temp,
    PATRON_MODELS:'openrouter/openrouter/free', PATRON_DEFAULT_MODEL:'openrouter/openrouter/free',
    ALLOW_US_PROVIDERS:'true', PATRON_ALLOW_PRIVILEGED_CLOUD:'true',
  });
  const result = execFileSync('docker',['compose','--env-file',file,'-f','compose.dev.yaml','--profile','e2e',
    'config','--format','json'], {encoding:'utf8', env:{PATH:process.env.PATH,HOME:process.env.HOME,
      E2E_OPENROUTER_API_KEY:'synthetic-secret',AZURE_DOCUMENT_KEY:'synthetic-ocr'}});
  return { ...JSON.parse(result), env };
}

test('standalone stack publishes only loopback, separates credentials and does not build Patron', t => {
  const { services, env } = compose(t);
  for (const name of ['db','auth','rest','studio','meta','api-gw','minio','bucket','backend','frontend','free-router']) {
    assert.ok(services[name],name);
  }
  for (const [name, service] of Object.entries(services)) {
    assert.ok(!service.privileged && !service.container_name);
    for (const p of service.ports ?? []) assert.equal(p.host_ip,'127.0.0.1');
    assert.doesNotMatch(JSON.stringify(service),/docker\.sock|synthetic-secret/);
    if (!['minio','frontend','backend','bucket'].includes(name)) assert.match(service.image,/@sha256:[a-f0-9]{64}$/);
    if (name !== 'backend') assert.ok(!JSON.stringify(service).includes('synthetic-ocr'));
    if (name !== 'free-router') assert.ok(!service.secrets);
  }
  assert.ok(!services.backend.build && !services.frontend.build);
  assert.equal(services.backend.environment.PATRON_ADMIN_EMAILS,env.PATRON_ADMIN_EMAIL);
  assert.equal(services.backend.environment.SUPABASE_SECRET_KEY,env.SERVICE_ROLE_KEY);
  assert.equal(services.backend.environment.R2_ENDPOINT_URL,'http://minio:9000');
  assert.equal(services.backend.environment.AZURE_DOCUMENT_KEY,'synthetic-ocr');
  for (const flag of ['ALLOW_US_PROVIDERS','PATRON_ALLOW_PRIVILEGED_CLOUD']) {
    assert.equal(services.backend.environment[flag],'true');
  }
  assert.deepEqual(Object.keys(services.frontend.environment).sort(),['NODE_ENV','PORT','SUPABASE_SECRET_KEY']);
});

test('database initializer stops on errors and binds the volume to the schema', () => {
  const script = readFileSync('runtime/db/initialize.sh','utf8');
  assert.match(script,/ON_ERROR_STOP=1/);
  assert.match(script,/single-transaction/);
  assert.match(script,/sha256sum/);
  assert.doesNotMatch(script,/drop |truncate |alter table /i);
});

async function runBucket(options = {}) {
  const vm = await import('node:vm');
  const crypto = await import('node:crypto');
  const source = readFileSync('runtime/storage/bucket.cjs','utf8');
  const calls = [];
  const logs = [];
  const fetchCalls = [];
  class FakeCommand {
    constructor(input) { this.input = input; }
  }
  const makeCommand = kind => class extends FakeCommand {
    constructor(input) { super(input); this.kind = kind; }
  };
  class FakeS3Client {
    constructor(config) { calls.push({ kind: 'client', input: config }); }
    async send(command) {
      calls.push({ kind: command.kind, input: command.input });
      if (command.kind === 'HeadBucket') {
        if (options.headError) throw options.headError();
        return {};
      }
      if (command.kind === 'CreateBucket') {
        if (options.createError) throw options.createError();
        return {};
      }
      if (command.kind === 'PutObject') {
        if (options.putError) throw options.putError();
        return {};
      }
      if (command.kind === 'GetObject') {
        const put = calls.find(c => c.kind === 'PutObject');
        const body = Buffer.from(put?.input?.Body ?? []);
        return { Body: { async transformToByteArray() { return body; } } };
      }
      if (command.kind === 'DeleteObject') {
        if (options.deleteError) throw options.deleteError();
        return {};
      }
      throw new Error(`unexpected command ${command.kind}`);
    }
    destroy() { calls.push({ kind: 'destroy' }); }
  }
  const clientModule = {
    S3Client: FakeS3Client,
    HeadBucketCommand: makeCommand('HeadBucket'),
    CreateBucketCommand: makeCommand('CreateBucket'),
    PutObjectCommand: makeCommand('PutObject'),
    GetObjectCommand: makeCommand('GetObject'),
    DeleteObjectCommand: makeCommand('DeleteObject'),
  };
  const process = {
    env: {
      R2_ENDPOINT_URL: 'http://minio:9000',
      R2_BUCKET_NAME: 'patron-test-bucket',
      R2_ACCESS_KEY_ID: 'test-access',
      R2_SECRET_ACCESS_KEY: 'test-secret',
    },
  };
  const console = {
    log: (...args) => logs.push(args.join(' ')),
    error: (...args) => logs.push(args.join(' ')),
  };
  const fetch = async (url, init) => {
    fetchCalls.push({ url: String(url), init });
    return { status: options.anonymousStatus ?? 403, body: { cancel: async () => {} } };
  };
  const require = id => {
    if (id === 'node:crypto') return crypto;
    if (id === '/app/node_modules/@aws-sdk/client-s3') return clientModule;
    throw new Error(`unexpected require ${id}`);
  };
  const completion = vm.runInNewContext(source, {
    require, process, console, fetch, AbortSignal, Buffer, URL,
  }, { filename: 'bucket.cjs' });
  await completion;
  return { calls, logs, fetchCalls, process };
}

test('bucket bootstrap refuses 409 BucketAlreadyExists and accepts only BucketAlreadyOwnedByYou', async () => {
  const notFound = () => Object.assign(new Error('NotFound'), {
    name: 'NotFound', $metadata: { httpStatusCode: 404 },
  });
  const refused = await runBucket({
    headError: notFound,
    createError: () => Object.assign(new Error('BucketAlreadyExists'), {
      name: 'BucketAlreadyExists', $metadata: { httpStatusCode: 409 },
    }),
  });
  assert.equal(refused.process.exitCode, 1);
  assert.match(refused.logs.join('\n'), /failed at bucket/);
  assert.equal(refused.calls.some(c => c.kind === 'PutObject'), false);
  assert.equal(refused.calls.some(c => c.kind === 'DeleteObject'), false);

  const otherConflict = await runBucket({
    headError: notFound,
    createError: () => Object.assign(new Error('Conflict'), {
      name: 'Conflict', $metadata: { httpStatusCode: 409 },
    }),
  });
  assert.equal(otherConflict.process.exitCode, 1);
  assert.equal(otherConflict.calls.some(c => c.kind === 'PutObject'), false);

  const owned = await runBucket({
    headError: notFound,
    createError: () => Object.assign(new Error('BucketAlreadyOwnedByYou'), {
      name: 'BucketAlreadyOwnedByYou', $metadata: { httpStatusCode: 409 },
    }),
  });
  assert.equal(owned.process.exitCode, undefined);
  assert.ok(owned.calls.some(c => c.kind === 'PutObject'));
  assert.ok(owned.calls.some(c => c.kind === 'DeleteObject'));
});

test('bucket bootstrap sends IfNoneMatch * and never deletes after failed PutObject', async () => {
  const result = await runBucket({
    putError: () => Object.assign(new Error('PreconditionFailed'), {
      name: 'PreconditionFailed', $metadata: { httpStatusCode: 412 },
    }),
  });
  const puts = result.calls.filter(c => c.kind === 'PutObject');
  assert.equal(puts.length, 1);
  assert.equal(puts[0].input.IfNoneMatch, '*');
  assert.equal(result.calls.some(c => c.kind === 'DeleteObject'), false);
  assert.equal(result.process.exitCode, 1);
  assert.match(result.logs.join('\n'), /failed at put/);
});

test('bucket bootstrap deletes the temporary object after successful verification', async () => {
  const result = await runBucket();
  assert.equal(result.process.exitCode, undefined);
  const put = result.calls.find(c => c.kind === 'PutObject');
  const del = result.calls.find(c => c.kind === 'DeleteObject');
  assert.ok(put && del);
  assert.match(put.input.Key, /^patron-bootstrap-/);
  assert.equal(del.input.Bucket, put.input.Bucket);
  assert.equal(del.input.Key, put.input.Key);
  assert.match(result.logs.join('\n'), /bucket bootstrap ok/);
});

test('bucket bootstrap rejects anonymous 200 response and still cleans up', async () => {
  const result = await runBucket({ anonymousStatus: 200 });
  assert.equal(result.process.exitCode, 1);
  assert.match(result.logs.join('\n'), /failed at anonymous/);
  assert.ok(result.calls.some(c => c.kind === 'DeleteObject'));
});

test('backend keeps its own healthcheck and the gateway does not exhaust the shared request limit', t => {
  const {services} = compose(t);
  const dockerfile = readFileSync('patron/backend/Dockerfile','utf8');
  assert.match(dockerfile,/HEALTHCHECK --interval=30s [^\n]+\n\s*CMD curl.*\/health/);
  assert.equal(services.backend.healthcheck,undefined);
  assert.equal(services['web-gw'].healthcheck.interval,'30s');
  assert.ok(services['web-gw'].healthcheck.test.some(arg => arg.endsWith('/backend/health')));
  assert.ok(!Object.keys(services.backend.environment).some(key => key.startsWith('RATE_LIMIT_')));
});

test('public database inputs remain readable by container users with private umask', t => {
  const temp = mkdtempSync(join(tmpdir(),'patron-permissions-'));
  t.after(() => rmSync(temp,{recursive:true,force:true}));
  const previous = process.umask(0o077);
  try {
    const file = join(temp,'db','webhooks.sql');
    const data = Buffer.from('public SQL');
    saveInput(file,data);
    assert.equal(statSync(file).mode & 0o777,0o644);
    assert.equal(statSync(temp).mode & 0o777,0o700);
    const secret = join(temp,'.env');
    ensureConfig(secret);
    assert.equal(statSync(secret).mode & 0o777,0o600);
    const original = statSync(file).ino;
    saveInput(file,data);
    assert.equal(statSync(file).ino,original);
    assert.deepEqual(readFileSync(file),data);
    assert.throws(() => saveInput(file,Buffer.from('changed')));
  } finally { process.umask(previous); }
});
