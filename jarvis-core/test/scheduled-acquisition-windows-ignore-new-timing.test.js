// CI-R1 M2 (#132): offline checks for the failure-only IgnoreNew timing
// evidence in scripts/acq2b-windows/prove-ignore-new.ps1. Nothing here starts,
// queries or changes Windows Task Scheduler, providers or the network. Static
// source checks run everywhere; the formatter and the exact readiness-timeout
// block are executed by a real PowerShell host (Windows PowerShell 5.1 on
// win32, pwsh elsewhere when installed) on synthetic values only.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { ACQ2B_STANDALONE_RECEIPT_LIMIT, ACQ2B_WORKER_VERSION, writeBoundedSyntheticReceipt } from "../src/cli/scheduled-acquisition-windows-worker.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const proofPath = path.join(repoRoot, "scripts/acq2b-windows/prove-ignore-new.ps1");
const helperPath = path.join(repoRoot, "scripts/acq2b-windows/ignore-new-timing-evidence.ps1");
const launchHelperPath = path.join(repoRoot, "scripts/acq2b-windows/ignore-new-launch-evidence.ps1");
const proof = fs.readFileSync(proofPath, "utf8");
const helper = fs.readFileSync(helperPath, "utf8");
const PREFIX = "CI_R1_IGNORE_NEW_TIMING ";
const KEYS = ["version", "clock", "observationScope", "startCallDurationMs",
  "firstLockObservedSinceCallStartMs", "pollDurationMs", "pollAttempts", "errorCode"];
const READINESS_BLOCK = [
  "if (-not $ready) {",
  "    Write-CiR1IgnoreNewTimingEvidence -StartCallMs $ciR1StartCallMs `",
  "        -FirstLockObservedMs $ciR1FirstLockMs -PollMs $ciR1PollMs -PollAttempts $ciR1PollAttempts",
  "    Write-CiR1IgnoreNewLaunchEvidence -CallStartUtc $ciR1CallStartUtc -TaskName $taskName -TaskPath $taskPath",
  "    throw 'acq2b_scheduled_worker_not_active'",
  "}",
].join("\n");
const SECRET_NAMES = [
  "VU_MOODLE_TOKEN", "GMAIL_ACCESS_TOKEN", "GMAIL_REFRESH_TOKEN",
  "GMAIL_READONLY_REFRESH_TOKEN", "GMAIL_OAUTH_CLIENT_ID", "GMAIL_OAUTH_CLIENT_SECRET",
  "GOOGLE_GMAIL_REFRESH_TOKEN", "GOOGLE_CALENDAR_REFRESH_TOKEN",
  "JARVIS_EXTERNAL_WRITE_AUTHORIZED", "JARVIS_ALLOW_WRITES", "JARVIS_ALLOW_EXTERNAL_WRITES",
];

function expectedLine({ start, firstLock, poll, attempts = 100 }) {
  return PREFIX + JSON.stringify({
    version: "ci-r1-ignore-new-timing-v1",
    clock: "monotonic_stopwatch_ms",
    observationScope: "caller_temp_only",
    startCallDurationMs: start,
    firstLockObservedSinceCallStartMs: firstLock,
    pollDurationMs: poll,
    pollAttempts: attempts,
    errorCode: "acq2b_scheduled_worker_not_active",
  });
}

function findPowerShell() {
  if (process.platform === "win32") {
    const exe = path.join(process.env.SystemRoot || "C:\\Windows",
      "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    return fs.existsSync(exe)
      ? { exe, args: ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass"] } : null;
  }
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, "pwsh");
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return { exe: candidate, args: ["-NoProfile", "-NonInteractive"] };
    } catch {}
  }
  return null;
}
const shell = findPowerShell();
const noShell = shell ? false : "no PowerShell host (powershell.exe on Windows, pwsh elsewhere)";

