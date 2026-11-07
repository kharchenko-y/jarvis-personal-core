// ACQ2B_EVENT_METADATA_PROBE_01: offline checks of the read-only Task
// Scheduler provider-metadata probe. Get-WinEvent -ListProvider is a stub
// returning synthetic metadata; nothing reads the Windows event log, tasks or
// the registry. Executed by a real PowerShell host (Windows PowerShell 5.1 on
// win32, pwsh elsewhere when installed).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const probePath = path.join(repoRoot, "scripts/acq2b-windows/inspect-taskscheduler-event-metadata.ps1");
const observerPath = path.join(repoRoot, "scripts/acq2b-windows/observe-natural-tick.ps1");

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

function runPs(lines) {
  const script = ["$ErrorActionPreference='Stop'", "Set-StrictMode -Version Latest", "$ProgressPreference='SilentlyContinue'", ...lines].join("\n");
  const env = { ...process.env, JARVIS_OPERATION_MODE: "halt", JARVIS_ALLOW_NETWORK: "false", POWERSHELL_TELEMETRY_OPTOUT: "1", POWERSHELL_UPDATECHECK: "Off" };
  const result = spawnSync(shell.exe, [...shell.args, "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")],
    { cwd: os.tmpdir(), env, encoding: "utf8", timeout: 60_000, windowsHide: true });
  assert.equal(result.error, undefined, "PowerShell host could not run");
  assert.equal(result.status, 0, "PowerShell harness exit=" + result.status + " " + result.stderr);
  return { out: result.stdout.split(/\r?\n/).filter(Boolean), err: result.stderr.split(/\r?\n/).filter(Boolean) };
}

const NS = "http://schemas.microsoft.com/win/2004/08/events";
const CHANNEL = "Microsoft-Windows-TaskScheduler/Operational";
const template = (fields) => `<template xmlns="${NS}">` + fields.map(([name, inType]) =>
  `<data name="${name}" inType="${inType}" outType="xs:string"/>`).join("") + "</template>";
const TASK = ["TaskName", "win:UnicodeString"];
const GUID = ["InstanceId", "win:GUID"];
// Synthetic, structurally complete metadata for the seven observed ids.
function goodEvents() {
  return [
    { Id: 100, Version: 0, LogName: CHANNEL, Template: template([TASK, ["UserContext", "win:UnicodeString"], GUID]), Description: "synthetic start %1" },
    { Id: 102, Version: 0, LogName: CHANNEL, Template: template([TASK, ["UserName", "win:UnicodeString"], GUID]), Description: "synthetic completed %1" },
    { Id: 106, Version: 0, LogName: CHANNEL, Template: template([TASK, ["UserContext", "win:UnicodeString"]]), Description: "synthetic registered %1" },
    { Id: 107, Version: 0, LogName: CHANNEL, Template: template([TASK, GUID]), Description: "synthetic time trigger %1" },
    { Id: 110, Version: 0, LogName: CHANNEL, Template: template([TASK, GUID, ["UserContext", "win:UnicodeString"]]), Description: "synthetic user start %1" },
    { Id: 140, Version: 0, LogName: CHANNEL, Template: template([TASK, ["UserName", "win:UnicodeString"]]), Description: "synthetic updated %1" },
    { Id: 141, Version: 0, LogName: CHANNEL, Template: template([TASK, ["UserName", "win:UnicodeString"]]), Description: "synthetic deleted %1" },
    { Id: 200, Version: 0, LogName: CHANNEL, Template: template([TASK]), Description: "unobserved id" },
  ];
}
const psEvent = (e) => "[pscustomobject]@{ Id = " + e.Id + "; Version = " + e.Version + "; LogLink = " +
  (e.LogName === null ? "$null" : "[pscustomobject]@{ LogName = " + quotePs(e.LogName) + " }") +
  "; Template = " + (e.Template === null ? "$null" : quotePs(e.Template)) + "; Description = " + quotePs(e.Description) + " }";

