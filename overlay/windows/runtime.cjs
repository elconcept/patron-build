'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const samePath = (a, b) => typeof a === 'string' && typeof b === 'string' && path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
function backendSpawn(original, config, privateEnv) {
  const entry = path.join(config.installRoot, 'resources/backend/dist/index.js');
  const executable = path.join(config.installRoot, 'PATRON.exe');
  return function (command, args, options) {
    if (samePath(command, executable) && Array.isArray(args) && samePath(args[0], entry)) {
      options = { ...options, env: { ...(options?.env || process.env), ...privateEnv } };
    }
    return original.call(this, command, args, options);
  };
}

function silentArgs(args) {
  const clean = args.filter(arg => arg !== '--force-run' && arg.toUpperCase() !== '/S');
  // NSIS requires /D to remain the last argument.
  const directories = clean.filter(arg => arg.startsWith('/D='));
  return [...clean.filter(arg => !arg.startsWith('/D=')), '/S', ...directories];
}

function hookInstaller(updater, config, launchHelper, unavailable = () => {}) {
  if (typeof updater.spawnLog !== 'function') return false;
  const original = updater.spawnLog;
  updater.spawnLog = function (command, args, ...other) {
    const installer = this.installerPath;
    const elevated = samePath(command, path.join(config.installRoot, 'resources/elevate.exe')) && samePath(args?.[0], installer);
    if (!installer || (!samePath(command, installer) && !elevated)) return original.call(this, command, args, ...other);
    const helper = this.downloadedUpdateHelper;
    if (!helper?.downloadedFileInfo?.sha512 || !Array.isArray(args) || args.some(arg => typeof arg !== 'string')) {
      unavailable('unrecognized-updater-metadata'); return original.call(this, command, args, ...other);
    }
    const installerArgs = elevated ? args.slice(1) : args;
    const job = {
      installer, args: silentArgs(installerArgs), sha512: helper.downloadedFileInfo.sha512,
      targetVersion: helper.versionInfo?.version, oldPid: process.pid,
      elevated, relaunch: installerArgs.includes('--force-run'),
      package: helper.packageFile ? { path: helper.packageFile, sha512: helper.fileInfo?.packageInfo?.sha512 } : undefined,
    };
    if (job.package && !job.package.sha512) {
      unavailable('unrecognized-web-package-metadata'); return original.call(this, command, args, ...other);
    }
    try {
      return Promise.resolve(launchHelper(job)).catch(() => {
        unavailable('external-helper-unavailable'); return original.call(this, command, args, ...other);
      });
    } catch {
      unavailable('external-helper-unavailable'); return original.call(this, command, args, ...other);
    }
  };
  return true;
}

function installPolicy(updater, services) {
  const now = services.now || Date.now, interval = services.setInterval || setInterval;
  const state = services.state || (() => {}), idle = services.idleSeconds || (() => 0);
  const originalEmit = updater.emit;
  let pending = null;
  const checks = interval(async () => {
    try { await updater.checkForUpdates(); }
    catch { state({ updateCheck: 'failed', lastCheckAt: new Date(now()).toISOString() }); }
  }, 6 * 60 * 60 * 1000);
  checks.unref?.();
  updater.emit = function (event, ...args) {
    if (event === 'checking-for-update') state({ updateCheck: 'checking', lastCheckAt: new Date(now()).toISOString() });
    if (event === 'update-not-available') state({ updateCheck: 'current', availableVersion: args[0]?.version });
    if (event === 'update-available') state({ updateCheck: 'downloading', availableVersion: args[0]?.version });
    if (event !== 'update-downloaded') return originalEmit.call(this, event, ...args);
    if (pending?.version === args[0]?.version) return true;
    pending = { version: args[0]?.version, at: now(), installing: false };
    state({ phase: 'downloaded-waiting-for-idle', availableVersion: pending.version });
    const poll = interval(() => {
      if (!pending || pending.installing) return;
      const elapsed = now() - pending.at;
      if (elapsed < 60_000 || (idle() < 60 && elapsed < 15 * 60_000)) return;
      pending.installing = true;
      state({ phase: 'applying-downloaded-update', availableVersion: pending.version, installTrigger: idle() >= 60 ? 'system-idle' : 'maximum-grace-period' });
      try { updater.quitAndInstall(true, true); }
      catch { pending.installing = false; state({ phase: 'update-install-request-failed' }); }
    }, 15_000);
    poll.unref?.();
    return true;
  };
  return { pollingMilliseconds: 6 * 60 * 60 * 1000, minimumGraceSeconds: 60, maximumGraceSeconds: 900 };
}

async function verifyFile(file, expected) {
  if (!path.isAbsolute(file) || typeof expected !== 'string') throw Error('Missing verified installer metadata');
  const hash = crypto.createHash('sha512');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  const actual = hash.digest(), digest = /^[a-f0-9]{128}$/i.test(expected) ? Buffer.from(expected, 'hex') : Buffer.from(expected, 'base64');
  if (digest.length !== actual.length || !crypto.timingSafeEqual(digest, actual)) throw Error('Installer checksum mismatch');
}

async function verifyInstaller(job) {
  await verifyFile(job.installer, job.sha512);
  if (job.package) await verifyFile(job.package.path, job.package.sha512);
}

async function executeUpdate(job, services) {
  await services.verify(job);
  await services.waitForExit(job.oldPid);
  services.state({ phase: 'running-official-installer', availableVersion: job.targetVersion });
  const code = await services.runInstaller(job);
  if (code !== 0 && code !== 3010) throw Error('Installer exit ' + code);
  services.state({ phase: 'official-installer-completed', installerExitCode: code, availableVersion: job.targetVersion });
  await services.waitStable();
  try { await services.repair(); }
  catch {
    // The official installer succeeded. An optional overlay failure must not
    // strand its newly installed upstream application without a relaunch.
    try { services.state({ phase: 'upstream-without-optional-overlay', compatible: false, bootstrapInstalled: false, detail: 'post-install-overlay-failed' }); } catch {}
  }
  try { await services.shortcuts(); }
  catch { try { services.state({ shortcuts: 'refresh-failed' }); } catch {} }
  if (job.relaunch) await services.launch();
  try { services.state({ lastInstallAt: new Date().toISOString(), relaunchedAfterInstall: Boolean(job.relaunch) }); } catch {}
  return { installerExitCode: code, relaunched: Boolean(job.relaunch) };
}

module.exports = { samePath, backendSpawn, silentArgs, hookInstaller, installPolicy, verifyInstaller, executeUpdate };
