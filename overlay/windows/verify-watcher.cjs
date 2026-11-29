'use strict';
// Native lifecycle proof. It owns only the watcher children it starts; an
// unrelated live PID in the obsolete marker is never a termination target.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const assert = require('node:assert/strict');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function verify(home) {
  const engine = require(path.join(home, 'engine.cjs'));
  const controller = require(path.join(home, 'controller.cjs'));
  const config = engine.loadConfig(home);
  const marker = path.join(home, 'watcher.pid');
  assert.equal(fs.existsSync(marker), false, 'Check any legacy watcher before this proof');
  const ownerFile = path.join(home, 'watcher-lease/.operation-lock/owner.json');
  const start = () => cp.spawn(config.nodePath, [path.join(home, 'controller.cjs'), 'watch'], { detached: true, stdio: 'ignore', windowsHide: true });
  const exited = child => new Promise((resolve, reject) => { child.once('exit', resolve); child.once('error', reject); });
  async function owner(child) {
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      try { const value = JSON.parse(fs.readFileSync(ownerFile, 'utf8')); if (value.pid === child.pid && value.birth && value.token) return value; } catch {}
      if (child.exitCode !== null) throw Error('Watcher exited before acquiring its lifetime lease');
      await delay(200);
    }
    throw Error('Watcher did not acquire its lifetime lease');
  }
  let first, duplicate, restarted, keepRestarted = false;
  fs.writeFileSync(marker, String(process.pid));
  try {
    first = start(); const firstExit = exited(first); const before = await owner(first);
    duplicate = start(); assert.equal(await exited(duplicate), 0);
    assert.equal(JSON.parse(fs.readFileSync(ownerFile, 'utf8')).pid, first.pid);
    assert.equal(await controller.locked(config, () => 'independent', 15_000), 'independent');
    first.kill(); await firstExit;
    restarted = start(); const after = await owner(restarted);
    assert.notEqual(after.token, before.token);
    assert.equal(await controller.locked(config, () => 'independent', 15_000), 'independent');
    const result = { legacyLivePidIgnored: true, duplicateWatcherExcluded: true, normalOperationLeaseIndependent: true,
      killedOwnedWatcherOnly: true, restartRecoveredDeadOwner: true, generationChanged: true, watcherRunning: true };
    engine.writeAtomic(path.join(home, 'watcher-verification.json'), JSON.stringify(result, null, 2));
    keepRestarted = true; restarted.unref(); return result;
  } finally {
    for (const child of [first, duplicate, keepRestarted ? null : restarted]) if (child && child.exitCode === null) child.kill();
    if (fs.readFileSync(marker, 'utf8') === String(process.pid)) fs.rmSync(marker);
  }
}
if (require.main === module) {
  const home = process.argv[2]; if (!home || !path.isAbsolute(home)) throw Error('Usage: verify-watcher.cjs ABSOLUTE_OVERLAY_HOME');
  verify(home).then(result => console.log(JSON.stringify(result))).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { verify };
