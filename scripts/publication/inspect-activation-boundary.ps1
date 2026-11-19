# Read-only activation check for the published generation (#181): the SMB boundary that applies
# to this laptop and the security descriptor of a Jarvis publication pipe.
#
# Changes no host setting: no firewall, service, share, registry or task is modified. The only
# objects it creates are a temporary directory under %TEMP% with a synthetic publication root, a
# small holder script, and a temporary publication pipe held ~15 s by a Node child; all are removed,
# and the result says whether the cleanup was verified. No Jarvis data is read.
#
# Every mandatory observation is queried with errors enabled; a failed query makes its verdict
# "unknown" (never "closed"). By default only categories are printed; -IncludeRaw adds the SDDL and
# account names (owner's eyes only, do not paste into reviews).
#
# Usage (Windows PowerShell 5.1 or 7, normal user):
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\publication\inspect-activation-boundary.ps1 -NodeExe "C:\Program Files\nodejs\node.exe"
param(
  [Parameter(Mandatory = $true)][string]$NodeExe,
  [switch]$IncludeRaw
)
$ErrorActionPreference = "Stop"
Set-StrictMode -Version 3

$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$lockModule = Join-Path $repo "jarvis-core\src\publication\publication-lock.js"
if (-not (Test-Path -LiteralPath $lockModule)) { throw "publication-lock.js not found next to this script" }

function Observe([scriptblock]$block) {
  try { [pscustomobject]@{ ok = $true; value = (& $block) } } catch { [pscustomobject]@{ ok = $false; value = $null; error = $_.Exception.GetType().Name } }
}

# ---------------------------------------------------------------- SMB server boundary
$lanman = Observe { $s = Get-Service -Name LanmanServer -ErrorAction Stop; [pscustomobject]@{ status = [string]$s.Status; startType = [string]$s.StartType } }
$srv2 = Observe { [string](Get-Service -Name srv2 -ErrorAction Stop).Status }
$srvnet = Observe { [string](Get-Service -Name srvnet -ErrorAction Stop).Status }
$netbt = Observe { [string](Get-Service -Name NetBT -ErrorAction Stop).Status }
$listen = Observe { @(Get-NetTCPConnection -State Listen -ErrorAction Stop | Select-Object LocalPort, OwningProcess) }
$listen445 = if ($listen.ok) { @($listen.value | Where-Object { $_.LocalPort -eq 445 }).Count } else { $null }
$listen139 = if ($listen.ok) { @($listen.value | Where-Object { $_.LocalPort -eq 139 }).Count } else { $null }
$nullSession = Observe {
  $p = Get-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\LanmanServer\Parameters" -ErrorAction Stop
  $restrict = $p.PSObject.Properties["RestrictNullSessAccess"]
  $pipes = $p.PSObject.Properties["NullSessionPipes"]
  [pscustomobject]@{ restrictNullSessAccess = if ($restrict) { $restrict.Value } else { $null }; nullSessionPipes = if ($pipes) { @($pipes.Value | Where-Object { $_ }) } else { @() } }
}
# Auxiliary only: the firewall does not decide the verdict (ranges, Any and effective policy).
$profiles = Observe { @(Get-NetConnectionProfile -ErrorAction Stop | ForEach-Object { [string]$_.NetworkCategory }) }

$smbVerdict = "unknown"
if ($lanman.ok -and $srv2.ok -and $srvnet.ok -and $listen.ok) {
  $serverOff = $lanman.value.status -eq "Stopped" -and $lanman.value.startType -eq "Disabled" -and $srv2.value -eq "Stopped" -and $srvnet.value -eq "Stopped"
  if ($serverOff -and $listen445 -eq 0) {
    # TCP 139 may still be held by NetBT; without the SMB server component nothing serves SMB there.
    $smbVerdict = "closed_no_smb_server"
  } elseif ($listen445 -gt 0 -or $lanman.value.status -eq "Running") {
    $smbVerdict = "smb_server_running"
  }
}

