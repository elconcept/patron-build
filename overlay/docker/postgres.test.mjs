import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

const url = new URL('./postgres.mjs', import.meta.url);
const revision = 'a'.repeat(40);
const hash = data => createHash('sha256').update(data).digest('hex');
const first = '-- Initial migration\r\n-- UP\r\nCREATE TABLE example (id text);\r\n-- DOWN\r\nDROP TABLE example;\r\n';
const second = '-- UP\nALTER TABLE example ADD COLUMN content text;\n';
const files = [['003_second.sql', second], ['001_first.sql', first]];
const databaseId = '9876543210987654321:1';

async function implementation() {
  assert.ok(existsSync(url), 'The PostgreSQL release hook is required');
  return import(url.href);
}

async function fixture() {
  const api = await implementation();
  const bundle = api.makeMigrationBundle(revision, files);
  const manifest = { pairTag: 'sha-' + 'a'.repeat(20), upstreamRevision: revision,
    postgres: { bundle, sha256: hash(JSON.stringify(bundle)) } };
  return { api, bundle, manifest };
}

test('bundle retains the whole-file checksum and only the official UP, in available ID order', async () => {
  const { bundle } = await fixture();
  assert.deepEqual(bundle.migrations, [
    { id: '001', name: 'first', checksum: hash(first), up: '-- Initial migration\r\n\nCREATE TABLE example (id text);' },
    { id: '003', name: 'second', checksum: hash(second), up: 'ALTER TABLE example ADD COLUMN content text;' },
  ]);
});

test('native markerless files and SQL preceding the first UP marker remain eligible', async () => {
  const { api } = await fixture();
  const plain = 'CREATE TABLE plain (id text);\n';
  const prefixed = 'SET application_name = \'fixture\';\n-- UP\nCREATE TABLE marked (id text);\n-- DOWN\nDROP TABLE marked;';
  const bundle = api.makeMigrationBundle(revision, [['001_plain.sql', plain], ['003_prefixed.sql', prefixed]]);
  assert.deepEqual(bundle.migrations.map(item => item.up), [plain.trim(),
    'SET application_name = \'fixture\';\n\nCREATE TABLE marked (id text);']);
});

test('malformed markers, duplicate IDs and invalid or drifted release metadata fail closed', async () => {
  const { api, bundle, manifest } = await fixture();
  assert.throws(() => api.makeMigrationBundle(revision, [['001_x.sql', '-- DOWN\nDROP TABLE example;']]), /UP section/);
  assert.throws(() => api.makeMigrationBundle(revision, [...files, ['001_duplicate.sql', second]]), /Duplicate migration/);
  assert.throws(() => api.validateReleaseSchema({ ...manifest, upstreamRevision: 'b'.repeat(40) }), /revision/);
  assert.throws(() => api.validateReleaseSchema({ ...manifest, postgres: { ...manifest.postgres,
    bundle: { ...bundle, migrations: bundle.migrations.slice(1) } } }), /checksum/);
});

