'use strict';
// Explicit integration test: reinstall a checksum-verified official package.
// Generates only a disposable Next route-cache fixture while Patron is stopped.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const engine = require('./engine.cjs');
const controller = require('./controller.cjs');
const runtime = require('./runtime.cjs');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function verify(home, installer, feedFile) {
  const config = engine.loadConfig(home), started = Date.now();
  assert.ok(config.installerTemp, 'Install the final short-temp configuration first');
  const feedText = fs.readFileSync(feedFile, 'utf8');
  const targetVersion = feedText.match(/^version:\s*(\S+)/m)?.[1], sha512 = feedText.match(/sha512:\s*(\S+)/)?.[1];
  assert.ok(targetVersion && sha512, 'Official feed metadata is required');
  await runtime.verifyInstaller({ installer, sha512 });
  assert.equal((await (await fetch('http://127.0.0.1:3001/health')).json()).ok, true);
  const database = path.join(config.userData, 'patron.db');
  const beforeDatabase = fs.statSync(database, { bigint: true });
  const beforeProfile = await (await fetch('http://127.0.0.1:3001/user/profile')).json();
  const profileIdentity = value => hash(JSON.stringify({ displayName: value.displayName, organisation: value.organisation, tier: value.tier, tabularModel: value.tabularModel }));
  const oldPid = controller.appProcesses(config)[0]; assert.ok(oldPid, 'Expected running original app');
  const envHash = hash(fs.readFileSync(path.join(home, 'overlay.env')));
  const feedHash = hash(fs.readFileSync(path.join(config.installRoot, 'resources/app-update.yml')));
  await controller.stopApp(config);
  const relative = 'resources/frontend/.next/server/route-cache/APP_PAGE/' + 'a'.repeat(64) + '/$/account/approval-cards.segments/!KHBhZ2VzKQ/account/approval-cards/__PAGE__.segment.rsc';
  const fixture = path.join(config.installRoot, relative), marker = Buffer.from('Synthetic Patron NSIS long-path regression fixture.\n');
  assert.equal(fs.existsSync(fixture), false, 'Do not overwrite an existing route-cache entry');
  fs.mkdirSync(path.dirname(fixture), { recursive: true }); fs.writeFileSync(fixture, marker);
  const job = { installer, sha512, targetVersion, oldPid, args: ['--updated', '/S'], elevated: false, relaunch: true };
  const jobFile = path.join(home, 'update-job-native-proof-' + process.pid + '.json'); engine.writeAtomic(jobFile, JSON.stringify(job));
  let movedProof = null;
  const observe = () => {
    try {
      for (const entry of fs.readdirSync(config.installerTemp, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const destination = path.join(config.installerTemp, entry.name, 'old-install', relative);
        if (fs.existsSync(destination) && fs.readFileSync(destination).equals(marker)) movedProof = { sourceLength: fixture.length, nsisDestinationLength: destination.length, contentPreserved: true };
      }
    } catch {}
  };
  const child = cp.spawn(config.nodePath, [path.join(home, 'controller.cjs'), 'update', jobFile], { stdio: 'ignore', windowsHide: true });
  const monitor = setInterval(observe, 500);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', resolve); }); }
  finally { clearInterval(monitor); }
  assert.equal(code, 0, 'Final update helper exit');
  assert.ok(movedProof, 'Observe the actual NSIS rename of the synthetic long path');
  assert.ok(movedProof.nsisDestinationLength < 260);
  const deadline = Date.now() + 120_000; let status, healthy = false;
  while (Date.now() < deadline) {
    try {
      const backend = await fetch('http://127.0.0.1:3001/health'), frontend = await fetch('http://127.0.0.1:3000');
      const health = await backend.json(); status = JSON.parse(fs.readFileSync(path.join(home, 'status.json'), 'utf8'));
      if (backend.ok && frontend.ok && health.ok === true && status.updaterHook === 'active' && status.updateCheck === 'current') { healthy = true; break; }
    } catch {}
    await delay(1000);
  }
  assert.equal(healthy, true, 'Final app, preserved profile and official update check');
  assert.equal(status.compatible, true); assert.equal(status.bootstrapInstalled, true); assert.equal(status.installerExitCode, 0);
  const afterDatabase = fs.statSync(database, { bigint: true });
  assert.equal(afterDatabase.ino, beforeDatabase.ino); assert.equal(afterDatabase.birthtimeNs, beforeDatabase.birthtimeNs);
  assert.equal(profileIdentity(await (await fetch('http://127.0.0.1:3001/user/profile')).json()), profileIdentity(beforeProfile));
  assert.equal(hash(fs.readFileSync(path.join(home, 'overlay.env'))), envHash);
  assert.equal(hash(fs.readFileSync(path.join(config.installRoot, 'resources/app-update.yml'))), feedHash);
  assert.equal(fs.existsSync(path.join(config.installRoot, 'resources/backend/.env')), false);
  assert.equal(fs.existsSync(fixture), false, 'Synthetic route-cache removed by official installer');
  const result = { officialSameVersionReinstall: targetVersion, genuineInstallerChecksumVerified: true, installerExitCode: status.installerExitCode,
    actualNsisLongPathMove: movedProof, overlayRevision: status.overlayRevision, compatible: status.compatible, bootstrapInstalled: status.bootstrapInstalled,
    updaterHook: status.updaterHook, officialUpdateCheck: status.updateCheck, updatePolicy: status.updatePolicy,
    backendHealth: 200, frontendHealth: 200, sameProfileDatabase: true, profileSettingsPreserved: true, privateConfigurationPreserved: true, resourcesEnvAbsent: true,
    officialFeedPreserved: true, syntheticCacheRemoved: true, actualUacExecutionTested: false, elapsedMs: Date.now() - started };
  engine.writeAtomic(path.join(home, 'native-update-verification.json'), JSON.stringify(result, null, 2));
  return result;
}
if (require.main === module) {
  const [home, installer, feed] = process.argv.slice(2);
  if (!home || !installer || !feed) throw Error('Usage: verify-native-update.cjs OVERLAY_HOME OFFICIAL_INSTALLER OFFICIAL_FEED');
  verify(home, installer, feed).then(result => console.log(JSON.stringify(result))).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { verify };
