# Read-only observation for the fixed ACQ-2B synthetic task on a hosted Windows runner.
param([switch]$Observe, [string]$ExpectedTaskXmlSha256 = '')
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$script:TickTaskName = 'Jarvis ACQ2B Synthetic Lifecycle'
$script:TickTaskPath = '\'
$script:TickDefinitionChangeIds = @(106, 140, 141)
$script:TickHistoryIds = @(100, 102, 107, 110) + $script:TickDefinitionChangeIds
$script:TickReceiptName = '^receipt-acq2b-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$'

function New-TickResult([string]$Reason) {
    return [ordered]@{
        version = 'acq2b-natural-tick-observation-v1'
        status = if ($Reason -eq 'none') { 'observed' } else { 'inconclusive' }
        reason = $Reason
        receiptBinding = if ($Reason -eq 'none') { 'isolated_window_only' } else { 'unknown' }
    }
}

function Resolve-TickEvidence([datetime]$DueUtc, [object[]]$First, [object[]]$Second, [int]$CompletedReceipts) {
    if ($First.Count -ne $Second.Count) { return New-TickResult 'history_changed' }
    $a = @($First | Sort-Object record)
    $b = @($Second | Sort-Object record)
    for ($i = 0; $i -lt $a.Count; $i++) {
        if ($a[$i].record -ne $b[$i].record -or $a[$i].id -ne $b[$i].id -or
            $a[$i].utc -ne $b[$i].utc -or $a[$i].instance -cne $b[$i].instance) {
            return New-TickResult 'history_changed'
        }
    }
    if (@($a | Where-Object { $_.id -in $script:TickDefinitionChangeIds }).Count -gt 0) {
        return New-TickResult 'task_definition_changed'
    }
    if (@($a | Where-Object { $_.id -eq 110 }).Count -gt 0) { return New-TickResult 'manual_start_seen' }
    $trigger = @($a | Where-Object { $_.id -eq 107 })
    $start = @($a | Where-Object { $_.id -eq 100 })
    $end = @($a | Where-Object { $_.id -eq 102 })
    if ($a.Count -ne 3 -or $trigger.Count -ne 1 -or $start.Count -ne 1 -or $end.Count -ne 1) {
        return New-TickResult 'history_not_unique'
    }
    if (@($a.record | Sort-Object -Unique).Count -ne 3) { return New-TickResult 'history_not_unique' }
    if ([string]::IsNullOrEmpty($trigger[0].instance) -or
        $trigger[0].instance -cne $start[0].instance -or $trigger[0].instance -cne $end[0].instance) {
        return New-TickResult 'instance_unconfirmed'
    }
    if ($trigger[0].utc -lt $DueUtc.AddSeconds(-1) -or $trigger[0].utc -gt $DueUtc.AddSeconds(5) -or
        $start[0].utc -lt $trigger[0].utc -or $end[0].utc -lt $start[0].utc) {
        return New-TickResult 'event_time_unconfirmed'
    }
    if ($CompletedReceipts -ne 1) { return New-TickResult 'receipt_unconfirmed' }
    return New-TickResult 'none'
}

function Format-TickUtc([datetime]$Utc) {
    return $Utc.ToString('yyyy-MM-ddTHH:mm:ss.fffZ', [Globalization.CultureInfo]::InvariantCulture)
}

function New-TickHistoryFilter([datetime]$FromUtc, [datetime]$ToUtc) {
    $ids = ($script:TickHistoryIds | ForEach-Object { 'EventID=' + $_ }) -join ' or '
    return "*[System[Provider[@Name='Microsoft-Windows-TaskScheduler'] and ($ids) and " +
        "TimeCreated[@SystemTime>='" + (Format-TickUtc $FromUtc) + "' and @SystemTime<='" + (Format-TickUtc $ToUtc) + "']]] and " +
        "*[EventData[Data[@Name='TaskName']='\" + $script:TickTaskName + "']]"
}

