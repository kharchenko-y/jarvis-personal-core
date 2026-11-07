// CI-R1 M2b v4 (#132): offline checks for the failure-only exact-task
// observation emitted by prove-ignore-new.ps1 at readiness timeout.
// Synthetic instances only: no Task Scheduler COM, CIM, provider or network.
// The helper reports, for the EXACT task path, two snapshots of running
// instances (count + ms since the Start call) and the result of comparing
// their InstanceGuids. Processes are never read: the host -> launcher ->
// worker chain and attribution to this Start call stay "unknown".
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const helperPath = path.join(repoRoot, "scripts/acq2b-windows/ignore-new-launch-evidence.ps1");
const helper = fs.readFileSync(helperPath, "utf8");
const proof = fs.readFileSync(path.join(repoRoot, "scripts/acq2b-windows/prove-ignore-new.ps1"), "utf8");
const PREFIX = "CI_R1_IGNORE_NEW_LAUNCH ";
const KEYS = ["version", "clock", "scope", "firstSnapshotSinceCallStartMs", "firstInstanceCount",
  "secondSnapshotSinceCallStartMs", "secondInstanceCount", "instanceGuidComparison",
  "startCallAttribution", "launchChain", "errorCode"];
const GUID_HEX = /[0-9a-f]{8}-[0-9a-f]{4}/i;
const PIDS = ["4242", "5151", "6161", "7777"];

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
    try { fs.accessSync(candidate, fs.constants.X_OK); return { exe: candidate, args: ["-NoProfile", "-NonInteractive"] }; }
    catch {}
  }
  return null;
}
const shell = findPowerShell();
const noShell = shell ? false : "no PowerShell host (powershell.exe on Windows, pwsh elsewhere)";
const quotePs = value => "'" + value.replaceAll("'", "''") + "'";

// Synthetic world. Start call at 2026-11-04T17:11:44.000Z (the PR #172 shape).
// Ops(reads, times, procs): successive results of the exact-task instance
// read ('ERR' throws a read error) and successive NowUtc values (ms after the
// call). Process ops exist only so an older helper that reads processes can
// run; a correct helper never calls them (counted in $global:processReads).
const HARNESS = [
  "$ErrorActionPreference='Stop'", "Set-StrictMode -Version Latest",
  // Harness only: Windows PowerShell 5.1 can emit progress records as CLIXML
  // on stderr under -EncodedCommand, which would break the strict stderr checks.
  "$ProgressPreference='SilentlyContinue'",
  "$call=[DateTime]::SpecifyKind([DateTime]'2026-11-04T17:11:44.000', 'Utc')",
  "$G1='{1F2E3D4C-5B6A-4789-8ABC-DEF012345678}'", "$G2='{AAAAAAAA-5B6A-4789-8ABC-DEF012345678}'",
  "function I([string]$g,[long]$engine=4242){ @{ guid=$g; enginePid=$engine } }",
  "function P([long]$id,[long]$pp,[string]$n,[double]$ms){ @{ processId=$id; ppid=$pp; name=$n; creationUtc=$call.AddMilliseconds($ms) } }",
  "$hostP=P 4242 900 'wscript.exe' 220", "$launchP=P 5151 4242 'powershell.exe' 640", "$workerP=P 6161 5151 'node.exe' 9480",
  "$global:processReads=0",
  "function Ops($reads,$times,$procs=@()){ $r=$reads; $t=$times; $p=$procs; $st=@{ i=0; n=0 };" +
    " @{ NowUtc={ $v=$t[[Math]::Min($st.n,$t.Count-1)]; $st.n++; $call.AddMilliseconds($v) }.GetNewClosure();" +
    " Instances={ param($n,$path) $x=$r[[Math]::Min($st.i,$r.Count-1)]; $st.i++; if($x -is [string] -and $x -eq 'ERR'){ throw 'unavailable' }; return ,@($x) }.GetNewClosure();" +
    " ProcessById={ param($id) $global:processReads++; return ,@(@($p) | Where-Object { $_.processId -eq $id }) }.GetNewClosure();" +
    " ChildProcesses={ param($pp,$n) $global:processReads++; return ,@(@($p) | Where-Object { $_.ppid -eq $pp -and $_.name -ieq $n }) }.GetNewClosure() } }",
  "function Say($ops){ [Console]::Out.WriteLine((Get-CiR1IgnoreNewLaunchEvidenceLine -Ops $ops -CallStartUtc $call -TaskName 'Jarvis ACQ2B Synthetic Lifecycle' -TaskPath '\\')) }",
];
function runPs(lines) {
  const script = [...HARNESS.slice(0, 3), ". " + quotePs(helperPath), ...HARNESS.slice(3), ...lines].join("\n");
  const env = { ...process.env, JARVIS_OPERATION_MODE: "halt", JARVIS_ALLOW_NETWORK: "false",
    POWERSHELL_TELEMETRY_OPTOUT: "1", POWERSHELL_UPDATECHECK: "Off" };
  const result = spawnSync(shell.exe, [...shell.args, "-EncodedCommand",
    Buffer.from(script, "utf16le").toString("base64")], {
    cwd: os.tmpdir(), env, encoding: "utf8", timeout: 60_000, windowsHide: true });
  assert.equal(result.error, undefined, "PowerShell host could not run");
  assert.equal(result.status, 0, "harness exit=" + result.status + " " + result.stderr);
  return { out: result.stdout.split(/\r?\n/).filter(Boolean), err: result.stderr.split(/\r?\n/).filter(Boolean) };
}
const parse = line => { assert.ok(line.startsWith(PREFIX), line); return JSON.parse(line.slice(PREFIX.length)); };
const stripComments = text => text.split(/\r?\n/).filter(line => !line.trim().startsWith("#")).join("\n");
function assertPrivate(line) {
  for (const pid of PIDS) assert.ok(!line.includes(pid), "never emits a PID");
  assert.doesNotMatch(line, GUID_HEX, "never emits an instance GUID");
}

