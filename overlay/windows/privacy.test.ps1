$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'privacy.ps1')
$fixture = Join-Path $env:TEMP ('patron-acl-fixture-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $fixture | Out-Null
try {
  $temp = Join-Path $fixture 'private'
  New-Item -ItemType Directory -Path $temp | Out-Null
  $acl = Get-Acl -LiteralPath $temp
  $everyone = [Security.Principal.SecurityIdentifier]::new('S-1-1-0')
  $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($everyone, [Security.AccessControl.FileSystemRights]::FullControl, [Security.AccessControl.AccessControlType]::Allow))
  Set-Acl -LiteralPath $temp -AclObject $acl
  $hasForeignBefore = @((Get-Acl -LiteralPath $temp).GetAccessRules($true,$false,[Security.Principal.SecurityIdentifier]) | Where-Object {$_.IdentityReference.Value -eq 'S-1-1-0'}).Count -gt 0
  if (-not $hasForeignBefore) { throw 'Fixture did not establish explicit foreign grant.' }
  Initialize-PatronInstallerTemp $temp (Join-Path $fixture 'application')
  $preserved = Join-Path $temp 'existing-content.txt'
  [IO.File]::WriteAllText($preserved, 'preserve-existing-content')
  # Reprovisioning an already protected directory must not need SACL privileges.
  Initialize-PatronInstallerTemp $temp (Join-Path $fixture 'application')
  if ([IO.File]::ReadAllText($preserved) -ne 'preserve-existing-content' -or [IO.File]::ReadAllText((Join-Path $temp '.patron-installer-temp')) -ne "patron-installer-temp-v1`n") { throw 'Repeat provisioning changed marker or existing content.' }
  $private = Get-Acl -LiteralPath $temp
  $rules = @($private.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]))
  $expected = @([Security.Principal.WindowsIdentity]::GetCurrent().User.Value, 'S-1-5-18')
  if (-not $private.AreAccessRulesProtected -or $rules.Count -ne 2 -or @($rules | Where-Object {$_.IdentityReference.Value -notin $expected}).Count -ne 0) { throw 'Private DACL allowlist was not established.' }
  $foreign = Join-Path $fixture 'unrelated'
  New-Item -ItemType Directory -Path $foreign | Out-Null
  [IO.File]::WriteAllText((Join-Path $foreign '.patron-installer-temp'), 'unrelated-marker')
  $rejected = $false
  try { Initialize-PatronInstallerTemp $foreign (Join-Path $fixture 'application') } catch { $rejected = $true }
  if (-not $rejected -or [IO.File]::ReadAllText((Join-Path $foreign '.patron-installer-temp')) -ne 'unrelated-marker') { throw 'Unrelated marker was adopted or changed.' }
  $inside = Join-Path $fixture 'application\inside'
  $rejectedInside = $false
  try { Initialize-PatronInstallerTemp $inside ((Join-Path $fixture 'application')+'\') } catch { $rejectedInside = $true }
  if (-not $rejectedInside -or (Test-Path $inside)) { throw 'Trailing slash bypassed outside-application check.' }
  [pscustomobject]@{ExplicitForeignGrantRemoved=$true;OnlyCurrentUserAndSystem=$true;InheritanceDisabled=$true;RepeatProvisioningWithoutElevation=$true;UnknownMarkerRejectedUnchanged=$true;InsideApplicationRejected=$true} | ConvertTo-Json -Compress
} finally { Remove-Item -LiteralPath $fixture -Recurse -Force }