function inspect(events, { fail = false, admitted = true } = {}) {
  const { out, err } = runPs([
    "$global:ProbeReads = 0",
    "function global:Get-WinEvent { [CmdletBinding()] param([string[]]$ListProvider, [string]$LogName, [string]$FilterXPath, $MaxEvents)",
    "  if ($null -eq $ListProvider -or $ListProvider.Count -ne 1 -or $ListProvider[0] -cne 'Microsoft-Windows-TaskScheduler' -or $LogName -or $FilterXPath) { throw 'unexpected_query' }",
    "  $global:ProbeReads++",
    fail ? "  throw 'synthetic_metadata_unavailable' }" : "  [pscustomobject]@{ Events = @(" + events.map(psEvent).join(", ") + ") } }",
    admitted ? "$env:OS='Windows_NT'" : "$env:OS='Linux'",
    "$global:LASTEXITCODE = 0",
    "try { $json = & " + quotePs(probePath) + " -Inspect; [Console]::Out.WriteLine('RESULT:' + (@($json) -join '')) } " +
      "catch { [Console]::Out.WriteLine('ERROR:' + [string]$_.Exception.Message) }",
    "[Console]::Out.WriteLine('EXIT:' + $LASTEXITCODE)",
    "[Console]::Out.WriteLine('READS:' + $global:ProbeReads)",
  ]);
  assert.deepEqual(err, []);
  const get = (p) => out.find((l) => l.startsWith(p))?.slice(p.length);
  return { result: get("RESULT:") ? JSON.parse(get("RESULT:")) : null, error: get("ERROR:") ?? null, exit: Number(get("EXIT:")), reads: Number(get("READS:")) };
}
const withChange = (id, change) => goodEvents().map((e) => (e.Id === id ? { ...e, ...change } : e));

test("metadata probe: structurally complete synthetic metadata is confirmed (exit 0), descriptions returned for review", { skip: noShell }, () => {
  const { result, exit, reads } = inspect(goodEvents());
  assert.equal(exit, 0);
  assert.equal(reads, 1);
  assert.equal(result.status, "structure_confirmed");
  assert.equal(result.meaningReview, "required_from_descriptions");
  assert.deepEqual(result.checks, { 100: "confirmed", 102: "confirmed", 106: "confirmed", 107: "confirmed", 110: "confirmed", 140: "confirmed", 141: "confirmed" });
  assert.deepEqual(result.events.map((e) => e.id), [100, 102, 106, 107, 110, 140, 141], "only the observed ids are reported");
  assert.equal(result.events.find((e) => e.id === 107).versions[0].description, "synthetic time trigger %1");
  assert.match(result.events[0].versions[0].descriptionSha256, /^[0-9a-f]{64}$/);
});

