function Set-PatronPrivateDirectoryAcl([string]$Directory) {
  $user = [Security.Principal.WindowsIdentity]::GetCurrent().User
  $system = [Security.Principal.SecurityIdentifier]::new('S-1-5-18')
  $acl = [Security.AccessControl.DirectorySecurity]::new()
  $acl.SetAccessRuleProtection($true, $false)
  foreach ($identity in @($user, $system)) {
    $rule = [Security.AccessControl.FileSystemAccessRule]::new($identity, [Security.AccessControl.FileSystemRights]::FullControl,
      [Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit', [Security.AccessControl.PropagationFlags]::None,
      [Security.AccessControl.AccessControlType]::Allow)
    $acl.AddAccessRule($rule)
  }
  # Persist only modified access rules. PowerShell Set-Acl can request SACL
  # privileges when reapplying a fresh descriptor to an already protected DACL.
  [IO.Directory]::SetAccessControl($Directory, $acl)
}

function Initialize-PatronInstallerTemp([string]$Directory, [string]$InstallRoot) {
  if (-not [IO.Path]::IsPathRooted($Directory)) { throw 'Absolute installer temp path is required.' }
  $target = [IO.Path]::GetFullPath($Directory).TrimEnd('\')
  $installation = [IO.Path]::GetFullPath($InstallRoot).TrimEnd('\')
  if ($target.Equals($installation,[StringComparison]::OrdinalIgnoreCase) -or $target.StartsWith($installation+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Installer temp must be outside the application.' }
  $marker = Join-Path $target '.patron-installer-temp'
  if (Test-Path -LiteralPath $target) {
    if ((Get-Item -LiteralPath $target -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Installer temp cannot be a reparse point.' }
    if (Test-Path -LiteralPath $marker) {
      if ([IO.File]::ReadAllText($marker) -ne "patron-installer-temp-v1`n") { throw 'Unrecognized installer temp marker.' }
    } elseif (@(Get-ChildItem -LiteralPath $target -Force).Count -gt 0) { throw 'Refusing to claim an unrelated nonempty temp directory.' }
  }
  New-Item -ItemType Directory -Force -Path $target | Out-Null
  Set-PatronPrivateDirectoryAcl $target
  [IO.File]::WriteAllText($marker, "patron-installer-temp-v1`n", [Text.UTF8Encoding]::new($false))
}
