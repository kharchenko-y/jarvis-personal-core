// ACQ2B_HOSTED_HISTORY_PREFLIGHT_01: offline checks for enabling the Task
// Scheduler Operational history channel before the hosted natural-tick proof
// installs its synthetic task. Nothing here reads or changes Windows Task
// Scheduler or the Windows Event Log: Get-WinEvent, Get-ScheduledTask,
// Start-ScheduledTask, Start-Sleep, the manager, the observer and the single
// wevtutil call are stubs. Executed by a real PowerShell host (Windows
// PowerShell 5.1 on win32, pwsh elsewhere when installed) on synthetic values.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const scriptsDir = path.join(repoRoot, "scripts/acq2b-windows");
const runnerPath = path.join(scriptsDir, "run-hosted-natural-tick-proof.ps1");
const helperPath = path.join(scriptsDir, "scheduler-history-preflight.ps1");
const observerPath = path.join(scriptsDir, "observe-natural-tick.ps1");
const SECRET_NAMES = ["VU_MOODLE_TOKEN", "GMAIL_ACCESS_TOKEN", "GMAIL_REFRESH_TOKEN", "GMAIL_READONLY_REFRESH_TOKEN",
  "GMAIL_OAUTH_CLIENT_ID", "GMAIL_OAUTH_CLIENT_SECRET", "GOOGLE_GMAIL_REFRESH_TOKEN", "GOOGLE_CALENDAR_REFRESH_TOKEN",
  "JARVIS_EXTERNAL_WRITE_AUTHORIZED", "JARVIS_ALLOW_WRITES", "JARVIS_ALLOW_EXTERNAL_WRITES"];

function findPowerShell() {
  if (process.platform === "win32") {
    const exe = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    return fs.existsSync(exe) ? { exe, args: ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass"] } : null;
  }
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, "pwsh");
    try { fs.accessSync(candidate, fs.constants.X_OK); return { exe: candidate, args: ["-NoProfile", "-NonInteractive"] }; } catch {}
  }
  return null;
}
const shell = findPowerShell();
const noShell = shell ? false : "no PowerShell host (powershell.exe on Windows, pwsh elsewhere)";
const quotePs = (value) => "'" + value.replaceAll("'", "''") + "'";

function runPs(lines, cwd = os.tmpdir()) {
  const script = ["$ErrorActionPreference='Stop'", "Set-StrictMode -Version Latest", "$ProgressPreference='SilentlyContinue'", ...lines].join("\n");
  const env = { ...process.env, JARVIS_OPERATION_MODE: "halt", JARVIS_ALLOW_NETWORK: "false",
    POWERSHELL_TELEMETRY_OPTOUT: "1", POWERSHELL_UPDATECHECK: "Off" };
  for (const name of SECRET_NAMES) delete env[name];
  const result = spawnSync(shell.exe, [...shell.args, "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")],
    { cwd, env, encoding: "utf8", timeout: 120_000, windowsHide: true });
  assert.equal(result.error, undefined, "PowerShell host could not run");
  assert.equal(result.status, 0, "PowerShell harness exit=" + result.status + " " + result.stderr);
  return { out: result.stdout.split(/\r?\n/).filter(Boolean), err: result.stderr.split(/\r?\n/).filter(Boolean) };
}

