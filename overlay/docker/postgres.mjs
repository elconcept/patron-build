// Release-aware access to Patron's native PostgreSQL migration ledger.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { constants as fileFlags } from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const revisionPattern = /^[0-9a-f]{40}$/;
const checksumPattern = /^[0-9a-f]{64}$/;
const filenamePattern = /^(\d{3})_([a-z0-9_]+)\.sql$/;
const databaseIdPattern = /^\d{1,20}:\d{1,10}$/;
const maxBundleBytes = 512 * 1024;
export const postgresModulePath = 'overlay/docker/postgres.mjs';
export const postgresBundleLabel = 'io.patron.postgres.sha256';
const sha256 = value => createHash('sha256').update(value).digest('hex');

export function makeMigrationBundle(upstreamRevision, files) {
  if (!revisionPattern.test(upstreamRevision)) throw new Error('Invalid PostgreSQL source revision');
  const migrations = files.map(([file, content]) => {
    const name = filenamePattern.exec(file);
    if (!name) throw new Error('Invalid PostgreSQL migration filename');
    const bytes = Buffer.from(content);
    const source = bytes.toString('utf8');
    if (!Buffer.from(source, 'utf8').equals(bytes) || source.includes('\0')) {
      throw new Error('Invalid PostgreSQL migration UP section: ' + file);
    }
    // Match upstream extractUpDown: first DOWN ends the forward section, first
    // UP is stripped if present, and earlier SQL and comments are retained.
    const down = source.match(/^--\s*DOWN\s*$/im);
    const up = source.slice(0, down?.index).replace(/^--\s*UP\s*$/im, '').trim();
    if (!up) throw new Error('Empty PostgreSQL migration UP section: ' + file);
    return { id: name[1], name: name[2], checksum: sha256(bytes), up };
  }).sort((a, b) => a.id.localeCompare(b.id));
  if (new Set(migrations.map(item => item.id)).size !== migrations.length) throw new Error('Duplicate migration ID');
  const bundle = { schemaVersion: 1, upstreamRevision, migrations };
  return checkBundle(bundle, upstreamRevision);
}

// Never read the overlay-edited checkout. Whole-file checksums are the native
// ledger's UTF-8 SHA256, including the original comments and DOWN section.
export function bundleFromGit(directory, revision) {
  if (!revisionPattern.test(revision)) throw new Error('Invalid PostgreSQL source revision');
  const git = args => execFileSync('git', ['-C', directory, ...args], {
    maxBuffer: maxBundleBytes, stdio: ['ignore', 'pipe', 'ignore'],
  });
  const tree = git(['ls-tree', '-z', revision, 'backend/migrations/']).toString('utf8');
  const migrations = tree.split('\0').filter(line => line.endsWith('.sql')).map(line => {
    const file = /^(?:100644|100755) blob ([0-9a-f]{40})\tbackend\/migrations\/([^/]+)$/.exec(line);
    if (!file) throw new Error('Unexpected PostgreSQL source migration tree entry');
    return [file[2], git(['cat-file', 'blob', file[1]])];
  });
  return makeMigrationBundle(revision, migrations);
}

function checkBundle(bundle, upstreamRevision) {
  if (bundle?.schemaVersion !== 1 || !revisionPattern.test(upstreamRevision) || bundle.upstreamRevision !== upstreamRevision) {
    throw new Error('PostgreSQL migration bundle revision mismatch');
  }
  if (!Array.isArray(bundle.migrations) || !bundle.migrations.length ||
      Buffer.byteLength(JSON.stringify(bundle)) > maxBundleBytes) throw new Error('Invalid PostgreSQL migration bundle size');
  let previous = '';
  for (const entry of bundle.migrations) {
    if (!/^\d{3}$/.test(entry?.id || '') || entry.id <= previous || !/^[a-z0-9_]+$/.test(entry.name || '') ||
        !checksumPattern.test(entry.checksum || '') || typeof entry.up !== 'string' || !entry.up.trim() ||
        entry.up.includes('\0') || /^--[ \t]*DOWN[ \t]*\r?$/im.test(entry.up)) throw new Error('Invalid PostgreSQL migration bundle entry');
    previous = entry.id;
  }
  return bundle;
}