function quotePs(value) { return "'" + value.replaceAll("'", "''") + "'"; }
function runPs(lines) {
  const script = ["$ErrorActionPreference='Stop'", "Set-StrictMode -Version Latest",
    // Harness only: Windows PowerShell 5.1 can emit progress records as CLIXML
    // on stderr under -EncodedCommand, which would break the strict stderr checks.
    "$ProgressPreference='SilentlyContinue'",
    ". " + quotePs(helperPath), ". " + quotePs(launchHelperPath),
    // M2b launch evidence is stubbed here: this test never queries Task Scheduler COM or CIM.
    "function New-CiR1LaunchRealOps { @{ NowUtc={ [DateTime]::UtcNow }; " +
      "Instances={ throw 'stub_unavailable' } } }",
    ...lines].join("\n");
  const env = { ...process.env, JARVIS_OPERATION_MODE: "halt", JARVIS_ALLOW_NETWORK: "false",
    POWERSHELL_TELEMETRY_OPTOUT: "1", POWERSHELL_UPDATECHECK: "Off" };
  for (const name of SECRET_NAMES) delete env[name];
  const result = spawnSync(shell.exe, [...shell.args, "-EncodedCommand",
    Buffer.from(script, "utf16le").toString("base64")], {
    cwd: os.tmpdir(), env, encoding: "utf8", timeout: 60_000, windowsHide: true,
  });
  assert.equal(result.error, undefined, "PowerShell host could not run");
  assert.equal(result.status, 0, "PowerShell harness exit=" + result.status + " " + result.stderr);
  return {
    out: result.stdout.split(/\r?\n/).filter(line => line.length > 0),
    err: result.stderr.split(/\r?\n/).filter(line => line.length > 0),
  };
}
function assertUnavailableLaunchLine(line) {
  const prefix = "CI_R1_IGNORE_NEW_LAUNCH ";
  assert.ok(line.startsWith(prefix), "launch evidence line expected");
  const value = JSON.parse(line.slice(prefix.length));
  assert.equal(value.version, "ci-r1-ignore-new-launch-v4");
  for (const key of ["firstSnapshotSinceCallStartMs", "secondSnapshotSinceCallStartMs"]) {
    assert.ok(Number.isSafeInteger(value[key]) && value[key] >= 0, key);
  }
  assert.equal(value.firstInstanceCount, null, "read error is unknown, not 0");
  assert.equal(value.secondInstanceCount, null, "read error is unknown, not 0");
  assert.equal(value.instanceGuidComparison, "unknown");
  assert.equal(value.startCallAttribution, "unknown");
  assert.equal(value.launchChain, "unknown");
  assert.equal(value.errorCode, "acq2b_scheduled_worker_not_active");
}
function proofReadinessBlock() {
  const at = proof.indexOf(READINESS_BLOCK);
  assert.ok(at > 0, "exact readiness-timeout block missing from prove-ignore-new.ps1");
  assert.equal(proof.indexOf(READINESS_BLOCK, at + 1), -1, "readiness block duplicated");
  return proof.slice(at, at + READINESS_BLOCK.length);
}
function runTimeoutBlock({ ready = false, start = "[long]41", firstLock = "$null",
  poll = "[long]10512", attempts = "100", override = [] } = {}) {
  return runPs([
    "$ready=$" + (ready ? "true" : "false"),
    "$ciR1StartCallMs=" + start,
    "$ciR1FirstLockMs=" + firstLock,
    "$ciR1PollMs=" + poll,
    "$ciR1PollAttempts=" + attempts,
    "$ciR1CallStartUtc=[DateTime]::UtcNow", "$taskName='Jarvis ACQ2B Synthetic Lifecycle'", "$taskPath='\\'",
    "$worker='C:\\repo\\jarvis-core\\src\\cli\\scheduled-acquisition-windows-worker.js'",
    ...override,
    "try {",
    proofReadinessBlock(),
    "[Console]::Out.WriteLine('NO_THROW')",
    "} catch { [Console]::Out.WriteLine('ERROR:' + [string]$_.Exception.Message) }",
  ]);
}

