#!/usr/bin/env node
// Build a CI-local pair-file from build-output + local image inspection,
// and optionally rewrite rendered compose backend/frontend to local tags.
// The synthetic pair is never publishable: digests are local image IDs.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);
const sha = (v) => createHash('sha256').update(v).digest('hex');
const opts = {};
const args = process.argv.slice(2);
while (args.length) { const k = args.shift(); opts[k.replace(/^--/, '')] = args.shift(); }
const repo = path.resolve(opts.repo || '.');
const out = opts.out; if (!out) throw new Error('--out required');
const tag = (await fs.readFile(path.join(repo, 'build-output/tag'), 'utf8')).trim();
const lock = Object.fromEntries((await fs.readFile(path.join(repo, 'build-output/sources.lock'), 'utf8'))
  .trim().split('\n').map((l) => l.split(/\s+/)));
const overlaysRaw = JSON.parse(await fs.readFile(path.join(repo, 'build-output/overlays.json'), 'utf8'));
const bundle = JSON.parse(await fs.readFile(path.join(repo, 'build-output/postgres-release.json'), 'utf8'));
const postgresSha = sha(JSON.stringify(bundle));
const images = {};
for (const role of ['backend', 'frontend']) {
  const ref = `concept5400/patron:${role}-${tag}`;
  const { stdout } = await execute('docker', ['image', 'inspect', ref]);
  const image = JSON.parse(stdout)[0];
  const labels = image.Config?.Labels || {};
  if (image.Os !== 'linux' || image.Architecture !== 'amd64') throw new Error(role + ' platform mismatch');
  if (labels['io.patron.image.role'] !== role) throw new Error(role + ' role label mismatch');
  if (labels['org.opencontainers.image.version'] !== tag) throw new Error(role + ' version label mismatch');
  if (labels['org.opencontainers.image.revision'] !== lock.patron) throw new Error(role + ' revision label mismatch');
  if (role === 'backend' && labels['io.patron.postgres.sha256'] !== postgresSha) throw new Error('backend postgres label mismatch');
  images[role] = { repository: 'concept5400/patron', tag: `${role}-${tag}`, digest: image.Id };
}
const pair = {
  schemaVersion: 1, pairTag: tag, recipeRevision: lock.recipe, upstreamRevision: lock.patron,
  publishedAt: new Date().toISOString(), ciLocal: true, images,
  overlays: { mode: overlaysRaw.mode, overlays: (overlaysRaw.overlays || []).map((o) => ({ id: o.id, status: o.status, ...(o.reason ? { reason: o.reason } : {}) })) },
  postgres: { bundle, sha256: postgresSha,
    module: { path: 'overlay/docker/postgres.mjs', sha256: sha(await fs.readFile(path.join(repo, 'overlay/docker/postgres.mjs'))) } },
  updater: { path: 'overlay/docker/reconcile.mjs', sha256: sha(await fs.readFile(path.join(repo, 'overlay/docker/reconcile.mjs'))) },
};
await fs.writeFile(out, JSON.stringify(pair, null, 2) + '\n', { mode: 0o600 });
if (opts['rewrite-compose']) {
  const composePath = opts['rewrite-compose'];
  const project = JSON.parse(await fs.readFile(composePath, 'utf8'));
  if (Object.keys(project.services).length !== 16) throw new Error('expected 16 services');
  for (const role of ['backend', 'frontend']) {
    const expected = `concept5400/patron@${images[role].digest}`;
    if (project.services[role].image !== expected) throw new Error(role + ' rendered image mismatch');
    project.services[role].image = `concept5400/patron:${role}-${tag}`;
  }
  await fs.writeFile(composePath, JSON.stringify(project, null, 2) + '\n');
}
console.log(JSON.stringify({ pairTag: tag, overlaysMode: overlaysRaw.mode }));
