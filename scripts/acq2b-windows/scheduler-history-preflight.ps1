# ACQ2B_HOSTED_HISTORY_PREFLIGHT_01: Task Scheduler history must be on before
# the synthetic task is installed. Dot-sourced by run-hosted-natural-tick-proof.ps1
# after its disposable GitHub-hosted admission check. Touches exactly one
# channel, Microsoft-Windows-TaskScheduler/Operational, and only to enable it
# when it is off: one attempt, exit code checked, state re-read; never a retry,
# never another log, never a disable. Any doubt refuses before installation.

$script:Acq2bHistoryLogName = 'Microsoft-Windows-TaskScheduler/Operational'

# Returns exactly $true or $false; anything else is unreadable.
function Read-Acq2bHistoryEnabled {
    $log = Get-WinEvent -ListLog $script:Acq2bHistoryLogName -ErrorAction Stop
    $value = $log.IsEnabled
    if ($value -isnot [bool]) { throw 'acq2b_history_state_unreadable' }
    return $value
}

# One wevtutil call from the system directory; returns its exit code.
# Output is discarded so no machine details reach the workflow receipt.
function Invoke-Acq2bHistoryEnableCommand {
    $ErrorActionPreference = 'Continue'
    $exe = Join-Path ([Environment]::SystemDirectory) 'wevtutil.exe'
    $global:LASTEXITCODE = -1
    & $exe 'set-log' $script:Acq2bHistoryLogName '/enabled:true' 2>&1 | Out-Null
    return $LASTEXITCODE
}

function Invoke-Acq2bSchedulerHistoryPreflight {
    $out = [ordered]@{ status = 'refused'; reason = 'scheduler_history_unreadable'; enableAttempted = $false }
    try { $before = Read-Acq2bHistoryEnabled } catch { return [pscustomobject]$out }
    if ($before -eq $true) {
        $out.status = 'ready'; $out.reason = 'history_already_enabled'
        return [pscustomobject]$out
    }
    $out.enableAttempted = $true
    $out.reason = 'scheduler_history_enable_failed'
    try { $code = Invoke-Acq2bHistoryEnableCommand } catch { return [pscustomobject]$out }
    if ($code -isnot [int] -or $code -ne 0) { return [pscustomobject]$out }
    $out.reason = 'scheduler_history_unreadable'
    try { $after = Read-Acq2bHistoryEnabled } catch { return [pscustomobject]$out }
    if ($after -ne $true) {
        $out.reason = 'scheduler_history_still_disabled'
        return [pscustomobject]$out
    }
    $out.status = 'ready'; $out.reason = 'history_enabled_by_preflight'
    return [pscustomobject]$out
}
