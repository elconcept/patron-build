'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const engine = require('./engine.cjs');
const runtime = require('./runtime.cjs');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const psLiteral = text => "'" + text.replace(/'/g, "''") + "'";
const executable = config => path.join(config.installRoot, 'PATRON.exe');

function powershell(script) {
  return cp.execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { encoding: 'utf8', windowsHide: true, timeout: 25_000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
function appProcesses(config) {
  const value = powershell(`@(Get-CimInstance Win32_Process -Filter "Name='PATRON.exe'" | Where-Object { $_.ExecutablePath -eq ${psLiteral(executable(config))} } | Select-Object -ExpandProperty ProcessId) | ConvertTo-Json -Compress`);
  return value ? [].concat(JSON.parse(value)) : [];
}
function knownInstallerRunning() {
  return powershell(`@(Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^PATRON[- ](?:Setup|Installer).*\\.exe$' }).Count`) !== '0';
}
async function stopApp(config) {
  const pids = appProcesses(config);
  if (!pids.length) return;
  powershell(`Get-Process -Id ${pids.join(',')} -ErrorAction SilentlyContinue | ForEach-Object { [void]$_.CloseMainWindow() }`);
  const until = Date.now() + 10_000;
  while (Date.now() < until && appProcesses(config).length) await delay(500);
  const remaining = appProcesses(config);
  if (remaining.length) powershell(`Stop-Process -Id ${remaining.join(',')} -Force -ErrorAction SilentlyContinue`);
}
function launch(config) {
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS;
  const child = cp.spawn(executable(config), [], { cwd: config.installRoot, detached: true, windowsHide: false, stdio: 'ignore', env });
  child.on('error', () => engine.updateState(config, { phase: 'launch-failed' }));
  child.unref(); return child.pid;
}

function shortcutLocations(config) {
  return (config.shortcuts || []).filter(file => typeof file === 'string' && path.isAbsolute(file) && path.extname(file).toLowerCase() === '.lnk');
}
function refreshShortcuts(config) {
  const files = shortcutLocations(config);
  if (!files.length) return;
  const launcher = path.join(config.home, 'launch.vbs');
  const commands = files.map(file => `$s=$w.CreateShortcut(${psLiteral(file)}); $s.TargetPath=$env:WINDIR+'\\System32\\wscript.exe'; $s.Arguments=${psLiteral('"' + launcher + '"')}; $s.WorkingDirectory=${psLiteral(config.home)}; $s.IconLocation=${psLiteral(executable(config) + ',0')}; $s.Description='PATRON'; $s.Save();`).join('\n');
  powershell(`$w=New-Object -ComObject WScript.Shell\n${commands}`);
}

function fingerprint(config) {
  const resources = path.join(config.installRoot, 'resources');
  const files = ['app.asar', 'frontend/.next/BUILD_ID'];
  const recipes = JSON.parse(fs.readFileSync(path.join(config.home, 'recipes.json'), 'utf8'));
  files.push(...recipes.backend.map(item => 'backend/dist/' + item.path));
  const stats = files.map(file => {
    try {
      const stat = fs.statSync(path.join(resources, file));
      return [file, stat.size, stat.mtimeMs];
    } catch (error) {
      // An optional patched module/build layout may legitimately disappear in a
      // new release. A stable absence is still stable: repair records drift and
      // lets the new upstream start. Only the core app archive is mandatory here.
      if (file !== 'app.asar' && error.code === 'ENOENT') return [file, 'missing'];
      throw error;
    }
  });
  stats.push(['recipe', recipes.revision]);
  return engine.sha256(JSON.stringify(stats));
}
async function waitStable(config, milliseconds = 2500, timeout = 120_000) {
  const until = Date.now() + timeout; let previous;
  while (Date.now() < until) {
    let current; try { current = fingerprint(config); } catch {}
    if (current && current === previous) return current;
    previous = current; await delay(milliseconds);
  }
  throw Error('Installed resources did not become stable');
}
async function waitForExit(pid, timeout = 120_000) {
  if (!Number.isSafeInteger(pid) || pid <= 0) throw Error('Invalid updater process');
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    try { process.kill(pid, 0); } catch { return; }
    await delay(500);
  }
  throw Error('Old application did not exit');
}
function windowsQuote(arg) { return '"' + arg.replace(/(\\*)"/g, '$1$1\\"').replace(/\\+$/, '$&$&') + '"'; }
function installerPowerShell(job, installerTemp) {
  const environment = installerTemp ? `$env:TEMP=${psLiteral(installerTemp)}; $env:TMP=${psLiteral(installerTemp)}; ` : '';
  return `$ErrorActionPreference='Stop'; try { ${environment}$p=Start-Process -FilePath ${psLiteral(job.installer)} -ArgumentList ${psLiteral(job.args.map(windowsQuote).join(' '))} -Wait -PassThru -ErrorAction Stop; if ($null -eq $p -or -not $p.HasExited -or $null -eq $p.ExitCode) { exit 1 }; exit ([int]$p.ExitCode) } catch { exit 1 }`;
}
function runInstaller(job, installerTemp) {
  return new Promise((resolve, reject) => {
    let env = process.env;
    if (installerTemp) {
      const marker = path.join(installerTemp, '.patron-installer-temp');
      try {
        if (!path.isAbsolute(installerTemp) || fs.lstatSync(installerTemp).isSymbolicLink() || fs.readFileSync(marker, 'utf8') !== 'patron-installer-temp-v1\n') throw Error();
      } catch { reject(Error('Missing private installer temp directory')); return; }
      env = { ...process.env, TEMP: installerTemp, TMP: installerTemp };
    }
    let child;
    if (job.elevated) {
      // Set the environment inside the elevated process. ShellExecute's RunAs
      // handoff must not be relied upon to inherit the outer custom environment.
      const inner = Buffer.from(installerPowerShell(job, installerTemp), 'utf16le').toString('base64');
      const args = '-NoLogo -NoProfile -NonInteractive -EncodedCommand ' + inner;
      const script = `$ErrorActionPreference='Stop'; try { if (-not (Test-Path -LiteralPath ${psLiteral(job.installer)})) { exit 1 }; $p=Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList ${psLiteral(args)} -Verb RunAs -Wait -PassThru -ErrorAction Stop; if ($null -eq $p -or -not $p.HasExited -or $null -eq $p.ExitCode) { exit 1 }; exit ([int]$p.ExitCode) } catch { exit 1 }`;
      child = cp.spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { stdio: 'ignore', windowsHide: true, env });
    } else child = cp.spawn(job.installer, job.args, { stdio: 'ignore', windowsHide: true, env });
    child.once('error', reject); child.once('exit', code => resolve(code));
  });
}

async function locked(config, action, timeout = 30_000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const result = await engine.withLock(config, action);
    if (!result?.busy) return result;
    await delay(500);
  }
  throw Object.assign(new Error('Overlay is busy'), { code: 'PATRON_OVERLAY_BUSY' });
}
async function performUpdate(config, jobFile) {
  if (path.dirname(path.resolve(jobFile)) !== path.resolve(config.home) || !/^update-job-/.test(path.basename(jobFile))) throw Error('Invalid update job location');
  const job = JSON.parse(fs.readFileSync(jobFile, 'utf8'));
  if (!Array.isArray(job.args) || job.args.some(arg => typeof arg !== 'string') || job.args.includes('--force-run') || !job.args.includes('/S')) throw Error('Invalid silent installer arguments');
  try {
    return await locked(config, () => runtime.executeUpdate(job, {
      verify: runtime.verifyInstaller, waitForExit, runInstaller: job => runInstaller(job, config.installerTemp),
      waitStable: () => waitStable(config), repair: () => engine.repair(config),
      shortcuts: () => refreshShortcuts(config), launch: () => launch(config),
      state: patch => engine.updateState(config, patch),
    }));
  } finally { fs.rmSync(jobFile, { force: true }); }
}

function withWatcherLease(config, action) {
  // Separate lifetime lease: a live watcher must not hold the resource-update
  // lease, and a reused PID must not suppress the next user-logon watcher.
  const home = path.join(config.home, 'watcher-lease');
  fs.mkdirSync(home, { recursive: true });
  return engine.withLock({ home }, action);
}
async function watch(config) {
  return withWatcherLease(config, async () => {
    let observed;
    while (true) {
      try {
        const current = fingerprint(config);
        if (current !== observed) {
          await waitStable(config);
          const result = await engine.withLock(config, async () => {
            const resources = path.join(config.installRoot, 'resources');
            const archive = engine.readArchive(fs.readFileSync(path.join(resources, 'app.asar')));
            const pkg = JSON.parse(archive.read('package.json').toString());
            let bootstrapPresent = false;
            try { bootstrapPresent = archive.read(engine.mainEntry(archive)).toString().includes('/* patron-overlay-bootstrap:v1 */'); } catch {}
            const state = fs.existsSync(path.join(config.home, 'status.json')) ? JSON.parse(fs.readFileSync(path.join(config.home, 'status.json'), 'utf8')) : {};
            const revision = JSON.parse(fs.readFileSync(path.join(config.home, 'recipes.json'), 'utf8')).revision;
            if (knownInstallerRunning()) return { busy: true };
            const needsRepair = !bootstrapPresent || state.overlayRevision !== revision || state.upstreamVersion !== pkg.version;
            if (needsRepair) {
              const running = appProcesses(config).length > 0;
              if (running) await stopApp(config);
              engine.repair(config); refreshShortcuts(config);
              if (running) launch(config);
            }
            return fingerprint(config);
          });
          if (typeof result === 'string') observed = result;
        }
      } catch { engine.updateState(config, { watcher: 'waiting-for-stable-installation' }); }
      await delay(10_000);
    }
  });
}

async function main() {
  const config = engine.loadConfig(__dirname), [command, arg] = process.argv.slice(2);
  try {
    if (command === 'watch') return await watch(config);
    if (command === 'update') return await performUpdate(config, arg);
    if (command === 'status') { console.log(fs.readFileSync(path.join(config.home, 'status.json'), 'utf8')); return; }
    if (!['start', 'apply'].includes(command)) throw Error('Usage: controller.cjs start|apply|watch|update JOB|status');
    return await locked(config, async () => {
      if (command === 'start' && appProcesses(config).length) {
        const resources = path.join(config.installRoot, 'resources');
        const archive = engine.readArchive(fs.readFileSync(path.join(resources, 'app.asar')));
        const pkg = JSON.parse(archive.read('package.json').toString());
        let bootstrapPresent = false;
        try { bootstrapPresent = archive.read(engine.mainEntry(archive)).toString().includes('/* patron-overlay-bootstrap:v1 */'); } catch {}
        if (bootstrapPresent) { launch(config); return; }
        await stopApp(config);
      }
      if (command === 'apply' && appProcesses(config).length) throw Error('Stop this Patron installation before applying');
      await waitStable(config); engine.repair(config); refreshShortcuts(config);
      if (command === 'start') launch(config);
    });
  } catch (error) {
    if (command === 'start' && error.code === 'PATRON_OVERLAY_BUSY') {
      // The updater owns the installation tree. Its helper will relaunch when
      // requested; a competing shortcut must never race the active installer.
      engine.updateState(config, { phase: 'waiting-for-active-update', operation: command });
      return;
    }
    engine.updateState(config, { phase: 'controller-failed', operation: command, detail: error.code || (error.message.startsWith('Installer exit ') ? error.message : 'operation-failed') });
    // The start path always keeps the installed upstream version usable.
    if (command === 'start') launch(config);
    else process.exitCode = 1;
  }
}
if (require.main === module) main();
module.exports = { appProcesses, stopApp, launch, refreshShortcuts, fingerprint, waitStable, waitForExit, installerPowerShell, runInstaller, locked, performUpdate, withWatcherLease, windowsQuote, main };