export function validateReleaseSchema(manifest) {
  const { bundle, sha256: expected } = manifest?.postgres || {};
  checkBundle(bundle, manifest?.upstreamRevision);
  if (!checksumPattern.test(expected || '') || sha256(JSON.stringify(bundle)) !== expected) {
    throw new Error('PostgreSQL migration bundle checksum mismatch');
  }
  return bundle;
}

export function checkSchemaPlan(bundle, pending) {
  const ids = bundle.migrations.map(item => item.id);
  if (!Array.isArray(pending) || pending.length > ids.length ||
      pending.some((id, index) => id !== ids[ids.length - pending.length + index])) {
    throw new Error('PostgreSQL migration plan is outside the release order');
  }
  return pending;
}

export function schemaScript(bundle, planned, databaseId) {
  const pending = planned === undefined ? null : checkSchemaPlan(bundle, planned);
  const migrations = bundle.migrations.map(({ id, name, checksum, up }) =>
    ({ id, name, checksum, ...(pending?.includes(id) ? { up } : {}) }));
  const payload = Buffer.from(JSON.stringify({ pending, migrations, databaseId })).toString('base64');
  return `BEGIN;
SET LOCAL search_path = public;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '300s';
SET LOCAL idle_in_transaction_session_timeout = '30s';
DO $patron_lock$ BEGIN PERFORM pg_advisory_xact_lock(1870098101, 1907749135); END $patron_lock$;
LOCK TABLE public.schema_migrations IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE patron_schema_result (result text);
DO $patron_schema$
DECLARE
  release jsonb := convert_from(decode('${payload}', 'base64'), 'UTF8')::jsonb;
  database_identity text := (SELECT system_identifier::text FROM pg_control_system()) || ':' ||
    (SELECT oid::text FROM pg_database WHERE datname = current_database());
  pending_ids text[];
  target_ids text[];
  change jsonb;
  applied_count integer := 0;
BEGIN
  IF release ? 'databaseId' AND database_identity IS DISTINCT FROM release->>'databaseId' THEN
    RAISE EXCEPTION 'patron_schema_database_changed';
  END IF;
  IF EXISTS (
    SELECT FROM public.schema_migrations AS installed
    LEFT JOIN jsonb_array_elements(release->'migrations') AS expected ON expected->>'id' = installed.id::text
    WHERE expected IS NULL OR installed.name::text IS DISTINCT FROM expected->>'name'
      OR installed.checksum::text IS DISTINCT FROM expected->>'checksum'
  ) THEN RAISE EXCEPTION 'patron_schema_history_conflict'; END IF;

  SELECT coalesce(array_agg(expected->>'id' ORDER BY expected->>'id'), ARRAY[]::text[])
  INTO pending_ids
  FROM jsonb_array_elements(release->'migrations') AS expected
  WHERE NOT EXISTS (SELECT FROM public.schema_migrations WHERE id::text = expected->>'id');
  IF cardinality(pending_ids) > 0 AND EXISTS (
    SELECT FROM public.schema_migrations WHERE id::text > pending_ids[1]
  ) THEN RAISE EXCEPTION 'patron_schema_history_gap'; END IF;

  IF jsonb_typeof(release->'pending') = 'array' THEN
    SELECT ARRAY(SELECT jsonb_array_elements_text(release->'pending')) INTO target_ids;
    IF pending_ids IS DISTINCT FROM target_ids THEN RAISE EXCEPTION 'patron_schema_plan_changed'; END IF;
    FOR change IN SELECT value FROM jsonb_array_elements(release->'migrations')
      WHERE value->>'id' = ANY(target_ids) ORDER BY value->>'id'
    LOOP
      EXECUTE change->>'up';
      INSERT INTO public.schema_migrations (id, name, checksum)
        VALUES (change->>'id', change->>'name', change->>'checksum');
      applied_count := applied_count + 1;
    END LOOP;
    IF (SELECT count(*) FROM public.schema_migrations) <> jsonb_array_length(release->'migrations') OR EXISTS (
      SELECT expected->>'id', expected->>'name', expected->>'checksum' FROM jsonb_array_elements(release->'migrations') AS expected
      EXCEPT SELECT id::text, name::text, checksum::text FROM public.schema_migrations
    ) THEN RAISE EXCEPTION 'patron_schema_result_conflict'; END IF;
    pending_ids := ARRAY[]::text[];
  END IF;
  INSERT INTO pg_temp.patron_schema_result VALUES (json_build_object(
    'pending', pending_ids, 'applied', applied_count, 'databaseId', database_identity)::text);
END
$patron_schema$;
COMMIT;
SELECT result FROM pg_temp.patron_schema_result;
`;
}