test('read-only plan carries historical checksums without sending migration SQL', async () => {
  const { api, manifest } = await fixture();
  let script;
  const plan = await api.inspectReleaseSchema({ manifest, execute: async sql => {
    script = sql;
    return JSON.stringify({ pending: ['003'], applied: 0, databaseId }) + '\n';
  } });
  const payload = JSON.parse(Buffer.from(script.match(/decode\('([A-Za-z0-9+/=]+)'/)[1], 'base64'));
  assert.deepEqual(plan, { pending: ['003'], applied: 0, databaseId });
  assert.deepEqual(payload.migrations.map(entry => entry.checksum), [hash(first), hash(second)]);
  assert.ok(payload.migrations.every(entry => !Object.hasOwn(entry, 'up')));
  assert.match(script, /pg_advisory_xact_lock/);
  assert.match(script, /LOCK TABLE public\.schema_migrations IN SHARE ROW EXCLUSIVE MODE/);
});

test('apply carries only planned UP SQL, requires an acknowledged commit, and reports static errors', async () => {
  const { api, manifest } = await fixture();
  let script;
  const result = await api.applyReleaseSchema({ manifest, pending: ['003'], databaseId, execute: async sql => {
    script = sql;
    return JSON.stringify({ pending: [], applied: 1, databaseId }) + '\n';
  } });
  assert.deepEqual(result, { pending: [], applied: 1, databaseId });
  const payload = JSON.parse(Buffer.from(script.match(/decode\('([A-Za-z0-9+/=]+)'/)[1], 'base64'));
  assert.deepEqual(payload.pending, ['003']);
  assert.equal(payload.databaseId, databaseId);
  assert.equal(payload.migrations[0].up, undefined);
  assert.equal(payload.migrations[1].up, 'ALTER TABLE example ADD COLUMN content text;');
  assert.doesNotMatch(script, /DROP TABLE example/);
  assert.match(script, /EXECUTE change->>'up'/);
  assert.match(script, /SET LOCAL search_path = public;/);
  assert.match(script, /INSERT INTO public\.schema_migrations/);
  assert.match(script, /COMMIT;\nSELECT result/);
  await assert.rejects(api.applyReleaseSchema({ manifest, pending: ['003'], databaseId, execute: async () => {
    throw new Error('fixture password would be unsafe to log');
  } }), error => !error.message.includes('fixture') && error.message.includes('transaction could not be verified'));
  await assert.rejects(api.applyReleaseSchema({ manifest, pending: ['003'], databaseId,
    execute: async () => JSON.stringify({ pending: [], applied: 0, databaseId }) }), /transaction could not be verified/);
  await assert.rejects(api.applyReleaseSchema({ manifest, pending: ['003'], databaseId,
    execute: async () => JSON.stringify({ pending: [], applied: 1, databaseId: '9:2' }) }), /transaction could not be verified/);
});

test('scoped Docker executor sends non-TTY stdin, consumes framed output and checks exit status', async () => {
  const { api } = await fixture();
  const id = 'a'.repeat(64), execId = 'b'.repeat(64);
  let config, stdin, exitCode = 0, project = 'patrom-stack';
  const frame = (type, text) => {
    const body = Buffer.from(text);
    const header = Buffer.alloc(8);
    header[0] = type;
    header.writeUInt32BE(body.length, 4);
    return Buffer.concat([header, body]);
  };
  const request = (options, respond) => {
    const req = new EventEmitter();
    req.setTimeout = () => {};
    req.end = body => {
      const { pathname, searchParams } = new URL(options.path, 'http://fixture');
      let result;
      if (pathname === '/containers/json') {
        assert.deepEqual(JSON.parse(searchParams.get('filters')).label,
          ['com.docker.compose.project=patrom-stack', 'com.docker.compose.service=db']);
        result = [{ Id: id }];
      } else if (pathname === `/containers/${id}/json`) {
        result = { Id: id, Config: { Labels: {
          'com.docker.compose.project': project, 'com.docker.compose.service': 'db',
        } }, State: { Status: 'running', Health: { Status: 'healthy' } } };
      } else if (pathname === `/containers/${id}/exec`) {
        config = JSON.parse(body);
        result = { Id: execId };
      } else if (pathname === `/exec/${execId}/json`) result = { Running: false, ExitCode: exitCode };
      else if (pathname === `/exec/${execId}/start`) {
        assert.equal(options.headers.Upgrade, 'tcp');
        assert.deepEqual(JSON.parse(body), { Detach: false, Tty: false });
        const output = Buffer.concat([frame(2, 'fixture private diagnostic'), frame(1, 'fixture stdout')]);
        const stream = new EventEmitter();
        stream.setTimeout = () => {};
        stream.end = script => {
          stdin = script;
          stream.emit('data', output.subarray(3));
          stream.emit('end');
          stream.emit('close');
        };
        req.emit('upgrade', { statusCode: 101 }, stream, output.subarray(0, 3));
        return;
      }
      const response = Readable.from([Buffer.from(JSON.stringify(result || {}))]);
      response.statusCode = result ? 200 : 404;
      respond(response);
    };
    return req;
  };

  const executor = await api.createDockerSchemaExecutor({ project: 'patrom-stack', request });
  assert.equal(await executor.execute('SELECT 1;\n'), 'fixture stdout');
  assert.equal(stdin, 'SELECT 1;\n');
  assert.equal(config.Tty, false);
  assert.equal(config.AttachStdin, true);
  assert.match(config.Cmd[2], /-P pager=off.*--file=-/);
  exitCode = 1;
  await assert.rejects(executor.execute('SELECT 1;\n'), /execution could not be verified/);
  project = 'other-project';
  await assert.rejects(api.createDockerSchemaExecutor({ project: 'patrom-stack', request }), /not healthy/);
});

test('durable intent precedes quiescence and lost commit acknowledgements yield forward-only recovery', async t => {
  const { api, manifest } = await fixture();
  const directory = mkdtempSync(path.join(os.tmpdir(), 'patron-schema-intent-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const stateFile = path.join(directory, 'schema.json');
  let attempts = 0, observedDatabase = databaseId;
  const execute = async sql => {
    attempts++;
    if (attempts === 2) throw new Error('fixture response lost');
    return JSON.stringify({ pending: attempts === 1 ? ['003'] : [], applied: 0, databaseId: observedDatabase });
  };
  const options = { manifest, execute, directory, project: 'patrom-stack' };
  const gate = await api.prepareReleaseSchema(options);
  assert.equal(gate.forwardOnly, false);
  await gate.migrate({ quiesce: async () => {
    const record = JSON.parse(readFileSync(stateFile, 'utf8'));
    assert.equal(record.phase, 'planned');
    assert.deepEqual(record.pending, [{ id: '003', checksum: hash(second) }]);
  } });
  assert.equal(gate.forwardOnly, true);
  assert.equal(JSON.parse(readFileSync(stateFile, 'utf8')).phase, 'committed');
  const replay = await api.prepareReleaseSchema(options);
  assert.equal(replay.forwardOnly, true);
  assert.deepEqual(replay.plan.pending, []);
  observedDatabase = '9:2';
  await assert.rejects(replay.accepted(), /schema changed before application acceptance/);
  assert.equal(existsSync(stateFile), true);
  observedDatabase = databaseId;
  await replay.accepted();
  assert.equal(existsSync(stateFile), false);
});

test('unverified migration outcomes keep durable intent and forbid old writers', async t => {
  const { api, manifest } = await fixture();
  const directory = mkdtempSync(path.join(os.tmpdir(), 'patron-schema-ambiguous-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const stateFile = path.join(directory, 'schema.json');
  let attempts = 0;
  const execute = async () => {
    if (++attempts > 1) throw new Error('fixture private diagnostic');
    return JSON.stringify({ pending: ['003'], applied: 0, databaseId });
  };
  const gate = await api.prepareReleaseSchema({ manifest, execute, directory, project: 'patrom-stack' });
  await assert.rejects(gate.migrate({ quiesce: async () => {} }), /PostgreSQL migration outcome is unknown/);
  assert.equal(gate.forwardOnly, true);
  assert.equal(JSON.parse(readFileSync(stateFile, 'utf8')).phase, 'planned');
});