test("CI-R1 M2 timing: prove-ignore-new keeps budget, condition, refusal and action order", () => {
  // One monotonic clock, started immediately before the first Start call.
  assert.equal(proof.split("[Diagnostics.Stopwatch]::StartNew()").length - 1, 1);
  assert.match(proof, /\$ciR1Clock=\[Diagnostics\.Stopwatch\]::StartNew\(\)\nStart-ScheduledTask -TaskName \$taskName -TaskPath \$taskPath\n\$ciR1StartCallMs=\$ciR1Clock\.ElapsedMilliseconds\n/);
  assert.equal(proof.split("Start-ScheduledTask -TaskName $taskName -TaskPath $taskPath").length - 1, 2);
  // Unchanged readiness budget and lock-and-Running condition (short-circuit kept).
  const loopAt = proof.indexOf("for ($i=0;$i -lt 100;$i++) {");
  const loopEnd = proof.indexOf("$ciR1PollMs=$ciR1Clock.ElapsedMilliseconds - $ciR1PollStartMs");
  assert.ok(loopAt > 0 && loopEnd > loopAt);
  const loop = proof.slice(loopAt, loopEnd);
  assert.match(loop, /\$lockSeen=\(Test-Path -LiteralPath \$lock\)\n/);
  assert.match(loop, /if \(\$lockSeen -and \$null -eq \$ciR1FirstLockMs\) \{ \$ciR1FirstLockMs=\$ciR1Clock\.ElapsedMilliseconds \}/);
  assert.match(loop, /if \(\$lockSeen -and\n {6}\[string\]\(Get-ScheduledTask -TaskName \$taskName -TaskPath \$taskPath\)\.State -eq 'Running'\) \{\n {8}\$ready=\$true;break\n {4}\}\n {4}Start-Sleep -Milliseconds 100\n\}\n$/);
  // The failure-only block emits evidence first and then the ORIGINAL refusal.
  assert.ok(proof.includes("$ciR1PollMs=$ciR1Clock.ElapsedMilliseconds - $ciR1PollStartMs\n" + READINESS_BLOCK + "\n"));
  assert.equal(proof.split("throw 'acq2b_scheduled_worker_not_active'").length - 1, 1);
  // Original action order: helper load, Inspect, root, receipts, Start, poll,
  // refusal, IgnoreNew Start, manual loser, drain poll, receipt accounting.
  let cursor = -1;
  for (const anchor of [
    ". (Join-Path $PSScriptRoot 'ignore-new-timing-evidence.ps1')",
    "$verified = & $manage -Mode Inspect | ConvertFrom-Json",
    "[void](New-Item -ItemType Directory -Path $root -Force)",
    "$beforeNames=@(Get-Receipts | ForEach-Object Name)",
    "Start-ScheduledTask -TaskName $taskName -TaskPath $taskPath",
    "for ($i=0;$i -lt 100;$i++) {",
    "throw 'acq2b_scheduled_worker_not_active'",
    "Start-ScheduledTask -TaskName $taskName -TaskPath $taskPath",
    "$worker --fixture-root $root --mode due",
    "for ($i=0;$i -lt 160;$i++) {",
    "throw 'acq2b_synthetic_task_still_running'",
    "throw 'acq2b_os_duplicate_or_burst_detected'",
  ]) {
    const next = proof.indexOf(anchor, cursor + 1);
    assert.ok(next > cursor, "action order changed at: " + anchor);
    cursor = next;
  }
  // No run-history or journal-run attribution in either file.
  for (const source of [proof, helper]) {
    assert.doesNotMatch(source, /LastRunTime|LastTaskResult|Get-ScheduledTaskInfo|\.runs\b|runs\.length/);
  }
  // The helper only formats and writes one stderr line.
  const code = helper.split(/\r?\n/).filter(line => !line.trim().startsWith("#")).join("\n");
  assert.doesNotMatch(code, /\b(?:Start|Stop|Register|Unregister|Set|Enable|Disable|Get)-ScheduledTask\b|Remove-Item|New-Item|Set-Content|Add-Content|Out-File|Test-Path|Get-ChildItem|Get-Content|Invoke-WebRequest|Invoke-RestMethod|Start-Process|StartNew|\$env:/);
  assert.equal(code.split("[Console]::Error.WriteLine(").length - 1, 1);
  assert.match(code, /"observationScope":"caller_temp_only"/);
});

test("CI-R1 M2 timing: real formatter output when the lock was and was not observed",
  { skip: noShell }, () => {
  const { out, err } = runPs([
    "[Console]::Out.WriteLine((Format-CiR1IgnoreNewTimingEvidence -StartCallMs ([long]37) " +
      "-FirstLockObservedMs ([long]10412) -PollMs ([long]10463) -PollAttempts 100))",
    "[Console]::Out.WriteLine((Format-CiR1IgnoreNewTimingEvidence -StartCallMs 52 " +
      "-FirstLockObservedMs $null -PollMs ([long]10871) -PollAttempts 100))",
    "foreach ($bad in @(@{s=-1;f=$null;p=1;a=100}, @{s='5';f=$null;p=1;a=100}," +
      " @{s=1;f=-3;p=1;a=100}, @{s=1;f=1.5;p=1;a=100}, @{s=1;f=$null;p=1;a=101}," +
      " @{s=[long]86400001;f=$null;p=1;a=100}, @{s=1;f=$null;p=$null;a=100})) {",
    "  try { [void](Format-CiR1IgnoreNewTimingEvidence -StartCallMs $bad.s " +
      "-FirstLockObservedMs $bad.f -PollMs $bad.p -PollAttempts $bad.a); " +
      "[Console]::Out.WriteLine('ACCEPTED') }",
    "  catch { [Console]::Out.WriteLine('REJECTED:' + [string]$_.Exception.Message) }",
    "}",
  ]);
  assert.deepEqual(err, [], "formatting alone must not write to stderr");
  assert.equal(out[0], expectedLine({ start: 37, firstLock: 10412, poll: 10463 }));
  assert.equal(out[1], expectedLine({ start: 52, firstLock: null, poll: 10871 }));
  for (const line of out.slice(0, 2)) {
    assert.deepEqual(Object.keys(JSON.parse(line.slice(PREFIX.length))), KEYS);
  }
  assert.deepEqual(out.slice(2), Array(7).fill("REJECTED:acq2b_ci_timing_evidence_invalid"));
});