function Read-TickHistory([datetime]$FromUtc, [datetime]$ToUtc) {
    $xpath = New-TickHistoryFilter $FromUtc $ToUtc
    try { $rows = @(Get-WinEvent -LogName 'Microsoft-Windows-TaskScheduler/Operational' -FilterXPath $xpath -MaxEvents 8 -ErrorAction Stop) }
    catch {
        if ([string]$_.FullyQualifiedErrorId -like 'NoMatchingEventsFound*') { return }
        throw
    }
    foreach ($row in $rows) {
        [xml]$xml = $row.ToXml()
        $data = $xml.Event.EventData.Data
        $task = @($data | Where-Object { $_.Name -ceq 'TaskName' })
        $instance = @($data | Where-Object { $_.Name -ceq 'InstanceId' })
        $utc = $row.TimeCreated.ToUniversalTime()
        if ($task.Count -ne 1 -or [string]$task[0].'#text' -cne ($script:TickTaskPath + $script:TickTaskName) -or
            $utc -lt $FromUtc -or $utc -gt $ToUtc -or $row.Id -notin $script:TickHistoryIds) { throw 'history_scope_invalid' }
        $id = [Guid]::Empty
        $value = if ($instance.Count -eq 1 -and [Guid]::TryParseExact([string]$instance[0].'#text', 'B', [ref]$id) -and
            $id -ne [Guid]::Empty) { $id.ToString('D') } else { $null }
        [pscustomobject]@{ record = $row.RecordId; id = $row.Id; utc = $utc; instance = $value }
    }
}

function Read-ReadyTickTask([string]$ExpectedDigest) {
    $task = @(Get-ScheduledTask -TaskName $script:TickTaskName -TaskPath $script:TickTaskPath -ErrorAction Stop)
    if ($task.Count -ne 1 -or $task[0].TaskName -cne $script:TickTaskName -or $task[0].TaskPath -cne $script:TickTaskPath -or
        [string]$task[0].State -cne 'Ready') { throw 'task_not_ready' }
    $xml = Export-ScheduledTask -TaskName $script:TickTaskName -TaskPath $script:TickTaskPath -ErrorAction Stop
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $digest = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes([string]$xml))).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
    if ($digest -cne $ExpectedDigest) { throw 'task_definition_changed' }
    return $task[0]
}

function Read-TickReceipts([string]$Root) {
    $dir = Get-Item -LiteralPath $Root -Force -ErrorAction Stop
    if (!$dir.PSIsContainer -or ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'fixture_invalid' }
    if ((Test-Path -LiteralPath (Join-Path $Root 'scheduler-journal.json.scheduler-lock')) -or
        @(Get-ChildItem -LiteralPath $Root -Filter 'active-acq2b-*.json' -Force -ErrorAction Stop).Count -gt 0) { throw 'fixture_not_drained' }
    return Get-ChildItem -LiteralPath $Root -Filter 'receipt-acq2b-*.json' -File -ErrorAction Stop |
        Where-Object { $_.Name -cmatch $script:TickReceiptName }
}

function Test-TickReceipt([string]$Name, $Receipt) {
    if ($Name -cnotmatch $script:TickReceiptName -or $Name -cne ('receipt-' + $Receipt.runId + '.json') -or
        $Receipt.version -cne 'scheduled-acquisition-windows-worker-v1' -or $Receipt.status -cne 'completed') { return $false }
    foreach ($value in @($Receipt.executorCalls, $Receipt.providerCalls, $Receipt.oauthCalls)) {
        if ($value -isnot [int] -and $value -isnot [long]) { return $false }
    }
    return ($Receipt.executorCalls -eq 1 -and $Receipt.providerCalls -eq 0 -and $Receipt.oauthCalls -eq 0 -and
        $Receipt.productionWorldStateMutated -is [bool] -and !$Receipt.productionWorldStateMutated)
}

