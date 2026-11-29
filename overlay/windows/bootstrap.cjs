'use strict';
// This module lives outside the application. app.asar contains only its loader.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { createRequire } = require('node:module');
const engine = require('./engine.cjs');
const runtime = require('./runtime.cjs');

let installed = false;
function install() {
  if (installed) return;
  installed = true;
  const config = engine.loadConfig(__dirname);
  const state = patch => { try { engine.updateState(config, patch); } catch {} };
  const noAsarBefore = process.noAsar;
  let ordinaryFsAsarIsDirectory = null;
  try { ordinaryFsAsarIsDirectory = fs.statSync(path.join(config.installRoot, 'resources/app.asar')).isDirectory(); } catch {}
  let startupRepair;
  try {
    const result = engine.withLock(config, () => engine.repair(config));
    startupRepair = result?.busy ? { outcome: 'busy' } : { outcome: 'completed', upstreamVersion: result.upstreamVersion,
      compatible: result.compatible, bootstrapInstalled: result.bootstrapInstalled };
  }
  catch { startupRepair = { outcome: 'failed' }; state({ phase: 'upstream-without-optional-overlay', compatible: false, detail: 'startup-repair-failed' }); }
  state({ startupRuntime: { processType: process.type || 'node', electronVersion: process.versions.electron || null,
    runAsNodeEnvironmentUnset: process.env.ELECTRON_RUN_AS_NODE === undefined,
    ordinaryFsAsarIsDirectory, noAsarUnchanged: process.noAsar === noAsarBefore, repair: startupRepair } });
  let privateEnv = {};
  try { privateEnv = engine.parsePrivateEnv(fs.readFileSync(path.join(config.home, 'overlay.env'), 'utf8')); }
  catch { state({ privateConfiguration: 'unavailable' }); }
  // Upstream destructures child_process.spawn after this bootstrap runs.
  const originalSpawn = cp.spawn;
  cp.spawn = runtime.backendSpawn(originalSpawn, config, privateEnv);
  if ((process.env.PATRON_AUTO_UPDATE || '').toLowerCase() === 'off') return;
  try {
    const { app, powerMonitor } = require('electron');
    if (!app.isPackaged) return;
    const upstreamRequire = createRequire(path.join(process.resourcesPath, 'app.asar/package.json'));
    const { autoUpdater } = upstreamRequire('electron-updater');
    const launchHelper = job => {
      const jobFile = path.join(config.home, `update-job-${process.pid}-${Date.now()}.json`);
      fs.accessSync(config.nodePath, fs.constants.R_OK);
      fs.accessSync(path.join(config.home, 'controller.cjs'), fs.constants.R_OK);
      engine.writeAtomic(jobFile, JSON.stringify(job));
      const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS;
      const child = originalSpawn(config.nodePath, [path.join(config.home, 'controller.cjs'), 'update', jobFile], { detached: true, stdio: 'ignore', windowsHide: true, env });
      return new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('spawn', () => { child.unref(); resolve(); });
      });
    };
    const hooked = runtime.hookInstaller(autoUpdater, config, launchHelper, reason => state({ updaterHook: 'upstream-fallback', detail: reason }));
    if (!hooked) { state({ updaterHook: 'unrecognized-upstream-interface' }); return; }
    app.whenReady().then(() => {
      const policy = runtime.installPolicy(autoUpdater, { idleSeconds: () => powerMonitor.getSystemIdleTime(), state });
      state({ updaterHook: 'active', privateConfiguration: 'backend-only', updatePolicy: policy });
    });
  } catch { state({ updaterHook: 'unavailable-upstream-kept' }); }
}
module.exports = { install };