# ---------------------------------------------------------------- pipe security descriptor
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class JarvisPipeAcl {
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr sa, uint disposition, uint flags, IntPtr template);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool CloseHandle(IntPtr handle);
  [DllImport("advapi32.dll", SetLastError = true)]
  static extern uint GetSecurityInfo(IntPtr handle, int type, uint info, out IntPtr owner, out IntPtr group, out IntPtr dacl, out IntPtr sacl, out IntPtr sd);
  [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern bool ConvertSecurityDescriptorToStringSecurityDescriptorW(IntPtr sd, uint revision, uint info, out IntPtr text, out uint length);
  [DllImport("kernel32.dll")]
  static extern IntPtr LocalFree(IntPtr mem);
  public static string Sddl(string pipe) {
    IntPtr h = CreateFileW(pipe, 0x00020000 /* READ_CONTROL */, 3, IntPtr.Zero, 3 /* OPEN_EXISTING */, 0, IntPtr.Zero);
    if (h == new IntPtr(-1)) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    try {
      IntPtr o, g, d, s, sd;
      uint rc = GetSecurityInfo(h, 6 /* SE_KERNEL_OBJECT */, 0x5 /* OWNER|DACL */, out o, out g, out d, out s, out sd);
      if (rc != 0) throw new System.ComponentModel.Win32Exception((int)rc);
      try {
        IntPtr text; uint len;
        if (!ConvertSecurityDescriptorToStringSecurityDescriptorW(sd, 1, 0x5, out text, out len)) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
        try { return Marshal.PtrToStringUni(text); } finally { LocalFree(text); }
      } finally { LocalFree(sd); }
    } finally { CloseHandle(h); }
  }
}
"@

function UnsignedMask($ace) { [BitConverter]::ToUInt32([BitConverter]::GetBytes([int]$ace.AccessMask), 0) }