test("CI-R1 M2 timing: readiness timeout emits one line and still throws the original refusal",
  { skip: noShell }, () => {
  const never = runTimeoutBlock({});
  assert.equal(never.err.length, 2, "timing line then launch line");
  assert.equal(never.err[0], expectedLine({ start: 41, firstLock: null, poll: 10512 }));
  assertUnavailableLaunchLine(never.err[1]);
  assert.deepEqual(never.out, ["ERROR:acq2b_scheduled_worker_not_active"]);
  const seen = runTimeoutBlock({ firstLock: "[long]9876" });
  assert.equal(seen.err.length, 2);
  assert.equal(seen.err[0], expectedLine({ start: 41, firstLock: 9876, poll: 10512 }));
  assertUnavailableLaunchLine(seen.err[1]);
  assert.deepEqual(seen.out, ["ERROR:acq2b_scheduled_worker_not_active"]);
  // A broken formatter or hostile values drop the evidence, never the refusal.
  const broken = runTimeoutBlock({
    override: ["function Format-CiR1IgnoreNewTimingEvidence { throw 'formatter_exploded' }"],
  });
  assert.equal(broken.err.length, 1, "only the independent launch line remains");
  assertUnavailableLaunchLine(broken.err[0]);
  assert.deepEqual(broken.out, ["ERROR:acq2b_scheduled_worker_not_active"]);
  const brokenLaunch = runTimeoutBlock({
    override: ["function Format-CiR1IgnoreNewLaunchEvidence { throw 'launch_formatter_exploded' }"],
  });
  assert.deepEqual(brokenLaunch.err, [expectedLine({ start: 41, firstLock: null, poll: 10512 })]);
  assert.deepEqual(brokenLaunch.out, ["ERROR:acq2b_scheduled_worker_not_active"]);
  const hostile = runTimeoutBlock({ start: "-1", firstLock: "'not-a-number'" });
  assert.equal(hostile.err.length, 1);
  assertUnavailableLaunchLine(hostile.err[0]);
  assert.deepEqual(hostile.out, ["ERROR:acq2b_scheduled_worker_not_active"]);
  // Failure-only: a ready worker emits nothing and continues.
  const ready = runTimeoutBlock({ ready: true });
  assert.deepEqual(ready.err, []);
  assert.deepEqual(ready.out, ["NO_THROW"]);
});

for (const { label, beforeCount, addedCount } of [
  { label: "accepts two new receipts below the limit", beforeCount: 2, addedCount: 2 },
  { label: "accepts two new receipts after retention rotates old ones", beforeCount: ACQ2B_STANDALONE_RECEIPT_LIMIT, addedCount: 2 },
  { label: "rejects an extra new receipt at the retention limit", beforeCount: ACQ2B_STANDALONE_RECEIPT_LIMIT, addedCount: 3 },
]) {
  test("CI-R1 IgnoreNew receipts: " + label, { skip: noShell }, (t) => {
    const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-acq2b-receipts-"));
    t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
    const before = path.join(fixture, "before");
    const after = path.join(fixture, "after");
    fs.mkdirSync(before);
    fs.mkdirSync(after);
    const writeReceipt = (dir, id, executorCalls) => writeBoundedSyntheticReceipt(dir, {
      version: ACQ2B_WORKER_VERSION,
      runId: "acq2b-00000000-0000-4000-8000-" + String(id).padStart(12, "0"),
      executorCalls, providerCalls: 0, oauthCalls: 0, productionWorldStateMutated: false,
    });
    for (let i = 1; i <= beforeCount; i++) writeReceipt(before, i, 0);
    for (const name of fs.readdirSync(before)) {
      const copy = path.join(after, name);
      fs.copyFileSync(path.join(before, name), copy);
      fs.utimesSync(copy, 1, 1);
    }
    for (let i = 0; i < addedCount; i++) writeReceipt(after, beforeCount + i + 1, i === 0 ? 1 : 0);
    assert.equal(fs.readdirSync(after).length, Math.min(ACQ2B_STANDALONE_RECEIPT_LIMIT, beforeCount + addedCount));

    const snapshotAt = proof.indexOf("function Get-Receipts {");
    const timingAt = proof.indexOf("# CI-R1 M2: ONE", snapshotAt);
    const drained = "if (-not $done) { throw 'acq2b_synthetic_task_still_running' }\n";
    const drainedAt = proof.indexOf(drained);
    assert.ok(snapshotAt >= 0 && timingAt > snapshotAt && drainedAt > timingAt);
    const { out, err } = runPs([
      "$taskName='synthetic-fixture'",
      "$root=" + quotePs(before),
      proof.slice(snapshotAt, timingAt),
      "$root=" + quotePs(after),
      "try {", proof.slice(drainedAt + drained.length),
      "} catch { [Console]::Out.WriteLine('ERROR:' + [string]$_.Exception.Message) }",
    ]);
    assert.deepEqual(err, []);
    assert.equal(out.length, 1);
    if (addedCount === 2) {
      const result = JSON.parse(out[0]);
      assert.equal(result.status, "verified");
      assert.equal(result.receiptsCreated, 2);
    } else {
      assert.deepEqual(out, ["ERROR:acq2b_os_duplicate_or_burst_detected"]);
    }
  });
}

