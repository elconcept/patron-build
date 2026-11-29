#!/usr/bin/env node
// Only candidate directories are edited. Optional failures never leak partial patches.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const excluded = new Set(['.git', 'node_modules', '.next', 'mcp-bundled']);
const keep = file => !file.split(path.sep).some(part => excluded.has(part));

async function snapshot(root, relative = '', found = new Map()) {
  for (const item of await fs.readdir(path.join(root, relative), { withFileTypes: true })) {
    const name = path.join(relative, item.name);
    if (!keep(name)) continue;
    const absolute = path.join(root, name);
    if (item.isDirectory()) await snapshot(root, name, found);
    else if (item.isSymbolicLink()) found.set(name, { kind: 'link', value: await fs.readlink(absolute) });
    else if (item.isFile()) {
      const stat = await fs.stat(absolute);
      found.set(name, { kind: 'file', mode: stat.mode & 0o777,
        value: crypto.createHash('sha256').update(await fs.readFile(absolute)).digest('hex') });
    }
  }
  return found;
}

function equal(a, b) {
  return a?.kind === b?.kind && a?.value === b?.value && a?.mode === b?.mode;
}

async function candidate(root, parent) {
  const directory = await fs.mkdtemp(path.join(parent, 'candidate-'));
  await fs.cp(root, directory, { recursive: true, dereference: false,
    filter: source => keep(path.relative(root, source)) });
  return directory;
}

function execute(commands = [], root) {
  for (const command of commands) {
    const args = (command.args || []).map(arg => String(arg).replaceAll('{root}', root));
    const result = spawnSync(command.command, args, {
      cwd: root, encoding: 'utf8', timeout: command.timeoutMs || 120000,
      maxBuffer: 1024 * 1024, env: process.env,
    });
    if (result.status !== 0) return {
      ok: false, exitCode: result.status,
      error: result.error?.code === 'ETIMEDOUT' ? 'command_timeout' : 'command_failed',
    };
  }
  return { ok: true };
}

async function commitChanges(root, proposed, before, after) {
  const changed = [];
  for (const name of before.keys()) {
    if (!after.has(name)) {
      await fs.rm(path.join(root, name), { force: true });
      changed.push(name);
    }
  }
  for (const [name, value] of after) {
    if (equal(before.get(name), value)) continue;
    const target = path.join(root, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.rm(target, { force: true });
    if (value.kind === 'link') await fs.symlink(value.value, target);
    else {
      await fs.copyFile(path.join(proposed, name), target);
      await fs.chmod(target, value.mode);
    }
    changed.push(name);
  }
  return changed.sort();
}

export async function applyOverlays({ root, recipes, reportPath }) {
  root = path.resolve(root);
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'patron-overlay-'));
  const report = { schemaVersion: 1, mode: 'complete', overlays: [] };
  try {
    for (const recipe of recipes) {
      if (!/^[a-z][a-z0-9-]*$/.test(recipe.id)) throw new Error('Invalid overlay identifier');
      const before = await snapshot(root);
      const proposed = await candidate(root, temporary);
      const applied = execute(recipe.commands, proposed);
      let status, reason, changed = [], exitCode;
      if (!applied.ok) {
        // Verify the untouched current source, never a partially modified candidate.
        const native = await candidate(root, temporary);
        const satisfied = recipe.verify?.length && execute(recipe.verify, native).ok;
        await fs.rm(native, { recursive: true, force: true });
        status = satisfied ? 'already-satisfied' : 'skipped';
        if (!satisfied) { reason = 'application_failed'; exitCode = applied.exitCode; }
      } else {
        const verified = execute(recipe.verify, proposed);
        if (!verified.ok) {
          status = 'skipped'; reason = 'verification_failed'; exitCode = verified.exitCode;
        } else {
          const after = await snapshot(proposed);
          changed = await commitChanges(root, proposed, before, after);
          status = changed.length ? 'applied' : 'already-satisfied';
        }
      }
      await fs.rm(proposed, { recursive: true, force: true });
      report.overlays.push({ id: recipe.id, status, changedFiles: changed,
        ...(reason ? { reason, exitCode } : {}) });
      if (status === 'skipped') report.mode = 'partial';
    }
    if (reportPath) {
      await fs.mkdir(path.dirname(path.resolve(reportPath)), { recursive: true });
      await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
    }
    return report;
  } finally {
    await fs.rm(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [root, reportPath, phase = 'source'] = process.argv.slice(2);
  if (!root || !reportPath) throw new Error('Usage: apply-overlays.mjs UPSTREAM_DIR REPORT [source|runtime]');
  const { sourceOverlays, runtimeOverlays } = await import('./overlays.mjs');
  const recipes = phase === 'runtime' ? runtimeOverlays : sourceOverlays;
  const report = await applyOverlays({ root, reportPath, recipes });
  for (const result of report.overlays) {
    console.log('Overlay ' + result.id + ': ' + result.status + (result.reason ? ' (' + result.reason + ')' : ''));
  }
  console.log('Overlay compatibility: ' + report.mode);
}

