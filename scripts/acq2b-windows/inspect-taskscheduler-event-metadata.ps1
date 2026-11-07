# ACQ2B_EVENT_METADATA_PROBE_01: read-only check of the Task Scheduler event
# provider metadata that observe-natural-tick.ps1 relies on. It reads only
# Get-WinEvent -ListProvider for one fixed provider (ProviderMetadata.Events:
# Id, Version, LogLink, Template, Description). It does not read any event
# record, task, registry key or file, and changes nothing.
#
# Structural expectations of the observer (checked automatically):
#   - every event id the observer filters on (100, 102, 106, 107, 110, 140,
#     141) exists in the provider and is linked to the Operational channel;
#   - each of them has a template field named exactly TaskName, because the
#     observer's XPath selects events by EventData/Data[@Name='TaskName']
#     (an id without it would be silently invisible, e.g. a manual start 110);
#   - 107, 100 and 102 also carry InstanceId with inType win:GUID.
# The meaning of each id (time trigger, start, completion, user start,
# registered, updated, deleted) is NOT judged here: the localized
# descriptions are returned for a human reviewer.
#
# Exit: 0 structure_confirmed, 1 structure_mismatch, 2 unavailable.
param([switch]$Inspect)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$script:Acq2bProvider = 'Microsoft-Windows-TaskScheduler'
$script:Acq2bChannel = 'Microsoft-Windows-TaskScheduler/Operational'
$script:Acq2bObservedIds = @(100, 102, 106, 107, 110, 140, 141)
$script:Acq2bInstanceIds = @(100, 102, 107)

function Read-Acq2bTaskSchedulerEventMetadata {
    $provider = Get-WinEvent -ListProvider $script:Acq2bProvider -ErrorAction Stop
    foreach ($event in @($provider.Events)) {
        $log = $null
        if ($null -ne $event.LogLink) { $log = [string]$event.LogLink.LogName }
        [pscustomobject]@{ Id = [int]$event.Id; Version = [int]$event.Version; LogName = $log;
            Template = [string]$event.Template; Description = [string]$event.Description }
    }
}

# Template XML -> ordered list of {name, inType}; $null when absent or unparsable.
function ConvertFrom-Acq2bTemplate([string]$Template) {
    if ([string]::IsNullOrWhiteSpace($Template)) { return $null }
    try { [xml]$doc = $Template } catch { return $null }
    $fields = @()
    foreach ($node in @($doc.SelectNodes("//*[local-name()='data']"))) {
        $fields += [pscustomobject]@{ name = [string]$node.GetAttribute('name'); inType = [string]$node.GetAttribute('inType') }
    }
    return ,$fields
}

function Get-Acq2bSha256([string]$Text) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return (($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Text)) | ForEach-Object { $_.ToString('x2') }) -join '') }
    finally { $sha.Dispose() }
}

function Resolve-Acq2bEventMetadata([object[]]$Events) {
    $checks = [ordered]@{}
    $report = @()
    $mismatch = $false
    foreach ($id in $script:Acq2bObservedIds) {
        $versions = @($Events | Where-Object { $_.Id -eq $id } | Sort-Object Version)
        $entry = [ordered]@{ id = $id; versions = @() }
        $problems = @()
        if ($versions.Count -eq 0) { $problems += 'id_absent' }
        foreach ($v in $versions) {
            $fields = ConvertFrom-Acq2bTemplate $v.Template
            $names = if ($null -eq $fields) { @() } else { @($fields | ForEach-Object { $_.name }) }
            if ($v.LogName -cne $script:Acq2bChannel) { $problems += "v$($v.Version):channel" }
            if ($null -eq $fields) { $problems += "v$($v.Version):template_unreadable" }
            elseif (@($fields | Where-Object { $_.name -ceq 'TaskName' }).Count -ne 1) { $problems += "v$($v.Version):TaskName" }
            if ($id -in $script:Acq2bInstanceIds -and $null -ne $fields -and
                @($fields | Where-Object { $_.name -ceq 'InstanceId' -and $_.inType -ceq 'win:GUID' }).Count -ne 1) {
                $problems += "v$($v.Version):InstanceId"
            }
            $entry.versions += [ordered]@{ version = $v.Version; channel = $v.LogName; fields = @($names);
                descriptionSha256 = (Get-Acq2bSha256 $v.Description);
                description = if ($v.Description.Length -gt 240) { $v.Description.Substring(0, 240) } else { $v.Description } }
        }
        if ($problems.Count -gt 0) { $mismatch = $true }
        $checks["$id"] = if ($problems.Count -eq 0) { 'confirmed' } else { $problems -join ',' }
        $report += $entry
    }
    return [ordered]@{
        version = 'acq2b-event-metadata-probe-v1'
        provider = $script:Acq2bProvider
        status = if ($mismatch) { 'structure_mismatch' } else { 'structure_confirmed' }
        checks = $checks
        meaningReview = 'required_from_descriptions'
        events = $report
    }
}

if ($Inspect) {
    if ($env:OS -cne 'Windows_NT' -or $env:JARVIS_OPERATION_MODE -cne 'halt' -or $env:JARVIS_ALLOW_NETWORK -cne 'false') {
        throw 'acq2b_event_metadata_probe_not_admitted'
    }
    $result = [ordered]@{ version = 'acq2b-event-metadata-probe-v1'; provider = $script:Acq2bProvider; status = 'unavailable' }
    try { $result = Resolve-Acq2bEventMetadata @(Read-Acq2bTaskSchedulerEventMetadata) } catch { }
    $result | ConvertTo-Json -Compress -Depth 8
    exit $(if ($result.status -ceq 'structure_confirmed') { 0 } elseif ($result.status -ceq 'structure_mismatch') { 1 } else { 2 })
}