const observerPath = path.join(repoRoot, "scripts/acq2b-windows/observe-natural-tick.ps1");

test("ACQ-2B natural tick: plan and unadmitted entry do not read Windows tasks", { skip: noShell }, () => {
  const { out, err } = runPs([
    "function Get-ScheduledTask { throw 'unexpected_task_read' }",
    "function Get-WinEvent { throw 'unexpected_history_read' }",
    "$env:GITHUB_ACTIONS='false'",
    "& " + quotePs(observerPath),
    "try { & " + quotePs(observerPath) + " -Observe -ExpectedTaskXmlSha256 ('a' * 64) } " +
      "catch { [Console]::WriteLine('ERROR:' + [string]$_.Exception.Message) }",
  ]);
  assert.deepEqual(err, []);
  assert.equal(JSON.parse(out[0]).readsTask, false);
  assert.equal(JSON.parse(out[0]).status, "plan");
  assert.equal(out[1], "ERROR:acq2b_observation_not_admitted");
});

test("ACQ-2B natural tick: stable matched history and a completed receipt are required", { skip: noShell }, () => {
  const { out, err } = runPs([
    ". " + quotePs(observerPath),
    "$due=[datetime]::new(2026,11,6,12,0,0,[DateTimeKind]::Utc)",
    "$instance='00000000-0000-4000-8000-000000000001'",
    "function event($record,$id,$offset,$guid) { [pscustomobject]@{record=$record;id=$id;utc=$due.AddSeconds($offset);instance=$guid} }",
    "$good=@((event 1 107 0 $instance),(event 2 100 1 $instance),(event 3 102 4 $instance))",
    "$manual=$good+@(event 4 110 2 $null)",
    "$foreign=@($good[0],(event 2 100 1 '00000000-0000-4000-8000-000000000002'),$good[2])",
    "$late=@((event 1 107 6 $instance),(event 2 100 7 $instance),(event 3 102 9 $instance))",
    "$changed=@($good[0],$good[1],(event 3 102 5 $instance))",
    "$missingId=@($good[0],$good[1],(event 3 102 4 $null))",
    "$duplicate=@($good[0],(event 1 100 1 $instance),$good[2])",
    "$empty=@()",
    "Resolve-TickEvidence $due $good @($good[2],$good[0],$good[1]) 1 | ConvertTo-Json -Compress",
    "Resolve-TickEvidence $due $manual $manual 1 | ConvertTo-Json -Compress",
    "Resolve-TickEvidence $due $foreign $foreign 1 | ConvertTo-Json -Compress",
    "Resolve-TickEvidence $due $late $late 1 | ConvertTo-Json -Compress",
    "Resolve-TickEvidence $due $good $changed 1 | ConvertTo-Json -Compress",
    "Resolve-TickEvidence $due $missingId $missingId 1 | ConvertTo-Json -Compress",
    "Resolve-TickEvidence $due $duplicate $duplicate 1 | ConvertTo-Json -Compress",
    "Resolve-TickEvidence $due $empty $empty 1 | ConvertTo-Json -Compress",
    "Resolve-TickEvidence $due $good $good 0 | ConvertTo-Json -Compress",
    "Resolve-TickEvidence $due $good $good 2 | ConvertTo-Json -Compress",
    "$clock=[Diagnostics.Stopwatch]::StartNew()",
    "Wait-TickOffset $clock ([datetime]::UtcNow) 0",
    "try { Wait-TickOffset $clock ([datetime]::UtcNow.AddSeconds(-30)) 0 } " +
      "catch { [Console]::WriteLine('ERROR:' + [string]$_.Exception.Message) }",
  ]);
  assert.deepEqual(err, []);
  const results = out.slice(0, -1).map(line => JSON.parse(line));
  assert.deepEqual(results.map(row => row.reason), [
    "none", "manual_start_seen", "instance_unconfirmed", "event_time_unconfirmed",
    "history_changed", "instance_unconfirmed", "history_not_unique", "history_not_unique",
    "receipt_unconfirmed", "receipt_unconfirmed",
  ]);
  assert.equal(results[0].status, "observed");
  assert.equal(results[0].receiptBinding, "isolated_window_only");
  for (const row of results.slice(1)) {
    assert.equal(row.status, "inconclusive");
    assert.equal(row.receiptBinding, "unknown");
  }
  assert.equal(out.at(-1), "ERROR:clock_discontinuity");
});

