# One-shot workflow entrypoint. Only the fixed synthetic task is installed.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

if ($env:OS -cne 'Windows_NT' -or $env:GITHUB_ACTIONS -cne 'true' -or
    $env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or $env:GITHUB_EVENT_NAME -cne 'push' -or
    $env:GITHUB_REF -cne 'refs/heads/codex/acq2b-natural-tick-proof-exact-absence' -or $env:GITHUB_RUN_ATTEMPT -cne '1' -or
    $env:JARVIS_OPERATION_MODE -cne 'halt' -or $env:JARVIS_ALLOW_NETWORK -cne 'false') {
    throw 'acq2b_hosted_tick_not_admitted'
}

$manager = Join-Path $PSScriptRoot 'manage-synthetic-task.ps1'
$observer = Join-Path $PSScriptRoot 'observe-natural-tick.ps1'
. (Join-Path $PSScriptRoot 'scheduler-history-preflight.ps1')

function Test-ExactTaskAbsent {
    # Query the same local CIM class with two fixed keys. A successful empty
    # result establishes absence. Provider errors still stop the proof.
    $task = @(Get-CimInstance -Namespace 'Root/Microsoft/Windows/TaskScheduler' -ClassName 'MSFT_ScheduledTask' `
        -Filter "TaskName = 'Jarvis ACQ2B Synthetic Lifecycle' AND TaskPath = '\\'" -ErrorAction Stop)
    return $task.Count -eq 0
}

$result = [ordered]@{
    status = 'inconclusive'
    reason = 'preflight_unavailable'
    history = 'unchecked'
    receiptBinding = 'unknown'
    cleanup = 'not_installed'
}
$pin = $null

try {
    # Enable only the Task Scheduler Operational channel when it is off, then
    # re-read it; any failed step stops here, before the task is installed.
    $history = Invoke-Acq2bSchedulerHistoryPreflight
    $result.history = $history.reason
    if ($history.status -cne 'ready') {
        $result.reason = $history.reason
        throw 'acq2b_history_required'
    }

    # Keep registration and pinning away from the next local five-minute boundary.
    $now = [datetime]::Now
    $lead = 300 - ($now.TimeOfDay.TotalSeconds % 300)
    if ($lead -lt 30) { Start-Sleep -Milliseconds ([int][Math]::Ceiling(($lead + 2) * 1000)) }

    $result.reason = 'task_lookup_unavailable'
    if (!(Test-ExactTaskAbsent)) {
        $result.reason = 'task_already_exists'
        throw 'acq2b_task_already_exists'
    }
    $result.reason = 'fixture_preflight_unavailable'
    if (![IO.Path]::IsPathRooted($env:TEMP)) { throw 'acq2b_hosted_temp_unavailable' }
    $fixture = Join-Path $env:TEMP 'jarvis-acq2b-default'
    if ((Test-Path -LiteralPath $fixture) -or (Test-Path -LiteralPath ($fixture + '.retiring'))) {
        $result.reason = 'fixture_already_exists'
        throw 'acq2b_fresh_fixture_required'
    }

    $result.reason = 'install_unconfirmed'
    $result.cleanup = 'install_unconfirmed'
    $install = & $manager -Mode Install -IntervalMinutes 5 | ConvertFrom-Json
    if ($install.status -cne 'installed') { throw 'acq2b_install_not_owned' }
    $result.reason = 'pin_unconfirmed'
    $result.cleanup = 'ownership_unconfirmed'
    $pin = & $manager -Mode InspectForObservation | ConvertFrom-Json
    if ($pin.status -cne 'verified' -or $pin.taskXmlSha256 -cnotmatch '^[0-9a-f]{64}$') {
        $pin = $null
        throw 'acq2b_pin_not_verified'
    }

    $result.reason = 'observer_unavailable'
    $global:LASTEXITCODE = 0
    $evidenceJson = & $observer -Observe -ExpectedTaskXmlSha256 $pin.taskXmlSha256
    $observerExit = $LASTEXITCODE
    $evidence = $evidenceJson | ConvertFrom-Json
    if ($evidence.version -cne 'acq2b-natural-tick-observation-v1') { throw 'acq2b_evidence_invalid' }
    if ($evidence.status -ceq 'inconclusive') {
        $result.reason = $evidence.reason
    } elseif ($observerExit -eq 0 -and
        $evidence.status -ceq 'observed' -and $evidence.reason -ceq 'none' -and
        $evidence.receiptBinding -ceq 'isolated_window_only') {
        $result.status = 'observed'
        $result.reason = 'none'
        $result.receiptBinding = 'isolated_window_only'
    }
} catch {
    # Keep raw scheduler errors and machine details out of the workflow receipt.
} finally {
    if ($null -ne $pin) {
        $result.cleanup = 'unconfirmed'
        try {
            $fresh = & $manager -Mode InspectForObservation | ConvertFrom-Json
            if ($fresh.status -cne 'verified' -or $fresh.taskXmlSha256 -cne $pin.taskXmlSha256) {
                throw 'acq2b_cleanup_ownership_unconfirmed'
            }
            $removed = & $manager -Mode Remove -IntervalMinutes 5 | ConvertFrom-Json
            if ($removed.status -cne 'removed' -or $removed.syntheticFixtureAbsent -ne $true) {
                throw 'acq2b_cleanup_unconfirmed'
            }
            if (!(Test-ExactTaskAbsent)) { throw 'acq2b_cleanup_task_still_present' }
            $result.cleanup = 'removed'
        } catch {
            # No force removal or retry. The GitHub-hosted runner is disposable.
        }
    }
}

$result | ConvertTo-Json -Compress
if ($result.status -cne 'observed' -or $result.cleanup -cne 'removed') { exit 1 }
