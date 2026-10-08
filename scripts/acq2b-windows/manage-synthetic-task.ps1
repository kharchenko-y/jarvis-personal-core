param(
    [Parameter(Mandatory=$true)]
    [ValidateSet('Install','Inspect','Update','Remove')]
    [string]$Mode,
    [ValidateRange(1,60)]
    [int]$IntervalMinutes = 5
)
# ACQ-2B ONLY. NEVER manage any existing production Scheduled Task.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$taskName = 'Jarvis ACQ2B Synthetic Lifecycle'
$description = 'Jarvis ACQ2B provider-free synthetic lifecycle v1; no production acquisition'
$taskPath = '\'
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
function Assert-SafeTask($task) {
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
    if ($actualUserId -notmatch '^S-1-[0-9-]+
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
    $interval = [string]$task.Triggers[0].Repetition.Interval
    if (-not $interval -or [Xml.XmlConvert]::ToTimeSpan($interval).TotalMinutes -lt 1 -or
        [Xml.XmlConvert]::ToTimeSpan($interval).TotalMinutes -gt 60) {
        throw 'acq2b_task_interval_mismatch'
    }
    if ($task.Triggers[0].Enabled -eq $false -or $task.Settings.Enabled -eq $false) {
        throw 'acq2b_task_disabled'
    }
}
function New-ClosedTask {
    $action = New-ScheduledTaskAction -Execute $powershell -Argument $actionArguments -WorkingDirectory $repoRoot
    $trigger = New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(2)) -RepetitionInterval (New-TimeSpan -Minutes $IntervalMinutes) -RepetitionDuration (New-TimeSpan -Days 1)
    $principal = New-ScheduledTaskPrincipal -UserId $currentSid -LogonType Interactive -RunLevel Limited
    $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 2) -RestartCount 0 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
    return New-ScheduledTask -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description $description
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
        Assert-SafeTask $existing
        $status = 'verified'
    }
    'Install' {
        if ($null -eq $existing) {
            $definition = New-ClosedTask
            Register-ScheduledTask -TaskName $taskName -TaskPath $taskPath -InputObject $definition -Force:$false | Out-Null
            $status = 'installed'
        } else {
            Assert-SafeTask $existing
            $status = 'already_installed'
        }
    }
    'Update' {
        Assert-SafeTask $existing
        $definition = New-ClosedTask
        Set-ScheduledTask -TaskName $taskName -TaskPath $taskPath -Action $definition.Actions -Trigger $definition.Triggers -Settings $definition.Settings -Principal $definition.Principal | Out-Null
        $status = 'updated'
    }
    'Remove' {
        Assert-SafeTask $existing
        Unregister-ScheduledTask -TaskName $taskName -TaskPath $taskPath -Confirm:$false
        $status = 'removed'
    }
}
$afterTask = Get-ExactTask
if ($Mode -eq 'Remove') {
    if ($null -ne $afterTask) { throw 'acq2b_remove_unverified' }
} else {
    Assert-SafeTask $afterTask
}
$after = Get-OtherTaskInventoryDigest
if ($before -cne $after) { throw 'acq2b_production_task_inventory_changed' }
[ordered]@{
    version = 'scheduled-acquisition-windows-task-management-v1'
    mode = $Mode
    status = $status
    taskName = $taskName
    otherTaskInventoryUnchanged = $true
    otherTaskInventoryDigest = $after
    providerCalls = 0
    productionTaskMutationAuthorized = $false
} | ConvertTo-Json -Compress -Depth 5
) {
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
    # Limited is the ScheduledTasks CIM spelling; LeastPrivilege is the XML spelling.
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
    $interval = [string]$task.Triggers[0].Repetition.Interval
    if (-not $interval -or [Xml.XmlConvert]::ToTimeSpan($interval).TotalMinutes -lt 1 -or
        [Xml.XmlConvert]::ToTimeSpan($interval).TotalMinutes -gt 60) {
        throw 'acq2b_task_interval_mismatch'
    }
    if ($task.Triggers[0].Enabled -eq $false -or $task.Settings.Enabled -eq $false) {
        throw 'acq2b_task_disabled'
    }
}
function New-ClosedTask {
    $action = New-ScheduledTaskAction -Execute $powershell -Argument $actionArguments -WorkingDirectory $repoRoot
    $trigger = New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(2)) -RepetitionInterval (New-TimeSpan -Minutes $IntervalMinutes) -RepetitionDuration (New-TimeSpan -Days 1)
    $principal = New-ScheduledTaskPrincipal -UserId $currentSid -LogonType Interactive -RunLevel Limited
    $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 2) -RestartCount 0 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
    return New-ScheduledTask -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description $description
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
        Assert-SafeTask $existing
        $status = 'verified'
    }
    'Install' {
        if ($null -eq $existing) {
            $definition = New-ClosedTask
            Register-ScheduledTask -TaskName $taskName -TaskPath $taskPath -InputObject $definition -Force:$false | Out-Null
            $status = 'installed'
        } else {
            Assert-SafeTask $existing
            $status = 'already_installed'
        }
    }
    'Update' {
        Assert-SafeTask $existing
        $definition = New-ClosedTask
        Set-ScheduledTask -TaskName $taskName -TaskPath $taskPath -Action $definition.Actions -Trigger $definition.Triggers -Settings $definition.Settings -Principal $definition.Principal | Out-Null
        $status = 'updated'
    }
    'Remove' {
        Assert-SafeTask $existing
        Unregister-ScheduledTask -TaskName $taskName -TaskPath $taskPath -Confirm:$false
        $status = 'removed'
    }
}
$afterTask = Get-ExactTask
if ($Mode -eq 'Remove') {
    if ($null -ne $afterTask) { throw 'acq2b_remove_unverified' }
} else {
    Assert-SafeTask $afterTask
}
$after = Get-OtherTaskInventoryDigest
if ($before -cne $after) { throw 'acq2b_production_task_inventory_changed' }
[ordered]@{
    version = 'scheduled-acquisition-windows-task-management-v1'
    mode = $Mode
    status = $status
    taskName = $taskName
    otherTaskInventoryUnchanged = $true
    otherTaskInventoryDigest = $after
    providerCalls = 0
    productionTaskMutationAuthorized = $false
} | ConvertTo-Json -Compress -Depth 5