test("ACQ-2B natural tick: event query is exact and receipt fields retain their types", { skip: noShell }, () => {
  const { out, err } = runPs([
    ". " + quotePs(observerPath),
    "$from=[datetime]::new(2026,11,6,12,0,0,[DateTimeKind]::Utc)",
    "New-TickHistoryFilter $from $from.AddSeconds(45)",
    "$id='acq2b-00000000-0000-4000-8000-000000000001'",
    "$name='receipt-'+$id+'.json'",
    "$receipt=@{runId=$id;version='scheduled-acquisition-windows-worker-v1';status='completed';executorCalls=1;" +
      "providerCalls=0;oauthCalls=0;productionWorldStateMutated=$false}",
    "Test-TickReceipt $name $receipt",
    "Test-TickReceipt 'receipt-foreign.json' $receipt",
    "$receipt.executorCalls='1'; Test-TickReceipt $name $receipt",
    "$receipt.executorCalls=1; $receipt.providerCalls=1; Test-TickReceipt $name $receipt",
    "$receipt.providerCalls=0; $receipt.productionWorldStateMutated='false'; Test-TickReceipt $name $receipt",
  ]);
  assert.deepEqual(err, []);
  assert.match(out[0], /Provider\[@Name='Microsoft-Windows-TaskScheduler'\]/);
  assert.match(out[0], /Data\[@Name='TaskName'\]='\\Jarvis ACQ2B Synthetic Lifecycle'/);
  assert.match(out[0], /@SystemTime>='2026-11-06T12:00:00\.000Z' and @SystemTime<='2026-11-06T12:00:45\.000Z'/);
  assert.deepEqual(out.slice(1), ["True", "False", "False", "False", "False"]);
});

test("ACQ-2B natural tick: exact history reader validates normalized fixture events", { skip: noShell }, () => {
  const { out, err } = runPs([
    ". " + quotePs(observerPath),
    "$from=[datetime]::new(2026,11,6,12,0,0,[DateTimeKind]::Utc)",
    "$until=$from.AddSeconds(45)",
    "$script:fixtureTask='\\Jarvis ACQ2B Synthetic Lifecycle'",
    "$script:fixtureField='InstanceId'",
    "function Get-WinEvent {",
    "  [CmdletBinding()] param([string]$LogName,[string]$FilterXPath,[int]$MaxEvents)",
    "  if ($LogName -cne 'Microsoft-Windows-TaskScheduler/Operational' -or $MaxEvents -ne 8 -or " +
      "$FilterXPath -cne (New-TickHistoryFilter $from $until)) { throw 'unexpected_query' }",
    "  $data='<Event><EventData><Data Name=\"TaskName\">'+$script:fixtureTask+'</Data><Data Name=\"'+$script:fixtureField+'\">{00000000-0000-4000-8000-000000000001}</Data></EventData></Event>'",
    "  $row=[pscustomobject]@{Id=107;RecordId=8;TimeCreated=$from.AddSeconds(1);fixtureXml=$data}",
    "  $row | Add-Member -MemberType ScriptMethod -Name ToXml -Value { $this.fixtureXml }",
    "  $row",
    "}",
    "@(Read-TickHistory $from $until)[0].instance",
    "$script:fixtureField='TaskInstanceId'",
    "$null -eq @(Read-TickHistory $from $until)[0].instance",
    "$script:fixtureTask='\\Foreign Task'",
    "try { Read-TickHistory $from $until | Out-Null } " +
      "catch { [Console]::WriteLine('ERROR:' + [string]$_.Exception.Message) }",
  ]);
  assert.deepEqual(err, []);
  assert.deepEqual(out, ["00000000-0000-4000-8000-000000000001", "True", "ERROR:history_scope_invalid"]);
});

