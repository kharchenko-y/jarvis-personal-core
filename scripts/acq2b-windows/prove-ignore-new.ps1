# CI-only provider-free Windows Task Scheduler duplicate trigger proof.
# Touches ONLY the exact ACQ-2B synthetic task. No production task actions.
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'acq2b_ci_only'
}
if ($env:JARVIS_OPERATION_MODE -ne 'halt' -or $env:JARVIS_ALLOW_NETWORK -ne 'false') {
    throw 'acq2b_unsafe_environment'
}
$taskName='Jarvis ACQ2B Synthetic Lifecycle'
$taskPath='\'
$repoRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$worker=[IO.Path]::GetFullPath((Join-Path $repoRoot 'jarvis-core\src\cli\scheduled-acquisition-windows-worker.js'))
$root=Join-Path $env:TEMP 'jarvis-acq2b-default'
$manage=Join-Path $PSScriptRoot 'manage-synthetic-task.ps1'
$verified = & $manage -Mode Inspect | ConvertFrom-Json
if ($null -eq $verified -or $verified.status -ne 'verified') { throw 'acq2b_task_not_verified' }
if (-not (Test-Path -LiteralPath $root)) { [void](New-Item -ItemType Directory -Path $root -Force) }
function Get-Receipts {
    return @(Get-ChildItem -LiteralPath $root -Filter 'receipt-*.json' -File -ErrorAction SilentlyContinue)
}
$before=@(Get-Receipts).Count
Start-ScheduledTask -TaskName $taskName -TaskPath $taskPath
$lock=Join-Path $root 'scheduler-journal.json.scheduler-lock'
$ready=$false
for ($i=0;$i -lt 100;$i++) {
    if ((Test-Path -LiteralPath $lock) -and
      [string](Get-ScheduledTask -TaskName $taskName -TaskPath $taskPath).State -eq 'Running') {
        $ready=$true;break
    }
    Start-Sleep -Milliseconds 100
}
# Failure-only CI-R1 evidence: exact CI-owned task, fixed fields, no paths,
# arbitrary PowerShell errors, environment, worker output or fixture contents.
# This is a snapshot, NOT a task-instance/PID or proven natural-exit witness.
function Write-CiR1IgnoreNewFailureEvidence {
    $state='unavailable'
    $identityVerified=$false
    $lastResult=$null
    $lastRunUnixMs=$null
    $nextRunUnixMs=$null
    $activeCount=$null
    $lockPresent=$null
    $lifecycleGuardPresent=$null
    $unknownEntryCount=$null
    $receiptCount=$null
    try {
        # Inspect is read-only and verifies the fixed synthetic action/principal.
        # Suppress its raw error output: failed identity remains UNVERIFIED.
        $check=@(& $manage -Mode Inspect 2>$null | ConvertFrom-Json)
        $identityVerified=($check.Count -eq 1 -and $check[0].status -eq 'verified')
    } catch { $identityVerified=$false }
    if ($identityVerified) { try {
        $task=Get-ScheduledTask -TaskName $taskName -TaskPath $taskPath -ErrorAction Stop
        $info=$task | Get-ScheduledTaskInfo -ErrorAction Stop
        $observedState=[string]$task.State
        if (@('Ready','Running','Queued','Disabled') -ccontains $observedState) {
            $state=$observedState
        } else { $state='other' }
        $lastResult=[int]$info.LastTaskResult
        $lastRunUnixMs=([DateTimeOffset]$info.LastRunTime).ToUnixTimeMilliseconds()
        $nextRunUnixMs=([DateTimeOffset]$info.NextRunTime).ToUnixTimeMilliseconds()
    } catch { $state='unavailable' } }
    try {
        $entries=@(Get-ChildItem -LiteralPath $root -Force -ErrorAction Stop)
        $receiptCount=@($entries | Where-Object { $_.Name -cmatch '^receipt-acq2b-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.json$' }).Count
        $activeCount=@($entries | Where-Object { $_.Name -cmatch '^active-acq2b-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.json$' }).Count
        $unknownEntryCount=@($entries | Where-Object {
            $_.Name -notmatch '^(active-acq2b-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.json|receipt-acq2b-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.json|scheduler-journal\.json|scheduler-journal\.json\.(scheduler-lock|mutation-lock|write-lock)|\.lifecycle-guard)$'
        }).Count
        $lockPresent=[bool](Test-Path -LiteralPath $lock)
        $lifecycleGuardPresent=[bool](Test-Path -LiteralPath (Join-Path $root '.lifecycle-guard'))
    } catch { }
    $diagnostic=[ordered]@{
        version='ci-r1-ignore-new-failure-v1'
        taskIdentityVerifiedAtFailure=$identityVerified
        taskState=$state
        lastTaskResult=$lastResult
        lastRunUnixMs=$lastRunUnixMs
        nextRunUnixMs=$nextRunUnixMs
        fixtureObservation='caller_temp_only'
        schedulerLockPresent=$lockPresent
        activeMarkerCount=$activeCount
        receiptCount=$receiptCount
        lifecycleGuardPresent=$lifecycleGuardPresent
        unexpectedEntryCount=$unknownEntryCount
        errorCode='acq2b_scheduled_worker_not_active'
    }
    try {
        [Console]::Error.WriteLine('CI_R1_IGNORE_NEW_FAILURE '+($diagnostic | ConvertTo-Json -Compress -Depth 3))
    } catch { }
}
if (-not $ready) {
    Write-CiR1IgnoreNewFailureEvidence
    throw 'acq2b_scheduled_worker_not_active'
}
# Windows IgnoreNew must prevent another OS task instance.
Start-ScheduledTask -TaskName $taskName -TaskPath $taskPath
# ACQ-2A must separately reject a manual/alternate wake during scheduled dispatch.
$manualOut=& (Get-Command node.exe -ErrorAction Stop).Source $worker --fixture-root $root --mode due
if ($LASTEXITCODE -ne 0) { throw 'acq2b_manual_loser_failed' }
$manual=$manualOut | ConvertFrom-Json
if ($manual.executorCalls -ne 0) { throw 'acq2b_manual_duplicate_dispatched' }
$done=$false
for ($i=0;$i -lt 160;$i++) {
    if ([string](Get-ScheduledTask -TaskName $taskName -TaskPath $taskPath).State -ne 'Running' -and
        -not (Test-Path -LiteralPath $lock)) {
      $done=$true;break
    }
    Start-Sleep -Milliseconds 100
}
if (-not $done) { throw 'acq2b_synthetic_task_still_running' }
$after=@(Get-Receipts)
$new=$after | Sort-Object LastWriteTime -Descending | Select-Object -First ($after.Count-$before)
$newReceipts=@($new | ForEach-Object { Get-Content -LiteralPath $_.FullName -Raw | ConvertFrom-Json })
$admitted=@($newReceipts | Where-Object { $_.executorCalls -eq 1 })
if ($after.Count-$before -ne 2 -or $admitted.Count -ne 1) {
    throw 'acq2b_os_duplicate_or_burst_detected'
}
[ordered]@{
 version='acq2b-ignore-new-proof-v1'
 status='verified'
 taskName=$taskName
 scheduledDispatches=1
 manualLoserDispatches=0
 receiptsCreated=2
 providerCalls=0
 productionTasksTouched=0
} | ConvertTo-Json -Compress
