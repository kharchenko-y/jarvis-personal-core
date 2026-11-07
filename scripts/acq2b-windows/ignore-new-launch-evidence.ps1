# CI-R1 M2b v4 (#132) failure-only exact-task observation for prove-ignore-new.ps1.
# Dot-source only. Read-only, at readiness timeout. Reads ONLY the running
# instances of the exact task path (Task Scheduler GetInstances(0)) twice and,
# of each instance, only its InstanceGuid. Emits per snapshot the instance count
# and the ms since the Start call, plus the result of comparing the GUIDs of the
# two snapshots. Never emits a GUID or PID.
# A read error is unknown (null), a successful read with no instance is 0.
# No process is read (no CIM/WMI, no EnginePID, no command lines, no process
# environments), so the host -> launcher -> worker chain is always "unknown".
# A stable GUID does not show that the instance came from this Start call, so
# startCallAttribution is always "unknown" too. Never starts, stops or changes
# any task or process. Times use the wall clock captured just before
# Start-ScheduledTask (not the M2 Stopwatch).

$script:CiR1GuidPattern = '^\{[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}\}$'
$script:CiR1Comparisons = @('same', 'changed', 'no_instance', 'multiple', 'unknown')

# One snapshot: @{ guids = <array, or $null on read error>; ms = <long> }.
function Get-CiR1TaskSnapshot($Ops, [string]$TaskName, [string]$TaskPath, [DateTime]$CallStartUtc) {
    $guids = $null
    $read = $null
    # Unroll so a wrapped (",@(...)") or plain result yields one flat list.
    try { $read = @(& $Ops.Instances $TaskName $TaskPath | ForEach-Object { $_ }) } catch { $read = $null }
    $ms = [long][Math]::Floor(((& $Ops.NowUtc) - $CallStartUtc).TotalMilliseconds)
    if ($null -ne $read) {
        $guids = @()
        foreach ($item in $read) {
            $g = $null
            if ($null -ne $item) { $g = $item.guid }
            if ($g -isnot [string] -or $g -cnotmatch $script:CiR1GuidPattern) { throw 'acq2b_ci_launch_evidence_invalid' }
            $guids += $g.ToLowerInvariant()
        }
    }
    return @{ guids = $guids; ms = $ms }
}

function Compare-CiR1TaskSnapshots($First, $Second) {
    if ($null -eq $First.guids -or $null -eq $Second.guids) { return 'unknown' }
    $a = @($First.guids); $b = @($Second.guids)
    if ($a.Count -gt 1 -or $b.Count -gt 1) { return 'multiple' }
    if ($a.Count -eq 0 -and $b.Count -eq 0) { return 'no_instance' }
    if ($a.Count -eq 1 -and $b.Count -eq 1 -and $a[0] -ceq $b[0]) { return 'same' }
    return 'changed'
}

function Format-CiR1IgnoreNewLaunchEvidence {
    param($FirstMs, $SecondMs, $FirstCount, $SecondCount, $Comparison)
    $culture = [Globalization.CultureInfo]::InvariantCulture
    $num = {
        param($Value, [long]$Min, [long]$Max, [bool]$Nullable)
        if ($null -eq $Value) {
            if ($Nullable) { return 'null' }
            throw 'acq2b_ci_launch_evidence_invalid'
        }
        if (($Value -isnot [long] -and $Value -isnot [int]) -or $Value -lt $Min -or $Value -gt $Max) {
            throw 'acq2b_ci_launch_evidence_invalid'
        }
        return ([long]$Value).ToString($culture)
    }
    if ($Comparison -isnot [string] -or $script:CiR1Comparisons -cnotcontains $Comparison) {
        throw 'acq2b_ci_launch_evidence_invalid'
    }
    # Fixed schema from integers and fixed literals only.
    return 'CI_R1_IGNORE_NEW_LAUNCH {"version":"ci-r1-ignore-new-launch-v4",' +
        '"clock":"wall_utc_ms_since_call_start","scope":"exact_task_instances_only",' +
        '"firstSnapshotSinceCallStartMs":' + (& $num $FirstMs 0 86400000 $false) +
        ',"firstInstanceCount":' + (& $num $FirstCount 0 999 $true) +
        ',"secondSnapshotSinceCallStartMs":' + (& $num $SecondMs 0 86400000 $false) +
        ',"secondInstanceCount":' + (& $num $SecondCount 0 999 $true) +
        ',"instanceGuidComparison":"' + $Comparison + '"' +
        ',"startCallAttribution":"unknown","launchChain":"unknown"' +
        ',"errorCode":"acq2b_scheduled_worker_not_active"}'
}

function New-CiR1LaunchRealOps {
    return @{
        NowUtc = { [DateTime]::UtcNow }
        Instances = {
            param([string]$TaskName, [string]$TaskPath)
            $service = New-Object -ComObject Schedule.Service
            $service.Connect()
            $list = @()
            foreach ($instance in $service.GetFolder($TaskPath).GetTask($TaskName).GetInstances(0)) {
                $list += @{ guid = [string]$instance.InstanceGuid }
            }
            return $list
        }
    }
}

function Get-CiR1IgnoreNewLaunchEvidenceLine {
    param([hashtable]$Ops, [DateTime]$CallStartUtc, [string]$TaskName, [string]$TaskPath)
    $first = Get-CiR1TaskSnapshot $Ops $TaskName $TaskPath $CallStartUtc
    $second = Get-CiR1TaskSnapshot $Ops $TaskName $TaskPath $CallStartUtc
    $firstCount = $null; $secondCount = $null
    if ($null -ne $first.guids) { $firstCount = @($first.guids).Count }
    if ($null -ne $second.guids) { $secondCount = @($second.guids).Count }
    return Format-CiR1IgnoreNewLaunchEvidence -FirstMs $first.ms -SecondMs $second.ms `
        -FirstCount $firstCount -SecondCount $secondCount -Comparison (Compare-CiR1TaskSnapshots $first $second)
}

function Write-CiR1IgnoreNewLaunchEvidence {
    param([DateTime]$CallStartUtc, [string]$TaskName, [string]$TaskPath, [hashtable]$Ops = $null)
    try {
        if ($null -eq $Ops) { $Ops = New-CiR1LaunchRealOps }
        $line = Get-CiR1IgnoreNewLaunchEvidenceLine -Ops $Ops -CallStartUtc $CallStartUtc `
            -TaskName $TaskName -TaskPath $TaskPath
        [Console]::Error.WriteLine($line)
    } catch {
        # Best-effort evidence: it must never replace the original refusal.
    }
}
