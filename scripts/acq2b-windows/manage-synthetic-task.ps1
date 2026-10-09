param(
    [Parameter(Mandatory=$true)]
    [ValidateSet('Install','Inspect','Update','Remove')]
    [string]$Mode,
    [ValidateRange(1,60)]
    [int]$IntervalMinutes = 5,
    [ValidateRange(0,60)]
    [int]$ExpectedCurrentIntervalMinutes = 0
)
# ACQ-2B ONLY. NEVER manage any existing production Scheduled Task.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$taskName = 'Jarvis ACQ2B Synthetic Lifecycle'
$description = 'Jarvis ACQ2B provider-free synthetic lifecycle v1; no production acquisition'
$taskPath = '\'
# Indefinite daily recurrence with a fresh repetition window every day.
$startBoundary = '2020-01-01T00:00:00'
# Installed Windows Task Scheduler XML stores StartBoundary with the local
# timezone offset. Bind that offset exactly at the fixed historical anchor date
# (including DST rules), not to an arbitrary UTC or zone-bearing timestamp.
$fixedAnchor = [datetime]::ParseExact($startBoundary, 'yyyy-MM-ddTHH:mm:ss', [Globalization.CultureInfo]::InvariantCulture)
$anchorOffset = [TimeZoneInfo]::Local.GetUtcOffset($fixedAnchor)
$expectedStartBoundary = ([DateTimeOffset]::new($fixedAnchor, $anchorOffset)).ToString(
    'yyyy-MM-ddTHH:mm:sszzz', [Globalization.CultureInfo]::InvariantCulture)