async function executeSchema({ bundle, pending, databaseId, execute }) {
  const script = schemaScript(bundle, pending, databaseId);
  try {
    const output = await execute(script);
    const result = JSON.parse(output.trim());
    checkSchemaPlan(bundle, result.pending);
    if (typeof result.databaseId !== 'string' || !databaseIdPattern.test(result.databaseId) ||
        (databaseId && result.databaseId !== databaseId) || result.applied !== (pending?.length || 0) ||
        (pending && result.pending.length)) throw new Error();
    return { pending: result.pending, applied: result.applied, databaseId: result.databaseId };
  } catch {
    // Database/transport output can include schema values or connection details.
    throw new Error('PostgreSQL migration transaction could not be verified');
  }
}

export async function inspectReleaseSchema({ manifest, execute }) {
  return executeSchema({ bundle: validateReleaseSchema(manifest), execute });
}

export async function applyReleaseSchema({ manifest, pending, databaseId, execute }) {
  const bundle = validateReleaseSchema(manifest);
  if (typeof databaseId !== 'string' || !databaseIdPattern.test(databaseId)) throw new Error('Invalid planned PostgreSQL database identity');
  return executeSchema({ bundle, pending: checkSchemaPlan(bundle, pending), databaseId, execute });
}

async function readIntent(file) {
  let handle;
  try { handle = await fs.open(file, fileFlags.O_RDONLY | fileFlags.O_NOFOLLOW | fileFlags.O_NONBLOCK); }
  catch (error) { if (error.code === 'ENOENT') return undefined; throw new Error('PostgreSQL intent cannot be read'); }
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > maxBundleBytes) throw new Error();
    return JSON.parse(await handle.readFile('utf8'));
  } catch { throw new Error('Invalid PostgreSQL intent'); }
  finally { await handle.close(); }
}

async function syncDirectory(directory) {
  const handle = await fs.open(directory, 'r');
  try { await handle.sync(); } finally { await handle.close(); }
}

async function writeIntent(directory, file, record) {
  const temporary = file + '.' + randomUUID();
  try {
    const handle = await fs.open(temporary, 'wx', 0o600);
    try {
      await handle.writeFile(JSON.stringify(record) + '\n');
      await handle.sync();
    } finally { await handle.close(); }
    await fs.rename(temporary, file);
    await syncDirectory(directory);
  } catch {
    await fs.rm(temporary, { force: true }).catch(() => {});
    throw new Error('PostgreSQL intent could not be persisted');
  }
}

function classifyIntent(record, manifest, plan, project) {
  if (record?.schemaVersion !== 1 || record.project !== project || record.databaseId !== plan.databaseId ||
      !/^sha-[0-9a-f]{20}$/.test(record.pairTag || '') || !revisionPattern.test(record.upstreamRevision || '') ||
      !checksumPattern.test(record.bundleSha256 || '') || !['planned', 'committed'].includes(record.phase) ||
      typeof record.previouslyCommitted !== 'boolean' || !Array.isArray(record.pending) || !record.pending.length) {
    throw new Error('PostgreSQL recovery intent is invalid or targets a different database');
  }
  if (record.pairTag === manifest.pairTag && (record.upstreamRevision !== manifest.upstreamRevision ||
      record.bundleSha256 !== manifest.postgres.sha256)) throw new Error('PostgreSQL recovery release checksum changed');
  const catalog = new Map(manifest.postgres.bundle.migrations.map(entry => [entry.id, entry.checksum]));
  let last = '';
  for (const entry of record.pending) {
    if (!/^\d{3}$/.test(entry?.id || '') || entry.id <= last || !checksumPattern.test(entry.checksum || '') ||
        catalog.get(entry.id) !== entry.checksum) throw new Error('Current PostgreSQL release is incompatible with recovery intent');
    last = entry.id;
  }
  const pending = new Set(plan.pending);
  const remaining = record.pending.filter(entry => pending.has(entry.id)).length;
  if (!remaining) return 'committed';
  if (remaining !== record.pending.length || record.phase === 'committed') throw new Error('PostgreSQL recovery intent has an inconsistent ledger');
  return 'unapplied';
}

