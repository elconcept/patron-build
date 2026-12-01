param(
  [string]$InstallRoot = (Join-Path $env:LOCALAPPDATA 'Programs\PATRON'),
  [string]$OverlayHome = (Join-Path $env:LOCALAPPDATA 'PatronOverlay'),
  [string]$UserData = (Join-Path $env:APPDATA 'patron-desktop'),
  [string]$InstallerTemp = (Join-Path $env:USERPROFILE '.ptu'),
  [string]$NodePath = (Get-Command node.exe -ErrorAction Stop).Source,
  [switch]$PrepareOnly
)
$ErrorActionPreference = 'Stop'
$source = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $source 'privacy.ps1')
foreach ($p in @($InstallRoot,$OverlayHome,$UserData,$NodePath,$InstallerTemp)) {
  if (-not [IO.Path]::IsPathRooted($p)) { throw 'Absolute paths are required.' }
}
if (-not (Test-Path (Join-Path $InstallRoot 'PATRON.exe'))) { throw 'Official Patron installation is missing.' }
if (-not (Test-Path $NodePath)) { throw 'Independent Node runtime is missing.' }
New-Item -ItemType Directory -Force -Path $OverlayHome | Out-Null
# Private configuration inherits only the installing user and SYSTEM access.
Set-PatronPrivateDirectoryAcl $OverlayHome
# A stable, short user-private location avoids NSIS extending an already long
# installed route-cache path beyond MAX_PATH during its old-install relocation.
Initialize-PatronInstallerTemp $InstallerTemp $InstallRoot
foreach ($name in @('engine.cjs','lock.cjs','runtime.cjs','bootstrap.cjs','controller.cjs','catalog.cjs','ui.cjs','recipes.json','migrate-config.cjs')) {
  if ((Join-Path $source $name) -ne (Join-Path $OverlayHome $name)) { Copy-Item (Join-Path $source $name) (Join-Path $OverlayHome $name) -Force }
}
$ocrSource = Join-Path (Split-Path -Parent $source) 'ocr\relay.cjs'
if (Test-Path $ocrSource) {
  New-Item -ItemType Directory -Force -Path (Join-Path $OverlayHome 'ocr') | Out-Null
  Copy-Item $ocrSource (Join-Path $OverlayHome 'ocr\relay.cjs') -Force
}
$desktop = [Environment]::GetFolderPath('Desktop')
$programs = [Environment]::GetFolderPath('Programs')
$shortcuts = @((Join-Path $desktop 'PATRON.lnk'), (Join-Path $programs 'PATRON.lnk'))
$config = @{ installRoot=$InstallRoot; userData=$UserData; nodePath=$NodePath; shortcuts=$shortcuts; installerTemp=$InstallerTemp }
[IO.File]::WriteAllText((Join-Path $OverlayHome 'config.json'), ($config | ConvertTo-Json -Depth 5), [Text.UTF8Encoding]::new($false))
& $NodePath (Join-Path $OverlayHome 'migrate-config.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Private configuration migration failed.' }
function VbsQuote([string]$s) { return '"' + $s.Replace('"','""') + '"' }
$controller = Join-Path $OverlayHome 'controller.cjs'
foreach ($mode in @('start','watch')) {
  $name = if ($mode -eq 'start') { 'launch.vbs' } else { 'watch.vbs' }
  $command = '"' + $NodePath + '" "' + $controller + '" ' + $mode
  [IO.File]::WriteAllText((Join-Path $OverlayHome $name), ('CreateObject("WScript.Shell").Run ' + (VbsQuote $command) + ', 0, False' + "`r`n"), [Text.UTF8Encoding]::new($false))
}
$startup = Join-Path ([Environment]::GetFolderPath('Startup')) 'Patron Overlay.lnk'
$w = New-Object -ComObject WScript.Shell
$s = $w.CreateShortcut($startup); $s.TargetPath = Join-Path $env:WINDIR 'System32\wscript.exe'; $s.Arguments = '"' + (Join-Path $OverlayHome 'watch.vbs') + '"'; $s.WorkingDirectory=$OverlayHome; $s.Save()
if (-not $PrepareOnly) {
  & $NodePath -e 'const c=require(process.argv[1]);const e=require(process.argv[2]);c.stopApp(e.loadConfig(process.argv[3])).catch(()=>process.exit(1))' (Join-Path $OverlayHome 'controller.cjs') (Join-Path $OverlayHome 'engine.cjs') $OverlayHome
  if ($LASTEXITCODE -ne 0) { throw 'Cannot stop this Patron installation.' }
  & $NodePath $controller apply
  if ($LASTEXITCODE -ne 0) { throw 'Overlay application failed.' }
  Start-Process (Join-Path $env:WINDIR 'System32\wscript.exe') -ArgumentList ('"' + (Join-Path $OverlayHome 'watch.vbs') + '"')
  Start-Process (Join-Path $env:WINDIR 'System32\wscript.exe') -ArgumentList ('"' + (Join-Path $OverlayHome 'launch.vbs') + '"')
}
Write-Output 'Persistent user overlay and external private configuration prepared.'