// Scripted channel state: each read dequeues one value; "THROW" makes the
// read fail. The enable command returns `enable` (an exit code) or throws.
function stubLines({ reads, enable, taskLookup }) {
  const items = reads.map((value) => (value === "THROW" ? "'THROW'" : typeof value === "string" ? quotePs(value) : value ? "$true" : "$false"));
  return [
    "$global:Acq2bLog = [Collections.Generic.List[string]]::new()",
    "$global:Acq2bReads = [Collections.Generic.Queue[object]]::new()",
    ...items.map((item) => "$global:Acq2bReads.Enqueue(" + item + ")"),
    "function global:Get-WinEvent { [CmdletBinding()] param([string]$ListLog, [string]$LogName, [string]$FilterXPath, [int]$MaxEvents)",
    "  if ($ListLog -cne 'Microsoft-Windows-TaskScheduler/Operational') { throw 'unexpected_log' }",
    "  $global:Acq2bLog.Add('read')",
    "  if ($global:Acq2bReads.Count -eq 0) { throw 'no_scripted_read' }",
    "  $value = $global:Acq2bReads.Dequeue()",
    "  if ($value -is [string] -and $value -ceq 'THROW') { throw 'synthetic_read_failure' }",
    "  [pscustomobject]@{ LogName = $ListLog; IsEnabled = $value } }",
    "function global:Invoke-Acq2bStubEnable { $global:Acq2bLog.Add('enable')",
    enable === "THROW" ? "  throw 'synthetic_enable_failure' }" : "  return [int]" + enable + " }",
    "function global:Get-ScheduledTask { [CmdletBinding()] param($TaskName, $TaskPath) throw 'legacy_task_lookup' }",
    "function global:Get-CimInstance { [CmdletBinding()] param($Namespace, $ClassName, $Filter)",
    "  if ($Namespace -cne 'Root/Microsoft/Windows/TaskScheduler' -or $ClassName -cne 'MSFT_ScheduledTask' -or",
    "      $Filter -cne \"TaskName = 'Jarvis ACQ2B Synthetic Lifecycle' AND TaskPath = '\\\\'\") { throw 'unexpected_query' }",
    "  $global:Acq2bLog.Add('task-read')",
    // taskLookup: one outcome for every lookup, or a per-call sequence.
    "  $outcome = if ($global:Acq2bLookups.Count -gt 0) { $global:Acq2bLookups.Dequeue() } else { $global:Acq2bLookupDefault }",
    "  if ($outcome -ceq 'present') { [pscustomobject]@{ TaskName = 'Jarvis ACQ2B Synthetic Lifecycle' } }",
    "  elseif ($outcome -ceq 'error') { throw 'synthetic_lookup_error' } }",
    "$global:Acq2bLookups = [Collections.Generic.Queue[string]]::new()",
    ...(Array.isArray(taskLookup) ? taskLookup : []).map((value) => "$global:Acq2bLookups.Enqueue(" + quotePs(value) + ")"),
    "$global:Acq2bLookupDefault = " + quotePs(Array.isArray(taskLookup) ? "absent" : (taskLookup ?? "absent")),
    "function global:Start-ScheduledTask { [CmdletBinding()] param($TaskName, $TaskPath) $global:Acq2bLog.Add('MANUAL_START') }",
    "function global:Start-Sleep { [CmdletBinding()] param($Milliseconds, $Seconds) }",
  ];
}

// The four required cases plus failing reads; the same table drives both levels.
const CASES = [
  { label: "channel already enabled", reads: [true], enable: 0,
    helper: { status: "ready", reason: "history_already_enabled", enableAttempted: false }, log: "read" },
  { label: "enable succeeded", reads: [false, true], enable: 0,
    helper: { status: "ready", reason: "history_enabled_by_preflight", enableAttempted: true }, log: "read,enable,read" },
  { label: "enable command returned an error", reads: [false], enable: 5,
    helper: { status: "refused", reason: "scheduler_history_enable_failed", enableAttempted: true }, log: "read,enable" },
  { label: "enable command succeeded but the channel stayed off", reads: [false, false], enable: 0,
    helper: { status: "refused", reason: "scheduler_history_still_disabled", enableAttempted: true }, log: "read,enable,read" },
  { label: "enable command threw", reads: [false], enable: "THROW",
    helper: { status: "refused", reason: "scheduler_history_enable_failed", enableAttempted: true }, log: "read,enable" },
  { label: "first read failed", reads: ["THROW"], enable: 0,
    helper: { status: "refused", reason: "scheduler_history_unreadable", enableAttempted: false }, log: "read" },
  { label: "IsEnabled is not a boolean", reads: ["True"], enable: 0,
    helper: { status: "refused", reason: "scheduler_history_unreadable", enableAttempted: false }, log: "read" },
  { label: "re-read after enable failed", reads: [false, "THROW"], enable: 0,
    helper: { status: "refused", reason: "scheduler_history_unreadable", enableAttempted: true }, log: "read,enable,read" },
];

for (const item of CASES) {
  test("ACQ-2B history preflight helper: " + item.label, { skip: noShell }, () => {
    const { out, err } = runPs([
      ...stubLines(item),
      ". " + quotePs(helperPath),
      "function Invoke-Acq2bHistoryEnableCommand { Invoke-Acq2bStubEnable }",
      "Invoke-Acq2bSchedulerHistoryPreflight | ConvertTo-Json -Compress",
      "[Console]::Out.WriteLine('LOG:' + ($global:Acq2bLog -join ','))",
    ]);
    assert.deepEqual(err, []);
    assert.deepEqual(JSON.parse(out[0]), item.helper);
    assert.equal(out[1], "LOG:" + item.log, "exactly one enable attempt at most, no retry");
  });
}