// The project lifecycle flock protects this small journal across the updater
// and Compose. The PostgreSQL transaction is independently authoritative.
export async function prepareReleaseSchema({ manifest, execute, directory, project }) {
  const bundle = validateReleaseSchema(manifest);
  if (!/^sha-[0-9a-f]{20}$/.test(manifest.pairTag || '') || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(project || '') ||
      typeof directory !== 'string' || !path.isAbsolute(directory)) throw new Error('Invalid PostgreSQL deployment scope');
  const file = path.join(directory, 'schema.json');
  const initial = await readIntent(file);
  const plan = await inspectReleaseSchema({ manifest, execute });
  const initialStatus = initial ? classifyIntent(initial, manifest, plan, project) : 'none';
  let forwardOnly = initialStatus === 'committed' || initial?.previouslyCommitted === true;
  let intentExists = Boolean(initial);
  return {
    plan,
    get forwardOnly() { return forwardOnly; },
    async migrate({ quiesce }) {
      if (!plan.pending.length) return { ...plan, recovered: initialStatus === 'committed' };
      const pending = new Set(plan.pending);
      const record = { schemaVersion: 1, project, pairTag: manifest.pairTag, upstreamRevision: manifest.upstreamRevision,
        bundleSha256: manifest.postgres.sha256, databaseId: plan.databaseId, phase: 'planned', previouslyCommitted: forwardOnly,
        pending: bundle.migrations.filter(entry => pending.has(entry.id)).map(({ id, checksum }) => ({ id, checksum })) };
      await writeIntent(directory, file, record);
      intentExists = true;
      await quiesce();
      let applied, recovered = false;
      try {
        applied = await applyReleaseSchema({ manifest, pending: plan.pending, databaseId: plan.databaseId, execute });
      } catch {
        let observed, status;
        try {
          observed = await inspectReleaseSchema({ manifest, execute });
          status = classifyIntent(record, manifest, observed, project);
        } catch {
          forwardOnly = true;
          throw new Error('PostgreSQL migration outcome is unknown; keep prior writers stopped');
        }
        if (status !== 'committed') throw new Error('PostgreSQL migration did not commit');
        applied = { ...observed, applied: plan.pending.length };
        recovered = true;
      }
      forwardOnly = true;
      await writeIntent(directory, file, { ...record, phase: 'committed' });
      return { ...applied, recovered };
    },
    async accepted() {
      const finalPlan = await inspectReleaseSchema({ manifest, execute });
      if (finalPlan.databaseId !== plan.databaseId || finalPlan.pending.length) {
        throw new Error('PostgreSQL schema changed before application acceptance');
      }
      if (!intentExists) return;
      await fs.rm(file, { force: true });
      await syncDirectory(directory);
      intentExists = false;
    },
  };
}

const psqlCommand = ['sh', '-ec',
  'export PGHOST=127.0.0.1 PGUSER=postgres PGCONNECT_TIMEOUT=5 PGSSLMODE=disable LC_ALL=C; ' +
  'export PGPASSWORD="${POSTGRES_PASSWORD:?}"; ' +
  'exec psql -X -w -qAt -P pager=off -v ON_ERROR_STOP=1 --dbname="${POSTGRES_DB:?}" --file=-'];
const idPattern = /^[0-9a-f]{64}$/;
const maxOutput = 64 * 1024;

function dockerJson(request, socketPath, method, route, body) {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('PostgreSQL Docker operation failed'));
    const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    const req = request({ socketPath, method, path: route, agent: false, headers: raw ? {
      'Content-Type': 'application/json', 'Content-Length': raw.length,
    } : undefined }, res => {
      if (res.statusCode < 200 || res.statusCode >= 300) { res.resume(); fail(); return; }
      const chunks = [];
      let size = 0;
      res.on('data', chunk => {
        size += chunk.length;
        if (size > maxOutput) { res.destroy(); fail(); }
        else chunks.push(chunk);
      });
      res.once('error', fail);
      res.once('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks))); } catch { fail(); }
      });
    });
    req.setTimeout(10000, () => { req.destroy(); fail(); });
    req.once('error', fail);
    req.end(raw);
  });
}