$repetitionDuration = 'P1D'
$expectedCurrentInterval = if ($ExpectedCurrentIntervalMinutes -eq 0) { $IntervalMinutes } else { $ExpectedCurrentIntervalMinutes }
$repoRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$entrypoint = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'launch-contained.ps1'))
$powershell = [IO.Path]::GetFullPath((Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'))
if (-not (Test-Path -LiteralPath $entrypoint -PathType Leaf)) { throw 'acq2b_entrypoint_missing' }
if ($entrypoint.Contains('"') -or $repoRoot.Contains('"')) { throw 'acq2b_path_invalid' }
$actionArguments = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + $entrypoint + '"'
$currentSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
if (-not $currentSid.StartsWith('S-1-5-21-')) { throw 'acq2b_interactive_user_required' }
if ($env:JARVIS_OPERATION_MODE -ne 'halt' -or $env:JARVIS_ALLOW_NETWORK -ne 'false') {
    throw 'acq2b_unsafe_environment'
}
foreach ($name in @('VU_MOODLE_TOKEN','GMAIL_ACCESS_TOKEN','GMAIL_REFRESH_TOKEN',
    'GMAIL_READONLY_REFRESH_TOKEN','GMAIL_OAUTH_CLIENT_ID','GMAIL_OAUTH_CLIENT_SECRET',
    'GOOGLE_GMAIL_REFRESH_TOKEN','GOOGLE_CALENDAR_REFRESH_TOKEN',
    'JARVIS_EXTERNAL_WRITE_AUTHORIZED','JARVIS_ALLOW_WRITES','JARVIS_ALLOW_EXTERNAL_WRITES')) {
    if ([Environment]::GetEnvironmentVariable($name, 'Process') -ne $null) { throw 'acq2b_forbidden_environment' }
}

function Get-ExactTask {
    $result = @(Get-ScheduledTask -TaskName $taskName -TaskPath $taskPath -ErrorAction SilentlyContinue)
    if ($result.Count -gt 1) { throw 'acq2b_task_ambiguous' }
    if ($result.Count -eq 0) { return $null }
    return $result[0]
}
function Assert-SafeTask($task, [int]$expectedIntervalMinutes) {
    if ($null -eq $task) { throw 'acq2b_task_missing' }
    if ($task.TaskName -cne $taskName -or $task.TaskPath -ne $taskPath) { throw 'acq2b_task_identity_mismatch' }
    if ($task.Description -cne $description) { throw 'acq2b_task_provenance_mismatch' }
    if ($task.Actions.Count -ne 1 -or $task.Triggers.Count -ne 1) { throw 'acq2b_extra_action_or_trigger' }
    $action = $task.Actions[0]
    if ($action.Execute -ine $powershell -or $action.Arguments -cne $actionArguments -or
        $action.WorkingDirectory -ine $repoRoot) {
        throw 'acq2b_task_action_mismatch'
    }
    $actualUserId = [string]$task.Principal.UserId
    $actualSid = $actualUserId
    if ($actualUserId -notmatch '^S-1-[0-9-]+$') {
        try {
            $actualSid = (New-Object Security.Principal.NTAccount($actualUserId)).Translate(
                [Security.Principal.SecurityIdentifier]).Value
        } catch {
            throw 'acq2b_task_principal_user_unresolved'
        }
    }
    if ($actualSid -ne $currentSid) { throw 'acq2b_task_principal_user_mismatch' }
    if ([string]$task.Principal.LogonType -ne 'Interactive') {
        throw 'acq2b_task_principal_logon_mismatch'
    }
    if ([string]$task.Principal.RunLevel -notin @('Limited','LeastPrivilege')) {
        throw 'acq2b_task_principal_runlevel_mismatch'
    }
    $settings = $task.Settings
    if ([string]$settings.MultipleInstances -ne 'IgnoreNew' -or
        $settings.StartWhenAvailable -ne $true -or
        $settings.WakeToRun -ne $false -or
        $settings.RunOnlyIfIdle -ne $false -or
        $settings.DisallowStartIfOnBatteries -ne $false -or
        $settings.StopIfGoingOnBatteries -ne $false -or
        $settings.RestartCount -ne 0) {
        throw 'acq2b_task_settings_mismatch'
    }
    $limit = [string]$settings.ExecutionTimeLimit
    if ($limit -ne 'PT2M' -and $limit -ne '00:02:00') { throw 'acq2b_task_runtime_mismatch' }
    $trigger = $task.Triggers[0]
    if ($null -eq $trigger.CimClass -or
        $trigger.CimClass.CimClassName -cne 'MSFT_TaskDailyTrigger' -or
        [int]$trigger.DaysInterval -ne 1) {
        throw 'acq2b_task_trigger_type_mismatch'
    }
    $startMatches = [string]$trigger.StartBoundary -ceq $expectedStartBoundary
    $noEndBoundary = [string]::IsNullOrEmpty([string]$trigger.EndBoundary)
    $enabledMatches = $trigger.Enabled -eq $true
    if (-not $startMatches -or -not $noEndBoundary -or -not $enabledMatches) {
        # Diagnostics contain only synthetic scheduling metadata, never tasks'
        # action details, provider data, credentials, or external identities.
        throw ("acq2b_task_trigger_lifetime_mismatch:startEquals={0};noEnd={1};enabled={2};start={3}" -f
            $startMatches, $noEndBoundary, $enabledMatches, [string]$trigger.StartBoundary)
    }
    if ($null -eq $trigger.Repetition) { throw 'acq2b_task_repetition_missing' }
    $repetition = $trigger.Repetition
    try {
        $actualInterval = [Xml.XmlConvert]::ToTimeSpan([string]$repetition.Interval)
        $actualDuration = [Xml.XmlConvert]::ToTimeSpan([string]$repetition.Duration)
    } catch {
        throw 'acq2b_task_repetition_invalid'
    }
    if ($actualInterval -ne (New-TimeSpan -Minutes $expectedIntervalMinutes) -or
        $actualDuration -ne (New-TimeSpan -Days 1) -or
        $repetition.StopAtDurationEnd -ne $false) {
        throw 'acq2b_task_repetition_mismatch'
    }
    $randomDelay = [string]$trigger.RandomDelay
    if (-not [string]::IsNullOrEmpty($randomDelay)) {
        try {
            if ([Xml.XmlConvert]::ToTimeSpan($randomDelay) -ne [TimeSpan]::Zero) {
                throw 'acq2b_task_random_delay_mismatch'
            }
        } catch {
            throw 'acq2b_task_random_delay_mismatch'
        }
    }
    if ($task.Settings.Enabled -ne $true) { throw 'acq2b_task_disabled' }
}
function New-ClosedTask {
    $action = New-ScheduledTaskAction -Execute $powershell -Argument $actionArguments -WorkingDirectory $repoRoot
    # Each daily trigger renews its 24h repetition pattern. No end boundary.
    $anchor = [datetime]::ParseExact($startBoundary, 'yyyy-MM-ddTHH:mm:ss', [Globalization.CultureInfo]::InvariantCulture)
    $trigger = New-ScheduledTaskTrigger -Daily -At $anchor -DaysInterval 1
    # Daily triggers have no populated Repetition object until an explicit CIM
    # repetition pattern is attached. Create it client-side (no task mutation).
    $pattern = New-CimInstance -Namespace 'Root/Microsoft/Windows/TaskScheduler' `
        -ClassName 'MSFT_TaskRepetitionPattern' -ClientOnly -Property @{
            Interval = [Xml.XmlConvert]::ToString((New-TimeSpan -Minutes $IntervalMinutes))
            Duration = $repetitionDuration
            StopAtDurationEnd = $false
        }
    $trigger.Repetition = $pattern
    $trigger.Enabled = $true
    $principal = New-ScheduledTaskPrincipal -UserId $currentSid -LogonType Interactive -RunLevel Limited
    $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 2) -RestartCount 0 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
    return New-ScheduledTask -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description $description
}

# Standalone ACQ-2B fixture only. No recursive deletion, no user-supplied path.
$syntheticRoot = [IO.Path]::GetFullPath((Join-Path $env:TEMP 'jarvis-acq2b-default'))
$syntheticGateName = '.lifecycle-guard'
function Assert-PlainDirectory([string]$location) {
    $entry = Get-Item -LiteralPath $location -Force -ErrorAction Stop
    if (-not $entry.PSIsContainer -or
        ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
        throw 'acq2b_fixture_directory_untrusted'
    }
}
function Assert-PlainFile([string]$location, [long]$maximumBytes) {
    $entry = Get-Item -LiteralPath $location -Force -ErrorAction Stop
    if ($entry.PSIsContainer -or
        ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or
        $entry.Length -gt $maximumBytes) {
        throw 'acq2b_fixture_file_untrusted'
    }
}
function Acquire-SyntheticTeardownGate {
    if (-not (Test-Path -LiteralPath $syntheticRoot)) {
        [void](New-Item -ItemType Directory -Path $syntheticRoot -ErrorAction Stop)
    }
    Assert-PlainDirectory $syntheticRoot
    $gate = Join-Path $syntheticRoot $syntheticGateName
    $acquired = $false
    for ($attempt = 0; $attempt -lt 80; $attempt++) {
        try {
            [void](New-Item -ItemType Directory -Path $gate -ErrorAction Stop)
            $acquired = $true
            break
        } catch {
            if (-not (Test-Path -LiteralPath $gate)) { throw }
            Assert-PlainDirectory $gate
            Start-Sleep -Milliseconds 25
        }
    }
    if (-not $acquired) { throw 'acq2b_lifecycle_mutex_ambiguous' }
    return $gate
}
function Get-ValidatedSyntheticArtifacts([string]$gate) {
    Assert-PlainDirectory $syntheticRoot
    $validated = [Collections.Generic.List[string]]::new()
    $items = @(Get-ChildItem -LiteralPath $syntheticRoot -Force -ErrorAction Stop)
    foreach ($item in $items) {
        if ($item.FullName -eq $gate) {
            Assert-PlainDirectory $gate
            continue
        }
        # Any active worker, ACQ-2A lease, mutation lock, journal
        # temporary file, junction or unknown artifact blocks teardown.
        if ($item.PSIsContainer -or
            ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
            throw 'acq2b_fixture_unexpected_entry'
        }
        if ($item.Name -eq 'scheduler-journal.json') {
            Assert-PlainFile $item.FullName 1048576
            try { $journal = Get-Content -LiteralPath $item.FullName -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop }
            catch { throw 'acq2b_journal_provenance_invalid' }
            if ($journal.version -ne 'scheduled-acquisition-journal-v1' -or
                $journal.installationId -ne 'acq2b.synthetic.local' -or
                $journal.databaseIdentity -ne 'acq2b.disposable.synthetic') {
                throw 'acq2b_journal_provenance_invalid'
            }
        } elseif ($item.Name -cmatch '^receipt-(acq2b-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json
    $list = @(Get-ScheduledTask | Where-Object { $_.TaskName -ne $taskName } |
       Sort-Object TaskPath,TaskName | ForEach-Object {
         # Inventory identity only: system tasks may use COM actions without Execute.
         # Never read or print other tasks' action arguments or credential material.
         "$($_.TaskPath)|$($_.TaskName)"
       })
    $joined = [string]::Join("`n", [string[]]$list)
    $bytes = [Text.Encoding]::UTF8.GetBytes($joined)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose() }
}

$before = Get-OtherTaskInventoryDigest
$existing = Get-ExactTask
$status = $null
switch ($Mode) {
    'Inspect' {
        Assert-SafeTask $existing $expectedCurrentInterval
        $status = 'verified'
    }
    'Install' {
        if ($null -eq $existing) {
            $definition = New-ClosedTask
            Register-ScheduledTask -TaskName $taskName -TaskPath $taskPath -InputObject $definition -Force:$false | Out-Null
            $status = 'installed'
        } else {
            Assert-SafeTask $existing $expectedCurrentInterval
            $status = 'already_installed'
        }
    }
    'Update' {
        Assert-SafeTask $existing $expectedCurrentInterval
        $definition = New-ClosedTask
        Set-ScheduledTask -TaskName $taskName -TaskPath $taskPath -Action $definition.Actions -Trigger $definition.Triggers -Settings $definition.Settings -Principal $definition.Principal | Out-Null
        $status = 'updated'
    }
    'Remove' {
        Assert-SafeTask $existing $expectedCurrentInterval
        $gate = Acquire-SyntheticTeardownGate
        try {
            # This short-lived filesystem gate also serializes manual workers.
            # A worker registers active-<runId>.json under the same gate before
            # touching ACQ-2A, then removes it only after receipt completion.
            $live = Get-ExactTask
            Assert-SafeTask $live $expectedCurrentInterval
            if ([string]$live.State -eq 'Running') { throw 'acq2b_task_running' }
            $artifacts = @(Get-ValidatedSyntheticArtifacts $gate)
            # Re-check Task Scheduler liveness after file validation.
            $live = Get-ExactTask
            Assert-SafeTask $live $expectedCurrentInterval
            if ([string]$live.State -eq 'Running') { throw 'acq2b_task_running' }
            Unregister-ScheduledTask -TaskName $taskName -TaskPath $taskPath -Confirm:$false
            if ($null -ne (Get-ExactTask)) { throw 'acq2b_remove_unverified' }
            Remove-VerifiedSyntheticFixture $gate $artifacts
            $status = 'removed'
        } finally {
            # On a refused removal, leave the verified synthetic task and
            # evidence intact; release only our own gate.
            if (Test-Path -LiteralPath $gate) {
                Assert-PlainDirectory $gate
                Remove-Item -LiteralPath $gate -Force -ErrorAction Stop
            }
        }
    }
}
$afterTask = Get-ExactTask
if ($Mode -eq 'Remove') {
    if ($null -ne $afterTask) { throw 'acq2b_remove_unverified' }
} else {
    Assert-SafeTask $afterTask $IntervalMinutes
}
$after = Get-OtherTaskInventoryDigest
if ($before -cne $after) { throw 'acq2b_production_task_inventory_changed' }
[ordered]@{
    version = 'scheduled-acquisition-windows-task-management-v1'
    mode = $Mode
    status = $status
    taskName = $taskName
    triggerType = if ($Mode -eq 'Remove') { $null } else { 'Daily' }
    configuredIntervalMinutes = if ($Mode -eq 'Remove') { $null } else { $IntervalMinutes }
    repetitionDuration = if ($Mode -eq 'Remove') { $null } else { $repetitionDuration }
    lifetimeUnbounded = if ($Mode -eq 'Remove') { $null } else { $true }
    syntheticFixtureAbsent = if ($Mode -eq 'Remove') { -not (Test-Path -LiteralPath $syntheticRoot) } else { $null }
    otherTaskInventoryUnchanged = $true
    otherTaskInventoryDigest = $after
    providerCalls = 0
    productionTaskMutationAuthorized = $false
} | ConvertTo-Json -Compress -Depth 5
) {
            Assert-PlainFile $item.FullName 8192
            $expectedRunId = $Matches[1]
            try { $receipt = Get-Content -LiteralPath $item.FullName -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop }
            catch { throw 'acq2b_receipt_provenance_invalid' }
            if ($receipt.version -ne 'scheduled-acquisition-windows-worker-v1' -or
                $receipt.runId -cne $expectedRunId -or $receipt.providerCalls -ne 0 -or
                $receipt.oauthCalls -ne 0 -or $receipt.productionWorldStateMutated -ne $false) {
                throw 'acq2b_receipt_provenance_invalid'
            }
        } else {
            # In particular active-*.json and scheduler-journal.json.* locks
            # may never be interpreted as removable inactive artifacts.
            throw 'acq2b_fixture_unexpected_entry'
        }
        $validated.Add($item.FullName)
    }
    return $validated.ToArray()
}
function Remove-VerifiedSyntheticFixture([string]$gate, [string[]]$artifacts) {
    foreach ($file in $artifacts) {
        # Re-check type immediately before unlink. No wildcard or -Recurse.
        Assert-PlainFile $file 1048576
        Remove-Item -LiteralPath $file -Force -ErrorAction Stop
    }
    Assert-PlainDirectory $gate
    Remove-Item -LiteralPath $gate -Force -ErrorAction Stop
    Assert-PlainDirectory $syntheticRoot
    Remove-Item -LiteralPath $syntheticRoot -Force -ErrorAction Stop
    if (Test-Path -LiteralPath $syntheticRoot) { throw 'acq2b_fixture_residue' }
}

