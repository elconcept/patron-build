'use strict';
// Run from a complete staged recipe package under the existing desktop user.
// The resource lease excludes the existing controller/updater while replacing
// its external runtime. Private configuration and profile files are not copied.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const engine = require('./engine.cjs');
const controller = require('./controller.cjs');
const literal = value => "'" + value.replace(/'/g, "''") + "'";
const regexp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const runtimeFiles = ['catalog.cjs', 'lock.cjs', 'runtime.cjs', 'bootstrap.cjs', 'controller.cjs', 'ui.cjs', 'engine.cjs', 'migrate-config.cjs', 'recipes.json'];

function runtimePlan(home) {
  const resolvedHome = fs.realpathSync(home), resolvedSource = fs.realpathSync(__dirname);
  if ((process.platform === 'win32' ? resolvedHome.toLowerCase() === resolvedSource.toLowerCase() : resolvedHome === resolvedSource)) throw Error('Run the upgrade from a separate staged package');
  fs.accessSync(home, fs.constants.W_OK);
  const plan = new Map(runtimeFiles.map(file => [path.join(home, file), fs.readFileSync(path.join(__dirname, file))]));
  const relay = path.join(__dirname, '../ocr/relay.cjs');
  if (fs.existsSync(relay)) plan.set(path.join(home, 'ocr/relay.cjs'), fs.readFileSync(relay));
  return plan;
}
function resourcePlan(resources, recipes) {
  return new Map([...engine.planBackend(resources, recipes), ...engine.planUi(resources, recipes.titleHints)]);
}
function readOptional(file) {
  try { return fs.readFileSync(file); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
function snapshotPlan(plan) {
  const snapshots = [...plan].map(([file, after]) => ({ file, before: readOptional(file), after: Buffer.from(after) }));
  const same = (left, right) => left === null ? right === null : right !== null && left.equals(right);
  return () => {
    const restore = [];
    // Validate the entire bounded set first. An unrelated installer/operator
    // edit must never authorize restoring older bytes over their new work.
    for (const item of snapshots) {
      const current = readOptional(item.file);
      if (same(current, item.before)) continue;
      if (!same(current, item.after)) throw Error('Public-file restoration conflict');
      restore.push(item);
    }
    for (const { file, before } of restore.reverse()) {
      if (before === null) fs.unlinkSync(file);
      else engine.writeAtomic(file, before);
    }
  };
}
async function verifyApplicationLaunch(pid, executable, observe, { pause = () => new Promise(resolve => setTimeout(resolve, 250)), attempts = 20 } = {}) {
  if (!Number.isSafeInteger(pid) || pid <= 0) throw Error('Patron launch did not create a process');
  let birth;
  const deadline = Date.now() + 10_000;
  for (let attempt = 0; attempt < attempts && Date.now() < deadline; attempt++) {
    const current = observe(pid);
    if (current) {
      if (current.pid !== pid || current.executable?.toLowerCase() !== executable.toLowerCase() || !/^\d+$/.test(current.birth || '')) throw Error('Patron launch process identity differs');
      if (birth && birth !== current.birth) throw Error('Patron launch process identity changed');
      if (birth === current.birth) return pid;
      birth = current.birth;
    }
    await pause();
  }
  throw Error('Patron launch was not observed');
}
function watcherIdentity(owner, processInfo, config) {
  if (!Number.isSafeInteger(owner?.pid) || owner.pid <= 0 || !/^\d+$/.test(owner.birth || '')) throw Error('Cannot verify watcher identity');
  if (!processInfo) return 'absent';
  if (processInfo.pid !== owner.pid || processInfo.birth !== owner.birth) return 'stale';
  const argument = value => '(?:"' + regexp(value) + '"' + (/\s/.test(value) ? '' : '|' + regexp(value)) + ')';
  const command = new RegExp('^\\s*' + argument(config.nodePath) + '\\s+' + argument(path.win32.join(config.home, 'controller.cjs')) + '\\s+watch\\s*$', 'i');
  if (processInfo.executable?.toLowerCase() !== config.nodePath.toLowerCase() || !command.test(processInfo.commandLine || '')) throw Error('Cannot verify watcher identity');
  return 'owned';
}
function powershell(script) {
  return cp.execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { encoding: 'utf8', windowsHide: true, timeout: 25_000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
function stopWatcher(config) {
  let owner;
  try { owner = JSON.parse(fs.readFileSync(path.join(config.home, 'watcher-lease/.operation-lock/owner.json'), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return; throw Error('Cannot read watcher identity'); }
  if (!Number.isSafeInteger(owner.pid) || owner.pid <= 0) throw Error('Cannot verify watcher identity');
  const observed = powershell(`$ErrorActionPreference='Stop'; $p=Get-Process -Id ${owner.pid} -ErrorAction SilentlyContinue; if ($null -eq $p) { 'null'; exit 0 }; $w=Get-CimInstance Win32_Process -Filter 'ProcessId=${owner.pid}'; @{pid=$p.Id;birth=$p.StartTime.ToUniversalTime().Ticks.ToString();executable=$w.ExecutablePath;commandLine=$w.CommandLine}|ConvertTo-Json -Compress`);
  const processInfo = JSON.parse(observed);
  if (watcherIdentity(owner, processInfo, config) !== 'owned') return;
  // Recheck the same generation and command before terminating its process
  // object; a reused PID must never authorize stopping another application.
  powershell(`$ErrorActionPreference='Stop'; $p=Get-Process -Id ${owner.pid} -ErrorAction SilentlyContinue; if ($null -eq $p) { exit 0 }; if ($p.StartTime.ToUniversalTime().Ticks.ToString() -ne ${literal(owner.birth)}) { exit 0 }; $w=Get-CimInstance Win32_Process -Filter 'ProcessId=${owner.pid}'; if ($w.ExecutablePath -ine ${literal(config.nodePath)} -or $w.CommandLine -cne ${literal(processInfo.commandLine)}) { throw 'Watcher identity changed' }; $p.Kill(); if (-not $p.WaitForExit(10000)) { throw 'Watcher did not stop' }`);
}
function windowsServices() {
  return {
    withLock: engine.withLock,
    withWatcherLease: controller.withWatcherLease,
    preflight(config) {
      const runtime = runtimePlan(config.home);
      const installers = powershell("@(Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^PATRON[- ](?:Setup|Installer).*\\.exe$' }).Count");
      if (installers !== '0') throw Error('An official Patron installer is running');
      const resources = path.join(config.installRoot, 'resources');
      const plan = new Map([...runtime, ...resourcePlan(resources, require('./recipes.json'))]);
      const asar = path.join(resources, 'app.asar');
      plan.set(asar, engine.injectBootstrap(fs.readFileSync(asar), path.join(config.home, 'bootstrap.cjs')));
      let state = {}; try { state = JSON.parse(fs.readFileSync(path.join(config.home, 'status.json'), 'utf8')); } catch {}
      return { runtime, restore: snapshotPlan(plan), previousState: state };
    },
    stopWatcher,
    async stopApp(config) {
      await controller.stopApp(config);
      if (controller.appProcesses(config).length) throw Error('This Patron installation did not stop');
    },
    copyRuntime(_config, prepared) {
      const plan = prepared.runtime;
      for (const file of plan.keys()) fs.mkdirSync(path.dirname(file), { recursive: true });
      engine.applyPlan(plan);
    },
    rollback(config, prepared) {
      prepared.restore();
      engine.updateState(config, { ...prepared.previousState, phase: 'overlay-upgrade-failed', detail: 'planned-public-edits-restored' });
    },
    recoveryFailed(config) { engine.updateState(config, { phase: 'overlay-upgrade-failed', compatible: false, detail: 'public-edit-restoration-failed' }); },
    repair: engine.repair,
    shortcuts: controller.refreshShortcuts,
    launchApp(config) {
      const pid = controller.launch(config), executable = path.join(config.installRoot, 'PATRON.exe');
      return verifyApplicationLaunch(pid, executable, processId => JSON.parse(powershell(`$ErrorActionPreference='Stop'; $p=Get-Process -Id ${processId} -ErrorAction SilentlyContinue; if ($null -eq $p) { 'null'; exit 0 }; $w=Get-CimInstance Win32_Process -Filter 'ProcessId=${processId}'; @{pid=$p.Id;birth=$p.StartTime.ToUniversalTime().Ticks.ToString();executable=$w.ExecutablePath}|ConvertTo-Json -Compress`)));
    },
    launchWatcher(config) {
      const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS;
      const child = cp.spawn(config.nodePath, [path.join(config.home, 'controller.cjs'), 'watch'], { detached: true, windowsHide: true, stdio: 'ignore', env });
      return new Promise((resolve, reject) => {
        child.once('error', () => reject(Error('Could not start the overlay watcher')));
        child.once('spawn', () => { child.unref(); resolve(); });
      });
    },
  };
}
async function upgrade(config, services = windowsServices()) {
  let watcherStopped = false, originalError;
  try {
    const result = await services.withLock(config, async () => {
      const prepared = services.preflight(config);
      await services.stopWatcher(config);
      watcherStopped = true;
      const replacement = await services.withWatcherLease(config, async () => {
        let appStopped = false, mutationStarted = false, launchAttempted = false;
        try {
          await services.stopApp(config); appStopped = true;
          mutationStarted = true;
          services.copyRuntime(config, prepared);
          const state = services.repair(config);
          if (!state.compatible) throw Error('New overlay is incompatible with installed resources');
          services.shortcuts(config);
          launchAttempted = true;
          const appPid = await services.launchApp(config);
          return { overlayRevision: state.overlayRevision, phase: state.phase, appPid };
        } catch (error) {
          if (mutationStarted) {
            try {
              if (launchAttempted) await services.stopApp(config);
              services.rollback(config, prepared);
            } catch {
              watcherStopped = false;
              try { services.recoveryFailed?.(config); } catch {}
              throw Error('Overlay upgrade failed and public-file restoration failed; automatic restart withheld');
            }
          }
          if (appStopped) await services.launchApp(config);
          throw error;
        }
      });
      if (replacement?.busy) throw Error('Another watcher is busy; no files replaced');
      return replacement;
    });
    if (result?.busy) throw Error('Patron update or another overlay operation is busy; no changes made');
    return result;
  } catch (error) { originalError = error; throw error; }
  finally {
    if (watcherStopped) {
      try { await services.launchWatcher(config); }
      catch (error) { if (!originalError) throw error; }
    }
  }
}
if (require.main === module) {
  if (process.platform !== 'win32') throw Error('Run this upgrade on the Windows desktop');
  const home = process.argv[2] || path.join(process.env.LOCALAPPDATA || '', 'PatronOverlay');
  upgrade(engine.loadConfig(home)).then(result => console.log(JSON.stringify(result))).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { upgrade, watcherIdentity, runtimePlan, resourcePlan, snapshotPlan, verifyApplicationLaunch };