function streamPsql(request, socketPath, execId, script) {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('PostgreSQL execution stream failed'));
    const raw = JSON.stringify({ Detach: false, Tty: false });
    const req = request({ socketPath, method: 'POST', path: `/exec/${execId}/start`, agent: false,
      headers: { Connection: 'Upgrade', Upgrade: 'tcp', 'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(raw) } });
    req.once('response', res => { res.resume(); fail(); });
    req.once('error', fail);
    req.setTimeout(10000, () => { req.destroy(); fail(); });
    req.once('upgrade', (res, socket, head) => {
      if (res.statusCode !== 101) { socket.destroy(); fail(); return; }
      const chunks = [];
      let queued = Buffer.alloc(0), outputLength = 0;
      const consume = chunk => {
        queued = Buffer.concat([queued, chunk]);
        while (queued.length >= 8) {
          const type = queued[0], size = queued.readUInt32BE(4);
          if (![1, 2].includes(type) || queued[1] || queued[2] || queued[3] || size > maxBundleBytes * 2) {
            socket.destroy(); fail(); return;
          }
          if (queued.length < 8 + size) return;
          if (type === 1) {
            outputLength += size;
            if (outputLength > maxOutput) { socket.destroy(); fail(); return; }
            chunks.push(queued.subarray(8, 8 + size));
          }
          // Docker stream 2 is stderr. It never enters results or diagnostics.
          queued = queued.subarray(8 + size);
        }
      };
      const deadline = setTimeout(() => { socket.destroy(); fail(); }, 315000);
      socket.setTimeout(0);
      socket.on('data', consume);
      socket.once('error', fail);
      socket.once('close', () => { clearTimeout(deadline); fail(); });
      socket.once('end', () => {
        clearTimeout(deadline);
        if (queued.length) fail();
        else resolve(Buffer.concat(chunks).toString('utf8'));
      });
      if (head.length) consume(head);
      // Half-close sends EOF to psql while preserving the output direction.
      socket.end(script);
    });
    req.end(raw);
  });
}

export async function createDockerSchemaExecutor({ project, docker, socketPath = '/var/run/docker.sock', request = http.request }) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(project || '')) throw new Error('Invalid PostgreSQL Compose scope');
  const call = docker ? (method, route, body) => docker.request(method, route, { body })
    : (method, route, body) => dockerJson(request, socketPath, method, route, body);
  const projectLabel = 'com.docker.compose.project';
  const serviceLabel = 'com.docker.compose.service';
  const filters = encodeURIComponent(JSON.stringify({ status: ['running'], label: [`${projectLabel}=${project}`, `${serviceLabel}=db`] }));
  const matches = await call('GET', `/containers/json?filters=${filters}`);
  if (!Array.isArray(matches) || matches.length !== 1 || !idPattern.test(matches[0]?.Id)) {
    throw new Error('A unique running scoped PostgreSQL container is required');
  }
  const containerId = matches[0].Id;
  const details = await call('GET', `/containers/${containerId}/json`);
  if (details?.Id !== containerId || details.Config?.Labels?.[projectLabel] !== project ||
      details.Config.Labels[serviceLabel] !== 'db' || details.State?.Status !== 'running' ||
      details.State.Health?.Status !== 'healthy') throw new Error('Scoped PostgreSQL container is not healthy');
  return { containerId, execute: async script => {
    const created = await call('POST', `/containers/${containerId}/exec`, {
      AttachStdin: true, AttachStdout: true, AttachStderr: true, Tty: false, Cmd: psqlCommand,
    });
    if (!idPattern.test(created?.Id)) throw new Error('PostgreSQL Docker execution could not be created');
    const output = await streamPsql(request, socketPath, created.Id, script);
    for (let attempt = 0; attempt < 5; attempt++) {
      const result = await call('GET', `/exec/${created.Id}/json`);
      if (result?.Running === false) {
        if (result.ExitCode === 0) return output;
        break;
      }
      await delay(100);
    }
    throw new Error('PostgreSQL Docker execution could not be verified');
  } };
}

if (import.meta.url.startsWith('file:') && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, directory, revision, output] = process.argv.slice(2);
  if (mode !== 'bundle' || !directory || !revision || !output) throw new Error('Usage: postgres.mjs bundle DIRECTORY UPSTREAM_REVISION OUTPUT');
  await fs.writeFile(output, JSON.stringify(bundleFromGit(directory, revision)));
}