function Get-OtherTaskInventoryDigest {
    $list = @(Get-ScheduledTask | Where-Object { $_.TaskName -ne $taskName } |
       Sort-Object TaskPath,TaskName | ForEach-Object {
         # Inventory identity only: system tasks may use COM actions without Execute.
         # Never read or print other tasks' action arguments or credential material.
         "$($_.TaskPath)|$($_.TaskName)"
       })
    $joined = [string]::Join("`n", [string[]]$list)
    $bytes = [Text.Encoding]::UTF8.GetBytes($joined)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose() }
}

$before = Get-OtherTaskInventoryDigest
$existing = Get-ExactTask
$status = $null
switch ($Mode) {
    'Inspect' {
        Assert-SafeTask $existing $expectedCurrentInterval
        $status = 'verified'
    }
    'Install' {
        if ($null -eq $existing) {
            $definition = New-ClosedTask
            Register-ScheduledTask -TaskName $taskName -TaskPath $taskPath -InputObject $definition -Force:$false | Out-Null
            $status = 'installed'
        } else {
            Assert-SafeTask $existing $expectedCurrentInterval
            $status = 'already_installed'
        }
    }
    'Update' {
        Assert-SafeTask $existing $expectedCurrentInterval
        $definition = New-ClosedTask
        Set-ScheduledTask -TaskName $taskName -TaskPath $taskPath -Action $definition.Actions -Trigger $definition.Triggers -Settings $definition.Settings -Principal $definition.Principal | Out-Null
        $status = 'updated'
    }
    'Remove' {
        Assert-SafeTask $existing $expectedCurrentInterval
        Unregister-ScheduledTask -TaskName $taskName -TaskPath $taskPath -Confirm:$false
        $status = 'removed'
    }
}
$afterTask = Get-ExactTask
if ($Mode -eq 'Remove') {
    if ($null -ne $afterTask) { throw 'acq2b_remove_unverified' }
} else {
    Assert-SafeTask $afterTask $IntervalMinutes
}
$after = Get-OtherTaskInventoryDigest
if ($before -cne $after) { throw 'acq2b_production_task_inventory_changed' }
[ordered]@{
    version = 'scheduled-acquisition-windows-task-management-v1'
    mode = $Mode
    status = $status
    taskName = $taskName
    triggerType = if ($Mode -eq 'Remove') { $null } else { 'Daily' }
    configuredIntervalMinutes = if ($Mode -eq 'Remove') { $null } else { $IntervalMinutes }
    repetitionDuration = if ($Mode -eq 'Remove') { $null } else { $repetitionDuration }
    lifetimeUnbounded = if ($Mode -eq 'Remove') { $null } else { $true }
    otherTaskInventoryUnchanged = $true
    otherTaskInventoryDigest = $after
    providerCalls = 0
    productionTaskMutationAuthorized = $false
} | ConvertTo-Json -Compress -Depth 5
