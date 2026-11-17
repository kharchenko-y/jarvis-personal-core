# Read-only activation check for the published generation (#181): the SMB boundary that applies
# to this laptop and the effective security descriptor of a Jarvis publication pipe.
#
# Changes nothing: no firewall, service, share, registry or task is modified. The only object it
# creates is a temporary publication pipe for a synthetic root under %TEMP% (held ~15 s by a Node
# child, then released) and that temporary directory, which it removes. No Jarvis data is read.
#
# Usage (Windows PowerShell 5.1 or 7, normal user):
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\publication\inspect-activation-boundary.ps1 -NodeExe "C:\Program Files\nodejs\node.exe"
# Output: one JSON object on stdout.
param(
  [Parameter(Mandatory = $true)][string]$NodeExe
)
$ErrorActionPreference = "Stop"
Set-StrictMode -Version 3

$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$lockModule = Join-Path $repo "jarvis-core\src\publication\publication-lock.js"
if (-not (Test-Path -LiteralPath $lockModule)) { throw "publication-lock.js not found next to this script" }

function Try-Get([scriptblock]$block) {
  try { & $block } catch { [pscustomobject]@{ error = $_.Exception.GetType().Name } }
}

# ---------------------------------------------------------------- SMB boundary (read-only)
$server = Try-Get { Get-Service -Name LanmanServer | Select-Object Status, StartType }
$profiles = Try-Get { @(Get-NetConnectionProfile | ForEach-Object { [pscustomobject]@{ interface = $_.InterfaceAlias; category = [string]$_.NetworkCategory } }) }
$firewall = Try-Get { @(Get-NetFirewallProfile | ForEach-Object { [pscustomobject]@{ profile = $_.Name; enabled = [string]$_.Enabled; defaultInbound = [string]$_.DefaultInboundAction } }) }
$smbRules = Try-Get {
  @(Get-NetFirewallPortFilter -Protocol TCP | Where-Object { @($_.LocalPort) -contains "445" } | Get-NetFirewallRule |
    Where-Object { $_.Enabled -eq "True" -and $_.Direction -eq "Inbound" } |
    ForEach-Object {
      $addr = $_ | Get-NetFirewallAddressFilter
      [pscustomobject]@{ action = [string]$_.Action; profile = [string]$_.Profile; remoteAddress = (@($addr.RemoteAddress) -join ",") }
    })
}
$listen = Try-Get { @(Get-NetTCPConnection -LocalPort 445 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { $_.LocalAddress } | Sort-Object -Unique) }
$nullSession = Try-Get {
  $p = Get-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\LanmanServer\Parameters" -ErrorAction Stop
  $restrict = $p.PSObject.Properties["RestrictNullSessAccess"]
  $pipes = $p.PSObject.Properties["NullSessionPipes"]
  [pscustomobject]@{
    restrictNullSessAccess = if ($restrict) { $restrict.Value } else { $null }
    nullSessionPipes = if ($pipes) { @($pipes.Value) } else { @() }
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

$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("jarvis-acl-check-" + [guid]::NewGuid().ToString("N").Substring(0, 12))
New-Item -ItemType Directory -Path $tempRoot | Out-Null
$endpointFile = Join-Path $tempRoot "endpoint.txt"
$holderJs = @"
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
$holderFile = Join-Path $tempRoot "holder.mjs"
Set-Content -LiteralPath $holderFile -Value $holderJs -Encoding UTF8
$pipe = $null
try {
  $holder = Start-Process -FilePath $NodeExe -ArgumentList @("`"$holderFile`"", "`"$lockModule`"", "`"$tempRoot`"", "`"$endpointFile`"") -PassThru -WindowStyle Hidden
  $deadline = (Get-Date).AddSeconds(10)
  while (-not (Test-Path -LiteralPath $endpointFile) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 100 }
  $endpoint = if (Test-Path -LiteralPath $endpointFile) { (Get-Content -LiteralPath $endpointFile -Raw).Trim() } else { "FAILED timeout" }
  if ($endpoint.StartsWith("FAILED")) { throw "holder: $endpoint" }
  $sddl = [JarvisPipeAcl]::Sddl($endpoint)
  $raw = New-Object System.Security.AccessControl.RawSecurityDescriptor($sddl)
  $aces = foreach ($ace in $raw.DiscretionaryAcl) {
    $name = try { $ace.SecurityIdentifier.Translate([System.Security.Principal.NTAccount]).Value } catch { $ace.SecurityIdentifier.Value }
    $mask = [uint32]$ace.AccessMask
    [pscustomobject]@{
      principal = $name
      type = [string]$ace.AceType
      mask = ("0x{0:X8}" -f $mask)
      canConnectRead = (($mask -band 0x1) -ne 0) -or (($mask -band 0x80000000) -ne 0) -or (($mask -band 0x10000000) -ne 0)
      canWrite = (($mask -band 0x2) -ne 0) -or (($mask -band 0x40000000) -ne 0) -or (($mask -band 0x10000000) -ne 0)
      canCreateInstance = (($mask -band 0x4) -ne 0) -or (($mask -band 0x40000000) -ne 0) -or (($mask -band 0x10000000) -ne 0)
    }
  }
  $ownerName = try { $raw.Owner.Translate([System.Security.Principal.NTAccount]).Value } catch { $raw.Owner.Value }
  $pipe = [pscustomobject]@{ nameShape = ($endpoint -replace "[0-9a-f]{32}$", "<32 hex>"); owner = $ownerName; sddl = $sddl; aces = @($aces) }
  if ($holder -and -not $holder.HasExited) { $holder.WaitForExit(20000) | Out-Null }
} catch {
  $pipe = [pscustomobject]@{ error = $_.Exception.Message }
} finally {
  Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
}

[pscustomobject]@{
  version = "jarvis-publication-activation-boundary-v1"
  user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  smb = [pscustomobject]@{
    lanmanServer = $server
    networkProfiles = $profiles
    firewallProfiles = $firewall
    inboundRulesTcp445 = $smbRules
    listeningOn445 = $listen
    nullSession = $nullSession
  }
  pipe = $pipe
} | ConvertTo-Json -Depth 6