// Real runner from the repository, copied with the real helper into an
// isolated directory next to a stub manager and stub observer. The copied
// helper only redefines Invoke-Acq2bHistoryEnableCommand, so the real
// Read-Acq2bHistoryEnabled (via the stub Get-WinEvent) and decision logic run.
function runRunner(item, { runner = runnerPath } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "acq2b-history-preflight-"));
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "acq2b-history-temp-"));
  try {
    if (item.fixtureRoot === "existing") fs.mkdirSync(path.join(temp, "jarvis-acq2b-default"));
    fs.copyFileSync(runner, path.join(dir, "run-hosted-natural-tick-proof.ps1"));
    fs.writeFileSync(path.join(dir, "scheduler-history-preflight.ps1"), fs.readFileSync(helperPath, "utf8") +
      "\nfunction Invoke-Acq2bHistoryEnableCommand { Invoke-Acq2bStubEnable }\n");
    fs.writeFileSync(path.join(dir, "manage-synthetic-task.ps1"), [
      "param([string]$Mode, [int]$IntervalMinutes)",
      "$global:Acq2bLog.Add('manager:' + $Mode)",
      "switch ($Mode) {",
      "  'Install' { '{\"status\":\"installed\"}' }",
      "  'InspectForObservation' { '{\"status\":\"verified\",\"taskXmlSha256\":\"' + ('a' * 64) + '\"}' }",
      "  'Remove' { '{\"status\":\"removed\",\"syntheticFixtureAbsent\":true}' }",
      "  default { throw 'unexpected_manager_mode' } }",
    ].join("\n"));
    fs.writeFileSync(path.join(dir, "observe-natural-tick.ps1"), [
      "param([switch]$Observe, [string]$ExpectedTaskXmlSha256)",
      "$global:Acq2bLog.Add('observe')",
      "$global:LASTEXITCODE = 0",
      "'{\"version\":\"acq2b-natural-tick-observation-v1\",\"status\":\"observed\",\"reason\":\"none\",\"receiptBinding\":\"isolated_window_only\"}'",
    ].join("\n"));
    const { out, err } = runPs([
      ...stubLines(item),
      // Synthetic admission values exist only inside this harness process.
      "$env:OS='Windows_NT'; $env:GITHUB_ACTIONS='true'; $env:RUNNER_ENVIRONMENT='github-hosted'",
      "$env:GITHUB_EVENT_NAME='push'; $env:GITHUB_REF='refs/heads/codex/acq2b-natural-tick-proof-exact-absence'; $env:GITHUB_RUN_ATTEMPT='1'",
      "$env:TEMP=" + quotePs(item.fixtureRoot === "relative" ? "relative-temp" : temp),
      "$global:LASTEXITCODE = 0",
      "$receipt = & " + quotePs(path.join(dir, "run-hosted-natural-tick-proof.ps1")),
      "$code = $LASTEXITCODE",
      "[Console]::Out.WriteLine('RECEIPT:' + (@($receipt) -join ''))",
      "[Console]::Out.WriteLine('EXIT:' + $code)",
      "[Console]::Out.WriteLine('LOG:' + ($global:Acq2bLog -join ','))",
    ], dir);
    assert.deepEqual(err, []);
    const get = (prefix) => out.find((line) => line.startsWith(prefix))?.slice(prefix.length);
    return { receipt: JSON.parse(get("RECEIPT:")), exit: Number(get("EXIT:")), log: get("LOG:").split(",").filter(Boolean) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

const READY_TAIL = ["task-read", "manager:Install", "manager:InspectForObservation", "observe",
  "manager:InspectForObservation", "manager:Remove", "task-read"];

for (const item of CASES) {
  test("ACQ-2B hosted runner with history preflight: " + item.label, { skip: noShell }, () => {
    const { receipt, exit, log } = runRunner(item);
    const historyLog = item.log.split(",");
    assert.equal(log.includes("MANUAL_START"), false, "never a manual Start");
    if (item.helper.status === "ready") {
      assert.deepEqual(receipt, { status: "observed", reason: "none", history: item.helper.reason,
        receiptBinding: "isolated_window_only", cleanup: "removed" });
      assert.equal(exit, 0);
      assert.deepEqual(log, [...historyLog, ...READY_TAIL], "history first, then exactly one Install and one natural observation");
    } else {
      assert.deepEqual(receipt, { status: "inconclusive", reason: item.helper.reason, history: item.helper.reason,
        receiptBinding: "unknown", cleanup: "not_installed" });
      assert.equal(exit, 1);
      assert.deepEqual(log, historyLog, "stopped before any task read, Install or observation");
    }
  });
}

test("ACQ-2B hosted runner: unadmitted entry reads and enables nothing", { skip: noShell }, () => {
  const { out, err } = runPs([
    ...stubLines({ reads: [false, true], enable: 0 }),
    "$env:GITHUB_ACTIONS='false'",
    "try { & " + quotePs(runnerPath) + " } catch { [Console]::Out.WriteLine('ERROR:' + [string]$_.Exception.Message) }",
    "[Console]::Out.WriteLine('LOG:' + ($global:Acq2bLog -join ','))",
  ]);
  assert.deepEqual(err, []);
  assert.deepEqual(out, ["ERROR:acq2b_hosted_tick_not_admitted", "LOG:"]);
});

test("ACQ-2B history preflight: one fixed channel, one enable command, no manual start anywhere", () => {
  const runner = fs.readFileSync(runnerPath, "utf8");
  const helper = fs.readFileSync(helperPath, "utf8");
  const observer = fs.readFileSync(observerPath, "utf8");
  const workflow = fs.readFileSync(path.join(repoRoot, ".github/workflows/acq2b-natural-tick-proof.yml"), "utf8");
  for (const [name, text] of [["runner", runner], ["helper", helper], ["observer", observer]]) {
    assert.doesNotMatch(text, /Start-ScheduledTask|schtasks|\/run\b|\.Run\(/i, name + ": no manual start");
  }
  assert.equal((runner.match(/-Mode Install\b/g) || []).length, 1, "exactly one Install");
  assert.ok(runner.indexOf("Invoke-Acq2bSchedulerHistoryPreflight") < runner.indexOf("if (!(Test-ExactTaskAbsent))"),
    "history preflight runs before the task-absence check and Install");
  assert.ok(runner.indexOf("acq2b_hosted_tick_not_admitted") < runner.indexOf("scheduler-history-preflight.ps1"),
    "helper is loaded only after the hosted admission check");
  // The helper names exactly one channel and only ever enables it.
  assert.deepEqual([...new Set(helper.match(/Microsoft-Windows-[A-Za-z]+\/[A-Za-z]+/g))], ["Microsoft-Windows-TaskScheduler/Operational"]);
  assert.equal((helper.match(/'wevtutil\.exe'/g) || []).length, 1, "one command, from the system directory");
  assert.match(helper, /Join-Path \(\[Environment\]::SystemDirectory\) 'wevtutil\.exe'/);
  assert.match(helper, /& \$exe 'set-log' \$script:Acq2bHistoryLogName '\/enabled:true'/);
  assert.doesNotMatch(helper, /enabled:false|clear-log|\bcl\b|Remove-|Set-ItemProperty|New-ItemProperty/i);
  assert.match(workflow, /runs-on: windows-latest/);
  assert.match(workflow, /github\.run_attempt == '1'/);
});

test("ACQ-2B preflight stops on an exact task match before installation", { skip: noShell }, () => {
  const { receipt, exit, log } = runRunner({ ...CASES[0], taskLookup: "present" });
  assert.equal(receipt.reason, "task_already_exists");
  assert.equal(receipt.cleanup, "not_installed");
  assert.equal(exit, 1);
  assert.deepEqual(log, ["read", "task-read"]);
});

test("ACQ-2B preflight refuses an unavailable exact lookup", { skip: noShell }, () => {
  const { receipt, exit, log } = runRunner({ ...CASES[0], taskLookup: "error" });
  assert.equal(receipt.reason, "task_lookup_unavailable");
  assert.equal(receipt.cleanup, "not_installed");
  assert.equal(exit, 1);
  assert.deepEqual(log, ["read", "task-read"]);
});

test("ACQ-2B preflight distinguishes an invalid fixture root", { skip: noShell }, () => {
  const { receipt, exit, log } = runRunner({ ...CASES[0], fixtureRoot: "relative" });
  assert.equal(receipt.reason, "fixture_preflight_unavailable");
  assert.equal(receipt.cleanup, "not_installed");
  assert.equal(exit, 1);
  assert.deepEqual(log, ["read", "task-read"]);
});

test("ACQ-2B preflight refuses an existing fixture", { skip: noShell }, () => {
  const { receipt, exit, log } = runRunner({ ...CASES[0], fixtureRoot: "existing" });
  assert.equal(receipt.reason, "fixture_already_exists");
  assert.equal(receipt.cleanup, "not_installed");
  assert.equal(exit, 1);
  assert.deepEqual(log, ["read", "task-read"]);
});

// ACQ2B_HOSTED_EXACT_ABSENCE_02: the second exact lookup (after Remove) must
// also confirm absence; a found task or a lookup error leaves cleanup unconfirmed.
test("ACQ-2B cleanup: a task still found after Remove leaves cleanup unconfirmed (exit 1)", { skip: noShell }, () => {
  const { receipt, exit, log } = runRunner({ ...CASES[0], taskLookup: ["absent", "present"] });
  assert.deepEqual({ status: receipt.status, cleanup: receipt.cleanup, exit }, { status: "observed", cleanup: "unconfirmed", exit: 1 });
  assert.equal(log.filter((entry) => entry === "manager:Install").length, 1);
  assert.equal(log.at(-1), "task-read");
});

test("ACQ-2B cleanup: an exact lookup error after Remove leaves cleanup unconfirmed (exit 1)", { skip: noShell }, () => {
  const { receipt, exit } = runRunner({ ...CASES[0], taskLookup: ["absent", "error"] });
  assert.deepEqual({ status: receipt.status, cleanup: receipt.cleanup, exit }, { status: "observed", cleanup: "unconfirmed", exit: 1 });
});

test("ACQ-2B exact lookup: confirmed absence and a clean fixture are the only path to Install", { skip: noShell }, () => {
  const outcomes = {};
  for (const [label, item] of Object.entries({
    absent: { ...CASES[0] }, present: { ...CASES[0], taskLookup: "present" }, error: { ...CASES[0], taskLookup: "error" },
    fixtureExists: { ...CASES[0], fixtureRoot: "existing" }, fixtureRelative: { ...CASES[0], fixtureRoot: "relative" },
  })) {
    const { receipt, log } = runRunner(item);
    outcomes[label] = receipt.reason + ":" + log.filter((entry) => entry === "manager:Install").length;
  }
  assert.deepEqual(outcomes, { absent: "none:1", present: "task_already_exists:0", error: "task_lookup_unavailable:0",
    fixtureExists: "fixture_already_exists:0", fixtureRelative: "fixture_preflight_unavailable:0" });
});

test("ACQ-2B workflow: one-shot binding to branch creation and the first attempt, same branch everywhere", () => {
  const runner = fs.readFileSync(runnerPath, "utf8");
  const workflow = fs.readFileSync(path.join(repoRoot, ".github/workflows/acq2b-natural-tick-proof.yml"), "utf8");
  const self = fs.readFileSync(fileURLToPath(import.meta.url), "utf8");
  const branch = (workflow.match(/^on:\n  push:\n    branches:\n      - (\S+)\n\n/m) || [])[1];
  assert.ok(branch, "the only trigger is push to exactly one branch");
  assert.doesNotMatch(workflow, /workflow_dispatch|schedule:|pull_request|repository_dispatch|workflow_call|workflow_run/);
  assert.match(workflow, /^    if: github\.event\.created == true && github\.run_attempt == '1'$/m);
  assert.match(workflow, /^permissions:\n  contents: read$/m);
  assert.match(workflow, /persist-credentials: false/);
  assert.equal((runner.match(/\$env:GITHUB_REF -cne 'refs\/heads\/([^']+)'/) || [])[1], branch, "runner admits exactly the workflow branch");
  assert.match(runner, /\$env:GITHUB_RUN_ATTEMPT -cne '1'/);
  assert.match(runner, /\$env:GITHUB_EVENT_NAME -cne 'push'/);
  assert.ok(self.includes("$env:GITHUB_REF='refs/heads/" + branch + "'"), "harness uses the same branch");
});