$pipe = [pscustomobject]@{ verdict = "unknown" }
$cleanup = "not_attempted"
$tempRoot = $null
$holder = $null
try {
  $tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("jarvis-acl-check-" + [guid]::NewGuid().ToString("N").Substring(0, 12))
  New-Item -ItemType Directory -Path $tempRoot | Out-Null
  $endpointFile = Join-Path $tempRoot "endpoint.txt"
  $holderFile = Join-Path $tempRoot "holder.mjs"
  Set-Content -LiteralPath $holderFile -Encoding UTF8 -Value @"
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
const [moduleFile, root, out] = process.argv.slice(2);
const { publicationLockName, acquirePublicationLock } = await import(pathToFileURL(moduleFile).href);
const { endpoint } = publicationLockName(root);
const lock = await acquirePublicationLock(endpoint, { deadlineAt: Date.now() + 2000 });
if (lock.status !== 'acquired') { fs.writeFileSync(out, 'FAILED ' + lock.status); process.exit(2); }
fs.writeFileSync(out, endpoint);
setTimeout(async () => { await lock.release(); process.exit(0); }, 15000);
"@
  $holder = Start-Process -FilePath $NodeExe -ArgumentList @("`"$holderFile`"", "`"$lockModule`"", "`"$tempRoot`"", "`"$endpointFile`"") -PassThru -WindowStyle Hidden
  $deadline = (Get-Date).AddSeconds(10)
  while (-not (Test-Path -LiteralPath $endpointFile) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 100 }
  $endpoint = if (Test-Path -LiteralPath $endpointFile) { (Get-Content -LiteralPath $endpointFile -Raw).Trim() } else { "FAILED timeout" }
  if ($endpoint.StartsWith("FAILED")) { throw "holder failed" }
  $sddl = [JarvisPipeAcl]::Sddl($endpoint)
  $raw = New-Object System.Security.AccessControl.RawSecurityDescriptor($sddl)
  $me = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  # Closed set of the expected form; anything else is "unknown".
  $expected = @{
    "S-1-5-18" = @{ category = "system"; mask = 0x001F01FF }
    "S-1-5-32-544" = @{ category = "administrators"; mask = 0x001F01FF }
    $me = @{ category = "current_user"; mask = 0x001F01FF }
    "S-1-1-0" = @{ category = "everyone"; mask = 0x00120089 }
    "S-1-5-7" = @{ category = "anonymous"; mask = 0x00120089 }
  }
  $seen = @{}
  $shape = "expected"
  if ($null -eq $raw.DiscretionaryAcl) { $shape = "null_dacl" }
  elseif ($raw.DiscretionaryAcl.Count -eq 0) { $shape = "empty_dacl" }
  else {
    foreach ($ace in $raw.DiscretionaryAcl) {
      $sid = $ace.SecurityIdentifier.Value
      if ([string]$ace.AceType -ne "AccessAllowed" -or [int]$ace.AceFlags -ne 0 -or -not $expected.ContainsKey($sid) -or $seen.ContainsKey($sid)) { $shape = "unexpected_ace"; break }
      if ((UnsignedMask $ace) -ne [uint32]$expected[$sid].mask) { $shape = "unexpected_mask"; break }
      $seen[$sid] = $true
    }
    if ($shape -eq "expected" -and $seen.Count -ne $expected.Count) { $shape = "missing_ace" }
  }
  $pipe = [pscustomobject]@{
    verdict = $(if ($shape -eq "expected") { "instances_only_system_admins_current_user" } else { "unknown" })
    daclShape = $shape
    ownerIsCurrentUser = ($raw.Owner.Value -eq $me)
    # 0x001F01FF includes FILE_CREATE_PIPE_INSTANCE (0x4); 0x00120089 is read-only (no 0x2/0x4).
    instanceCreators = @("system", "administrators", "current_user")
    readOnly = @("everyone", "anonymous")
  }
  if ($IncludeRaw) { $pipe | Add-Member -NotePropertyName sddl -NotePropertyValue $sddl }
} catch {
  $pipe = [pscustomobject]@{ verdict = "unknown"; error = $_.Exception.GetType().Name }
} finally {
  if ($holder) {
    if (-not $holder.WaitForExit(20000)) { try { $holder.Kill() } catch {} }
  }
  if ($tempRoot -and (Test-Path -LiteralPath $tempRoot)) {
    $tempBase = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
    if ([System.IO.Path]::GetFullPath($tempRoot).StartsWith($tempBase) -and (Split-Path -Leaf $tempRoot) -like "jarvis-acl-check-*") {
      try { Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction Stop } catch {}
      $cleanup = $(if (Test-Path -LiteralPath $tempRoot) { "failed" } else { "verified" })
    } else {
      $cleanup = "refused_unexpected_path"
    }
  } elseif ($tempRoot) {
    $cleanup = "verified"
  }
}

$result = [pscustomobject]@{
  version = "jarvis-publication-activation-boundary-v2"
  smb = [pscustomobject]@{
    verdict = $smbVerdict
    lanmanServer = $(if ($lanman.ok) { $lanman.value } else { "unknown" })
    srv2 = $(if ($srv2.ok) { $srv2.value } else { "unknown" })
    srvnet = $(if ($srvnet.ok) { $srvnet.value } else { "unknown" })
    netbt = $(if ($netbt.ok) { $netbt.value } else { "unknown" })
    listenersTcp445 = $(if ($listen.ok) { $listen445 } else { "unknown" })
    listenersTcp139 = $(if ($listen.ok) { $listen139 } else { "unknown" })
    nullSession = $(if ($nullSession.ok) { $nullSession.value } else { "unknown" })
    networkProfilesAuxiliary = $(if ($profiles.ok) { $profiles.value } else { "unknown" })
  }
  pipe = $pipe
  cleanup = $cleanup
}
if ($IncludeRaw) { $result | Add-Member -NotePropertyName user -NotePropertyValue ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) }
$result | ConvertTo-Json -Depth 6
