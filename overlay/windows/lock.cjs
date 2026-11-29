'use strict';
// The long operation is a process-owned lease. A short OS mutex makes every
// claim/reap/release atomic, including recovery after crashes or PID reuse.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const literal = text => "'" + text.replace(/'/g, "''") + "'";

function windowsOperation(home, mode, token) {
  const name = 'Local\\PatronOverlay-' + crypto.createHash('sha256').update(path.resolve(home).toLowerCase()).digest('hex').slice(0, 32);
  const script = `$ErrorActionPreference='Stop'
$folder=${literal(path.join(home, '.operation-lock'))}
$ownerFile=Join-Path $folder 'owner.json'
$callerPid=${process.pid}
$token=${literal(token)}
$mode=${literal(mode)}
$mutex=[Threading.Mutex]::new($false, ${literal(name)})
$held=$false
try {
  try { $held=$mutex.WaitOne(10000) } catch [Threading.AbandonedMutexException] { $held=$true }
  if (-not $held) { '{"busy":true}'; exit 0 }
  $owner=$null
  if (Test-Path -LiteralPath $ownerFile) { try { $owner=[IO.File]::ReadAllText($ownerFile) | ConvertFrom-Json } catch {} }
  if ($mode -eq 'release') {
    if ($null -ne $owner -and $owner.token -eq $token -and $owner.pid -eq $callerPid) { Remove-Item -LiteralPath $folder -Recurse -Force }
    '{"released":true}'
  } else {
    $alive=$false
    if ($null -ne $owner -and $owner.pid -gt 0) {
      try {
        $p=Get-Process -Id ([int]$owner.pid) -ErrorAction Stop
        $birth=$p.StartTime.ToUniversalTime().Ticks.ToString()
        if ($owner.birth) { $alive=$birth -eq [string]$owner.birth }
        elseif ($owner.startedAt) { $alive=([DateTimeOffset]$p.StartTime.ToUniversalTime()).ToUnixTimeMilliseconds() -le [long]$owner.startedAt }
      } catch {}
    }
    if ($alive) { '{"busy":true}' }
    elseif ($null -eq $owner -and (Test-Path -LiteralPath $folder) -and (([DateTime]::UtcNow-(Get-Item -LiteralPath $folder).LastWriteTimeUtc).TotalSeconds -lt 10)) { '{"busy":true}' }
    else {
      if (Test-Path -LiteralPath $folder) { Remove-Item -LiteralPath $folder -Recurse -Force }
      [void][IO.Directory]::CreateDirectory($folder)
      $caller=Get-Process -Id $callerPid -ErrorAction Stop
      $lease=@{pid=$callerPid;birth=$caller.StartTime.ToUniversalTime().Ticks.ToString();token=$token;startedAt=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()}
      [IO.File]::WriteAllText($ownerFile,($lease|ConvertTo-Json -Compress),[Text.UTF8Encoding]::new($false))
      @{token=$token}|ConvertTo-Json -Compress
    }
  }
} finally { if ($held) { $mutex.ReleaseMutex() }; $mutex.Dispose() }`;
  return JSON.parse(cp.execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], {
    encoding: 'utf8', windowsHide: true, timeout: 15_000, stdio: ['ignore', 'pipe', 'pipe'],
  }).trim());
}

function linuxBirth(pid) {
  const stat = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');
  const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
  return fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim() + ':' + fields[19];
}
function underFlock(home, mode, callerPid, token) {
  const folder = path.join(home, '.operation-lock'), ownerFile = path.join(folder, 'owner.json');
  let owner;
  try { owner = JSON.parse(fs.readFileSync(ownerFile, 'utf8')); } catch {}
  if (mode === 'release') {
    if (owner?.token === token && owner.pid === callerPid) fs.rmSync(folder, { recursive: true, force: true });
    return { released: true };
  }
  let alive = false;
  if (Number.isSafeInteger(owner?.pid)) {
    try { alive = owner.birth ? linuxBirth(owner.pid) === owner.birth : (process.kill(owner.pid, 0), true); } catch {}
  }
  if (alive || (!owner && fs.existsSync(folder) && Date.now() - fs.statSync(folder).mtimeMs < 10_000)) return { busy: true };
  fs.rmSync(folder, { recursive: true, force: true }); fs.mkdirSync(folder);
  fs.writeFileSync(ownerFile, JSON.stringify({ pid: callerPid, birth: linuxBirth(callerPid), token, startedAt: Date.now() }));
  return { token };
}
function operation(home, mode, token) {
  try {
    if (process.platform === 'win32') return windowsOperation(home, mode, token);
    if (process.platform !== 'linux') throw Error('Unsupported lock platform');
    return JSON.parse(cp.execFileSync('flock', ['-w', '10', path.join(home, '.coordination-lock'), process.execPath, __filename, '--under-flock', home, mode, String(process.pid), token], {
      encoding: 'utf8', timeout: 15_000, stdio: ['ignore', 'pipe', 'pipe'],
    }));
  } catch {
    // Failure to establish exclusive ownership must never start the application
    // concurrently with an installer whose ownership cannot be inspected.
    throw Object.assign(Error('Overlay coordination unavailable'), { code: 'PATRON_OVERLAY_BUSY' });
  }
}
const acquire = home => operation(home, 'claim', crypto.randomUUID());
const release = (home, token) => operation(home, 'release', token);
if (require.main === module && process.argv[2] === '--under-flock') {
  const [, , , home, mode, pid, token] = process.argv;
  console.log(JSON.stringify(underFlock(home, mode, Number(pid), token)));
}
module.exports = { acquire, release };