test("metadata probe: each structural gap is a mismatch (exit 1) naming the id and the problem", { skip: noShell }, () => {
  const cases = {
    manualStartWithoutTaskName: [110, withChange(110, { Template: template([["Name", "win:UnicodeString"], GUID]) }), "v0:TaskName"],
    triggerInstanceNotGuid: [107, withChange(107, { Template: template([TASK, ["InstanceId", "win:UnicodeString"]]) }), "v0:InstanceId"],
    completionMissing: [102, goodEvents().filter((e) => e.Id !== 102), "id_absent"],
    wrongChannel: [100, withChange(100, { LogName: "Microsoft-Windows-TaskScheduler/Maintenance" }), "v0:channel"],
    noChannel: [141, withChange(141, { LogName: null }), "v0:channel"],
    unreadableTemplate: [106, withChange(106, { Template: "<template" }), "v0:template_unreadable"],
    emptyTemplate: [140, withChange(140, { Template: null }), "v0:template_unreadable"],
    duplicateTaskName: [107, withChange(107, { Template: template([TASK, TASK, GUID]) }), "v0:TaskName"],
    laterVersionDropsInstance: [100, [...goodEvents(), { Id: 100, Version: 1, LogName: CHANNEL, Template: template([TASK]), Description: "v1" }], "v1:InstanceId"],
  };
  const out = {};
  for (const [label, [id, events, problem]] of Object.entries(cases)) {
    const { result, exit } = inspect(events);
    out[label] = `${exit}/${result.status}/${result.checks[id]}`;
    assert.equal(result.checks[id], problem, label);
  }
  for (const [label, value] of Object.entries(out)) assert.match(value, /^1\/structure_mismatch\//, label);
});

test("metadata probe: unavailable metadata is exit 2; unadmitted entry reads nothing", { skip: noShell }, () => {
  const failed = inspect(goodEvents(), { fail: true });
  assert.deepEqual({ exit: failed.exit, status: failed.result.status, reads: failed.reads }, { exit: 2, status: "unavailable", reads: 1 });
  const refused = inspect(goodEvents(), { admitted: false });
  assert.deepEqual({ error: refused.error, reads: refused.reads }, { error: "acq2b_event_metadata_probe_not_admitted", reads: 0 });
});

test("metadata probe: the checked ids and fields are exactly what the observer filters on", () => {
  const probeSource = fs.readFileSync(probePath, "utf8");
  const probe = probeSource.split(/\r?\n/).filter((line) => !/^\s*#/.test(line)).join("\n");   // code only, no comments
  const observer = fs.readFileSync(observerPath, "utf8");
  const observerIds = [...new Set([
    ...(observer.match(/\$script:TickDefinitionChangeIds = @\(([^)]*)\)/)[1].split(",")),
    ...(observer.match(/\$script:TickHistoryIds = @\(([^)]*)\)/)[1].split(",")),
  ].map((s) => Number(s.trim())))].sort((a, b) => a - b);
  const probeIds = probe.match(/\$script:Acq2bObservedIds = @\(([^)]*)\)/)[1].split(",").map((s) => Number(s.trim())).sort((a, b) => a - b);
  assert.deepEqual(probeIds, observerIds);
  assert.match(observer, /Data\[@Name='TaskName'\]/);
  assert.match(observer, /Name -ceq 'InstanceId'/);
  assert.match(observer, /Provider\[@Name='Microsoft-Windows-TaskScheduler'\]/);
  assert.match(observer, /-LogName 'Microsoft-Windows-TaskScheduler\/Operational'/);
  // Read-only: one fixed provider-metadata call, no event-record, task or registry access, no writes.
  assert.equal((probe.match(/Get-WinEvent /g) || []).length, 1);
  assert.match(probe, /Get-WinEvent -ListProvider \$script:Acq2bProvider -ErrorAction Stop/);
  assert.doesNotMatch(probe.replace("Set-StrictMode -Version Latest", ""),
    /-LogName|-FilterXPath|ScheduledTask|wevtutil|\bSet-|New-Item|Remove-|Registry|HKLM|Out-File|Invoke-Expression|Start-Process/);
});

test("workflow: the read-only metadata probe gates the proof and runs before any task is installed", () => {
  const workflow = fs.readFileSync(path.join(repoRoot, ".github/workflows/acq2b-natural-tick-proof.yml"), "utf8");
  const steps = [...workflow.matchAll(/^      - name: (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(steps, ["Checkout without push credentials", "Setup Node",
    "Inspect Task Scheduler event metadata (read-only gate)", "Observe one natural tick"]);
  const probeStep = workflow.slice(workflow.indexOf("- name: Inspect Task Scheduler"), workflow.indexOf("- name: Observe one natural tick"));
  assert.match(probeStep, /^        shell: powershell$/m);
  assert.match(probeStep, /^        run: \.\\scripts\\acq2b-windows\\inspect-taskscheduler-event-metadata\.ps1 -Inspect$/m);
  // A failing probe step stops the job: no continue-on-error anywhere, and the proof step has no always()/failure() condition.
  assert.doesNotMatch(workflow, /continue-on-error|always\(\)|failure\(\)|if: \$\{\{/);
  assert.match(workflow, /^      JARVIS_OPERATION_MODE: halt$/m);
  assert.match(workflow, /^      JARVIS_ALLOW_NETWORK: "false"$/m);
});