function Wait-TickOffset([Diagnostics.Stopwatch]$Clock, [datetime]$WallStart, [long]$OffsetMs) {
    do {
        $elapsed = $Clock.ElapsedMilliseconds
        $wallElapsed = ([datetime]::UtcNow - $WallStart).TotalMilliseconds
        if ([Math]::Abs($wallElapsed - $elapsed) -gt 1000) { throw 'clock_discontinuity' }
        $left = $OffsetMs - $elapsed
        if ($left -gt 0) { Start-Sleep -Milliseconds ([int][Math]::Min($left, 500)) }
    } while ($left -gt 0)
}

function Invoke-TickObservation([string]$ExpectedTaskXmlSha256) {
    try {
        $root = Join-Path $env:TEMP 'jarvis-acq2b-default'
        $wall = [datetime]::UtcNow
        $clock = [Diagnostics.Stopwatch]::StartNew()
        $task = Read-ReadyTickTask $ExpectedTaskXmlSha256
        $before = @(Read-TickReceipts $root | ForEach-Object Name)
        $next = ($task | Get-ScheduledTaskInfo -ErrorAction Stop).NextRunTime
        if ($next.Kind -eq [DateTimeKind]::Utc) { $due = $next }
        else {
            $local = [datetime]::SpecifyKind($next, [DateTimeKind]::Unspecified)
            $zone = [TimeZoneInfo]::Local
            if ($zone.IsAmbiguousTime($local) -or $zone.IsInvalidTime($local)) { throw 'next_tick_ambiguous' }
            $due = [TimeZoneInfo]::ConvertTimeToUtc($local, $zone)
        }
        $until = $due.AddSeconds(45)
        $lead = ($due - [datetime]::UtcNow).TotalSeconds
        if ($lead -lt 15 -or $lead -gt 300) { throw 'next_tick_outside_window' }
        Wait-TickOffset $clock $wall ([long]($until - $wall).TotalMilliseconds)
        $first = @(Read-TickHistory $wall $until)
        Wait-TickOffset $clock $wall ($clock.ElapsedMilliseconds + 5000)
        $second = @(Read-TickHistory $wall $until)
        $null = Read-ReadyTickTask $ExpectedTaskXmlSha256
        $new = @(Read-TickReceipts $root | Where-Object { $_.Name -cnotin $before })
        $completed = 0
        if ($new.Count -eq 1 -and $new[0].LastWriteTimeUtc -ge $due.AddSeconds(-1) -and $new[0].LastWriteTimeUtc -le $until -and
            $new[0].Length -le 8192 -and -not ($new[0].Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            $receipt = Get-Content -LiteralPath $new[0].FullName -Raw -ErrorAction Stop | ConvertFrom-Json
            if (Test-TickReceipt $new[0].Name $receipt) { $completed = 1 }
        }
        $result = Resolve-TickEvidence $due $first $second $completed
    } catch {
        # Never print raw scheduler, XML, filesystem or history errors.
        $result = New-TickResult 'observation_unavailable'
    }
    return $result
}

if ($MyInvocation.InvocationName -eq '.') { return }
if (!$Observe) {
    [ordered]@{version = 'acq2b-natural-tick-observation-v1'; status = 'plan'; readsTask = $false} | ConvertTo-Json -Compress
    return
}
if ($env:OS -ne 'Windows_NT' -or $env:GITHUB_ACTIONS -cne 'true' -or $env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or
    $env:JARVIS_OPERATION_MODE -cne 'halt' -or $env:JARVIS_ALLOW_NETWORK -cne 'false' -or
    $ExpectedTaskXmlSha256 -cnotmatch '^[0-9a-f]{64}$') { throw 'acq2b_observation_not_admitted' }


$result = Invoke-TickObservation $ExpectedTaskXmlSha256
$result | ConvertTo-Json -Compress
if ($result.status -ne 'observed') { exit 1 }