test("ACQ-2B natural tick: full observation distinguishes a stable task from a definition round trip",
  { skip: noShell }, (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-acq2b-observe-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  for (const scenario of ["stable", "definition_round_trip"]) {
    const parent = path.join(temp, scenario);
    fs.mkdirSync(path.join(parent, "jarvis-acq2b-default"), { recursive: true });
    const { out, err } = runPs([
      ". " + quotePs(observerPath),
      "$env:TEMP=" + quotePs(parent),
      "$script:fixtureRoot=Join-Path $env:TEMP 'jarvis-acq2b-default'",
      "$script:scenario=" + quotePs(scenario),
      "$script:due=[datetime]::UtcNow.AddSeconds(30)",
      "$script:taskReads=0; $script:exports=0; $script:infoReads=0; $script:waits=0; $script:historyReads=0",
      "$script:fixedXml='<Task>synthetic</Task>'",
      "$script:historyFilter=$null",
      "$sha=[Security.Cryptography.SHA256]::Create()",
      "$digest=[BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($script:fixedXml))).Replace('-','').ToLowerInvariant()",
      "$sha.Dispose()",
      "function Get-ScheduledTask {",
      "  [CmdletBinding()] param([string]$TaskName,[string]$TaskPath)",
      "  if ($TaskName -cne $script:TickTaskName -or $TaskPath -cne $script:TickTaskPath) { throw 'unexpected_task' }",
      "  $script:taskReads++",
      "  [pscustomobject]@{TaskName=$TaskName;TaskPath=$TaskPath;State='Ready'}",
      "}",
      "function Export-ScheduledTask {",
      "  [CmdletBinding()] param([string]$TaskName,[string]$TaskPath)",
      "  if ($TaskName -cne $script:TickTaskName -or $TaskPath -cne $script:TickTaskPath) { throw 'unexpected_export' }",
      "  $script:exports++",
      "  $script:fixedXml",
      "}",
      "function Get-ScheduledTaskInfo {",
      "  [CmdletBinding()] param([Parameter(ValueFromPipeline)]$Task)",
      "  process {",
      "    if ($Task.TaskName -cne $script:TickTaskName) { throw 'unexpected_info' }",
      "    $script:infoReads++",
      "    [pscustomobject]@{NextRunTime=$script:due}",
      "  }",
      "}",
      "function Wait-TickOffset($Clock,$WallStart,$OffsetMs) {",
      "  $script:waits++",
      "  if ($script:waits -ne 1) { return }",
      "  $runId='acq2b-00000000-0000-4000-8000-000000000001'",
      "  $file=Join-Path $script:fixtureRoot ('receipt-'+$runId+'.json')",
      "  $receipt=@{runId=$runId;version='scheduled-acquisition-windows-worker-v1';status='completed';" +
        "executorCalls=1;providerCalls=0;oauthCalls=0;productionWorldStateMutated=$false}",
      "  [IO.File]::WriteAllText($file,($receipt | ConvertTo-Json -Compress))",
      "  [IO.File]::SetLastWriteTimeUtc($file,$script:due.AddSeconds(4))",
      "}",
      "function New-TickFixtureEvent([int]$Record,[int]$Id,[int]$Offset,[bool]$HasInstance) {",
      "  $data='<Data Name=\"TaskName\">'+$script:TickTaskPath+$script:TickTaskName+'</Data>'",
      "  if ($HasInstance) { $data+='<Data Name=\"InstanceId\">{00000000-0000-4000-8000-000000000001}</Data>' }",
      "  $row=[pscustomobject]@{Id=$Id;RecordId=$Record;TimeCreated=$script:due.AddSeconds($Offset);" +
        "fixtureXml='<Event><EventData>'+$data+'</EventData></Event>'}",
      "  $row | Add-Member -MemberType ScriptMethod -Name ToXml -Value { $this.fixtureXml }",
      "  $row",
      "}",
      "function Get-WinEvent {",
      "  [CmdletBinding()] param([string]$LogName,[string]$FilterXPath,[int]$MaxEvents)",
      "  if ($LogName -cne 'Microsoft-Windows-TaskScheduler/Operational' -or $MaxEvents -ne 8) { throw 'unexpected_query' }",
      "  $script:historyReads++",
      "  if ($null -eq $script:historyFilter) { $script:historyFilter=$FilterXPath }",
      "  elseif ($script:historyFilter -cne $FilterXPath) { throw 'window_changed' }",
      "  New-TickFixtureEvent 1 107 0 $true",
      "  New-TickFixtureEvent 2 100 1 $true",
      "  New-TickFixtureEvent 3 102 4 $true",
      "  if ($script:scenario -eq 'definition_round_trip' -and $FilterXPath -match '\\bEventID=140\\b') {",
      "    New-TickFixtureEvent 4 140 2 $false",
      "  }",
      "}",
      "Invoke-TickObservation $digest | ConvertTo-Json -Compress",
      "($script:taskReads,$script:exports,$script:infoReads,$script:waits,$script:historyReads) -join ','",
    ]);
    assert.deepEqual(err, []);
    assert.equal(out[1], "2,2,1,2,2", "the same exact history window and task definition must be checked twice");
    const result = JSON.parse(out[0]);
    assert.equal(result.status, scenario === "stable" ? "observed" : "inconclusive", scenario);
    assert.equal(result.reason, scenario === "stable" ? "none" : "task_definition_changed", scenario);
  }
});

