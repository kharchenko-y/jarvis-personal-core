# CI-R1 M2 (#132) failure-only timing evidence for prove-ignore-new.ps1.
# Dot-source only. Formatting and one stderr line ONLY: no Task Scheduler,
# filesystem, process, network or environment access. All values are
# milliseconds read by the caller from ONE monotonic Stopwatch.
# Deliberately never reads or emits task run-history fields or journal run
# counts: none of them attributes an observation to one task instance.
function Format-CiR1IgnoreNewTimingEvidence {
    param($StartCallMs, $FirstLockObservedMs, $PollMs, $PollAttempts)
    $limit = [long]86400000
    foreach ($value in @($StartCallMs, $PollMs)) {
        if (($value -isnot [long] -and $value -isnot [int]) -or
            $value -lt 0 -or $value -gt $limit) {
            throw 'acq2b_ci_timing_evidence_invalid'
        }
    }
    if ($null -ne $FirstLockObservedMs -and
        (($FirstLockObservedMs -isnot [long] -and $FirstLockObservedMs -isnot [int]) -or
         $FirstLockObservedMs -lt 0 -or $FirstLockObservedMs -gt $limit)) {
        throw 'acq2b_ci_timing_evidence_invalid'
    }
    if (($PollAttempts -isnot [int] -and $PollAttempts -isnot [long]) -or
        $PollAttempts -lt 0 -or $PollAttempts -gt 100) {
        throw 'acq2b_ci_timing_evidence_invalid'
    }
    $culture = [Globalization.CultureInfo]::InvariantCulture
    $firstLock = 'null'
    if ($null -ne $FirstLockObservedMs) { $firstLock = ([long]$FirstLockObservedMs).ToString($culture) }
    # Fixed schema built from integers and literals only, so Windows
    # PowerShell 5.1 and PowerShell 7 produce byte-identical output.
    return 'CI_R1_IGNORE_NEW_TIMING {"version":"ci-r1-ignore-new-timing-v1",' +
        '"clock":"monotonic_stopwatch_ms","observationScope":"caller_temp_only",' +
        '"startCallDurationMs":' + ([long]$StartCallMs).ToString($culture) +
        ',"firstLockObservedSinceCallStartMs":' + $firstLock +
        ',"pollDurationMs":' + ([long]$PollMs).ToString($culture) +
        ',"pollAttempts":' + ([long]$PollAttempts).ToString($culture) +
        ',"errorCode":"acq2b_scheduled_worker_not_active"}'
}
function Write-CiR1IgnoreNewTimingEvidence {
    param($StartCallMs, $FirstLockObservedMs, $PollMs, $PollAttempts)
    try {
        $line = Format-CiR1IgnoreNewTimingEvidence -StartCallMs $StartCallMs `
            -FirstLockObservedMs $FirstLockObservedMs -PollMs $PollMs -PollAttempts $PollAttempts
        [Console]::Error.WriteLine($line)
    } catch {
        # Best-effort evidence: it must never replace the original refusal.
    }
}