test("CI-R1 M2b v4: reads only exact-task instance GUIDs; no process, CIM, EnginePID or command-line access", () => {
  const code = stripComments(helper);
  assert.doesNotMatch(code, /\b(?:Start|Stop|Register|Unregister|Set|Enable|Disable)-ScheduledTask\b|Stop-Process|Invoke-CimMethod|Remove-Item|New-Item|Set-Content|Out-File|Invoke-WebRequest|Start-Process|\.(?:Run|RunEx|Stop|RegisterTask|RegisterTaskDefinition|DeleteTask)\(|\$env:/);
  assert.doesNotMatch(code, /Cim|Win32_Process|Get-WmiObject|Get-Process|EnginePID|ProcessId|CommandLine|ExecutablePath|GetOwner|Environment|\bLIKE\b/i,
    "no process enumeration and no EnginePID binding");
  assert.match(code, /GetFolder\(\$TaskPath\)\.GetTask\(\$TaskName\)\.GetInstances\(0\)/);
  const members = [...new Set([...code.matchAll(/\$instance\.([A-Za-z]+)/g)].map(m => m[1]))];
  assert.deepEqual(members, ["InstanceGuid"]);
  assert.match(code, /"launchChain":"unknown"/);
  assert.match(code, /"startCallAttribution":"unknown"/);
  assert.equal(code.split("[Console]::Error.WriteLine(").length - 1, 1);
});

test("CI-R1 M2b v4: wired only into the timeout path, before the original refusal", () => {
  assert.equal(proof.split("Write-CiR1IgnoreNewLaunchEvidence ").length - 1, 1);
  const block = proof.slice(proof.indexOf("if (-not $ready) {"), proof.indexOf("throw 'acq2b_scheduled_worker_not_active'"));
  assert.ok(block.includes("Write-CiR1IgnoreNewLaunchEvidence -CallStartUtc $ciR1CallStartUtc -TaskName $taskName -TaskPath $taskPath\n"));
  assert.match(proof, /\$ciR1CallStartUtc=\[DateTime\]::UtcNow\n\$ciR1Clock=\[Diagnostics\.Stopwatch\]::StartNew\(\)\nStart-ScheduledTask /);
  assert.doesNotMatch(proof, /EnginePID|ciR1HeadlessPath|ciR1LauncherPath/);
});

test("CI-R1 M2b v4: 0, 1, several instances, GUID change and read errors of either snapshot", { skip: noShell }, () => {
  const { out, err } = runPs([
    "Say (Ops @(@(),@()) @(10450,10470))",                          // healthy zero
    "Say (Ops @(@((I $G1)),@((I $G1))) @(10450,10470))",            // one, same GUID
    "Say (Ops @(@((I $G1),(I $G2)),@((I $G1),(I $G2))) @(10450,10470))", // several
    "Say (Ops @(@((I $G1)),@((I $G2))) @(10450,10470))",            // GUID changed
    "Say (Ops @(@((I $G1)),@()) @(10450,10470))",                   // instance ended
    "Say (Ops @(@(),@((I $G1))) @(10450,10470))",                   // instance appeared
    "Say (Ops @('ERR',@((I $G1))) @(10450,10470))",                 // first read error
    "Say (Ops @(@((I $G1)),'ERR') @(10450,10470))",                 // second read error
    "Say (Ops @('ERR','ERR') @(10450,10470))",                      // both reads fail
    "[Console]::Out.WriteLine('PROCESS_READS:' + $global:processReads)",
  ]);
  assert.deepEqual(err, []);
  assert.equal(out.pop(), "PROCESS_READS:0", "no process is ever read");
  const expect = [
    [0, 0, "no_instance"], [1, 1, "same"], [2, 2, "multiple"], [1, 1, "changed"], [1, 0, "changed"],
    [0, 1, "changed"], [null, 1, "unknown"], [1, null, "unknown"], [null, null, "unknown"],
  ];
  assert.equal(out.length, expect.length);
  out.forEach((line, i) => {
    const value = parse(line);
    assert.deepEqual(Object.keys(value), KEYS);
    assertPrivate(line);
    assert.equal(value.version, "ci-r1-ignore-new-launch-v4");
    assert.equal(value.scope, "exact_task_instances_only");
    assert.equal(value.firstSnapshotSinceCallStartMs, 10450);
    assert.equal(value.secondSnapshotSinceCallStartMs, 10470);
    assert.deepEqual([value.firstInstanceCount, value.secondInstanceCount, value.instanceGuidComparison], expect[i], "case " + i);
    assert.equal(value.startCallAttribution, "unknown", "a stable GUID does not tie the instance to this Start call");
    assert.equal(value.launchChain, "unknown");
    assert.equal(value.errorCode, "acq2b_scheduled_worker_not_active");
  });
});

test("CI-R1 M2b v4 regression: never a confirmed chain without launcher, without worker, or after an EnginePID change", { skip: noShell }, () => {
  const { out, err } = runPs([
    "Say (Ops @(@((I $G1)),@((I $G1))) @(10450,10470) @($hostP))",                       // launcher absent
    "Say (Ops @(@((I $G1)),@((I $G1))) @(10450,10470) @($hostP,$launchP))",              // worker absent
    "Say (Ops @(@((I $G1 4242)),@((I $G1 7777))) @(10450,10470) @($hostP,$launchP,$workerP))", // EnginePID changed, same GUID
  ]);
  assert.deepEqual(err, []);
  assert.equal(out.length, 3);
  for (const line of out) {
    assert.doesNotMatch(line, /"confirmed"/, "no confirmed chain claim");
    const value = parse(line);
    assert.equal(value.launchChain, "unknown");
    assert.equal(value.startCallAttribution, "unknown");
    assert.equal(value.instanceGuidComparison, "same");
    for (const key of Object.keys(value)) assert.doesNotMatch(key, /host|launcher|worker|engine|chainUnknownReason/i);
    assertPrivate(line);
  }
});

test("CI-R1 M2b v4: hostile values drop the line and never throw out of the writer", { skip: noShell }, () => {
  const { out, err } = runPs([
    "foreach ($bad in @(@{guid='not-a-guid'}, @{guid='{1F2E3D4C-5B6A-4789-8ABC-DEF012345678} extra'}, @{guid=42})) {",
    "  try { [void](Get-CiR1IgnoreNewLaunchEvidenceLine -Ops (Ops @(@($bad),@($bad)) @(1,2)) -CallStartUtc $call -TaskName 't' -TaskPath '\\'); [Console]::Out.WriteLine('ACCEPTED') }",
    "  catch { [Console]::Out.WriteLine('REJECTED:' + [string]$_.Exception.Message) } }",
    "foreach ($v in @(@([long]-1,[long]5,0,0,'same'), @([long]1,[long]2,0,0,'confirmed'), @([long]1,[long]2,1000,0,'same'), @($null,[long]2,0,0,'unknown'))) {",
    "  try { [void](Format-CiR1IgnoreNewLaunchEvidence -FirstMs $v[0] -SecondMs $v[1] -FirstCount $v[2] -SecondCount $v[3] -Comparison $v[4]); [Console]::Out.WriteLine('ACCEPTED') }",
    "  catch { [Console]::Out.WriteLine('REJECTED:' + [string]$_.Exception.Message) } }",
    "Write-CiR1IgnoreNewLaunchEvidence -CallStartUtc $call -TaskName 't' -TaskPath '\\' -Ops (Ops @(@(@{guid='bad'}),@()) @(1,2))",
    "[Console]::Out.WriteLine('WRITER_RETURNED')",
  ]);
  assert.deepEqual(out, [...Array(7).fill("REJECTED:acq2b_ci_launch_evidence_invalid"), "WRITER_RETURNED"]);
  assert.deepEqual(err, [], "a rejected observation emits nothing");
});