const pinManagerPath = path.join(repoRoot, "scripts/acq2b-windows/manage-synthetic-task.ps1");

test("ACQ-2B observation pin: refuses non-hosted entry before task reads", { skip: noShell }, () => {
  const { out, err } = runPs([
    "function Get-ScheduledTask { throw 'unexpected_task_read' }",
    "function Export-ScheduledTask { throw 'unexpected_export' }",
    "$env:GITHUB_ACTIONS='false'",
    "try { & " + quotePs(pinManagerPath) + " -Mode InspectForObservation } " +
      "catch { [Console]::WriteLine('ERROR:' + [string]$_.Exception.Message) }",
  ]);
  assert.deepEqual(err, []);
  assert.deepEqual(out, ["ERROR:acq2b_observation_pin_not_admitted"]);
});

test("ACQ-2B observation pin: only stable XML around the fixed verified Ready task is pinned",
  { skip: noShell }, () => {
    const source = fs.readFileSync(pinManagerPath, "utf8");
    const start = source.indexOf("function Get-ExactTaskXml {");
    const end = source.indexOf("if ($Mode -eq 'InspectForObservation') {", start);
    assert.ok(start >= 0 && end > start);
    const { out, err } = runPs([
      source.slice(start, end),
      "$taskName='Jarvis ACQ2B Synthetic Lifecycle'; $taskPath='\\'",
      "$script:reads=@(); $script:case='valid'; $script:exports=0",
      "function Export-ScheduledTask {",
      "  [CmdletBinding()] param([string]$TaskName,[string]$TaskPath)",
      "  if ($TaskName -cne $taskName -or $TaskPath -cne $taskPath) { throw 'unexpected_export' }",
      "  $script:reads+='export'; $script:exports++",
      "  if ($script:case -eq 'drift' -and $script:exports -eq 2) { '<Task>changed</Task>' }",
      "  elseif ($script:case -eq 'missing_xml') { '' } else { '<Task>synthetic</Task>' }",
      "}",
      "function Get-ExactTask {",
      "  $script:reads+='task'",
      "  [pscustomobject]@{State=if($script:case -eq 'running'){'Running'}else{'Ready'}}",
      "}",
      "function Assert-SafeTask($task,$interval) {",
      "  if ($interval -ne 5) { throw 'unexpected_interval' }",
      "  $script:reads+='verify'",
      "  if ($script:case -eq 'substituted_task') { throw 'acq2b_task_action_mismatch' }",
      "}",
      "foreach ($mode in @('valid','drift','running','substituted_task','missing_xml')) {",
      "  $script:case=$mode; $script:reads=@(); $script:exports=0",
      "  try { Get-Acq2bObservationPin | ConvertTo-Json -Compress }",
      "  catch { [Console]::WriteLine('ERROR:' + [string]$_.Exception.Message) }",
      "  [Console]::WriteLine($script:reads -join ',')",
      "}",
    ]);
    assert.deepEqual(err, []);
    const digest = createHash("sha256").update("<Task>synthetic</Task>").digest("hex");
    assert.deepEqual(JSON.parse(out[0]), {
      version: "acq2b-observation-pin-v1", status: "verified",
      taskXmlSha256: digest, configuredIntervalMinutes: 5,
    });
    assert.deepEqual(out.slice(1), [
      "export,task,verify,export",
      "ERROR:acq2b_observation_task_xml_changed", "export,task,verify,export",
      "ERROR:acq2b_observation_task_not_ready", "export,task,verify",
      "ERROR:acq2b_task_action_mismatch", "export,task,verify",
      "ERROR:acq2b_task_xml_unavailable", "export",
    ]);
  });
